import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';

export type ScoreMood = 'before' | 'giving' | 'after';

const MOOD_CHORDS: Record<ScoreMood, number[][]> = {
  // Reflective, gentle D minor / Bbmaj7 / Gm7 / A sus
  before: [
    [146.83, 220.0, 261.63, 329.63], // Dm9
    [116.54, 174.61, 220.0, 293.66], // Bbmaj7
    [130.81, 196.0, 246.94, 293.66], // C6/9
    [110.0, 164.81, 220.0, 261.63], // Am7
  ],
  // Tender transition: F / C/E / Dm7 / Bbmaj7
  giving: [
    [174.61, 220.0, 261.63, 349.23], // Fmaj7
    [164.81, 196.0, 261.63, 329.63], // C/E
    [146.83, 220.0, 261.63, 329.63], // Dm9
    [116.54, 174.61, 220.0, 293.66], // Bbmaj7
  ],
  // Warm, luminous hope: Fmaj7 / G6 / Cmaj7 / Am9
  after: [
    [174.61, 220.0, 261.63, 329.63], // Fmaj7
    [196.0, 246.94, 293.66, 392.0], // G
    [130.81, 196.0, 246.94, 329.63], // Cmaj7
    [174.61, 261.63, 329.63, 440.0], // Fadd9/A
  ],
};

function createSoftReverb(ctx: AudioContext): ConvolverNode {
  const rate = ctx.sampleRate;
  const length = rate * 2.4;
  const impulse = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const channel = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const env = Math.pow(1 - i / length, 2.4);
      channel[i] = (Math.random() * 2 - 1) * env * 0.4;
    }
  }
  const convolver = ctx.createConvolver();
  convolver.buffer = impulse;
  return convolver;
}

/**
 * Gentle, emotionally warm Web Audio ambient piano & pad soundscape.
 * Starts muted by default (user-initiated), zero external audio requests.
 */
export function AmbientScoreToggle({
  mood = 'giving',
  tone = 'light',
  className = '',
}: {
  mood?: ScoreMood;
  tone?: 'light' | 'dark';
  className?: string;
}) {
  const [playing, setPlaying] = useState(false);
  const ctxRef = useRef<AudioContext | null>(null);
  const masterRef = useRef<GainNode | null>(null);
  const reverbRef = useRef<ConvolverNode | null>(null);
  const timerRef = useRef<number | null>(null);
  const stepRef = useRef(0);
  const moodRef = useRef<ScoreMood>(mood);
  const playingRef = useRef(false);

  useEffect(() => {
    moodRef.current = mood;
  }, [mood]);

  const stopScore = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    const ctx = ctxRef.current;
    const master = masterRef.current;
    if (ctx && master) {
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(master.gain.value, now);
      master.gain.linearRampToValueAtTime(0.0001, now + 0.65);
      window.setTimeout(() => {
        if (!playingRef.current && ctx.state === 'running') {
          ctx.suspend().catch(() => {});
        }
      }, 750);
    }
  };

  const playChord = () => {
    const ctx = ctxRef.current;
    const master = masterRef.current;
    const reverb = reverbRef.current;
    if (!ctx || !master || !reverb || ctx.state !== 'running') return;

    const chords = MOOD_CHORDS[moodRef.current];
    const notes = chords[stepRef.current % chords.length];
    stepRef.current += 1;

    const now = ctx.currentTime;

    // Warm sustained low pad + soft felt-piano arpeggiated notes
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const noteGain = ctx.createGain();

      osc.type = i === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(i === 0 ? freq * 0.5 : freq, now + i * 0.42);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(moodRef.current === 'after' ? 980 : 720, now);
      filter.Q.setValueAtTime(0.6, now);

      const start = now + i * 0.42;
      const peak = i === 0 ? 0.14 : 0.055;
      noteGain.gain.setValueAtTime(0.0001, start);
      noteGain.gain.exponentialRampToValueAtTime(peak, start + 0.18);
      noteGain.gain.exponentialRampToValueAtTime(0.0001, start + 4.4);

      osc.connect(filter);
      filter.connect(noteGain);
      noteGain.connect(master);
      noteGain.connect(reverb);

      osc.start(start);
      osc.stop(start + 4.7);
    });
  };

  const startScore = async () => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      if (!ctxRef.current) {
        const ctx = new AudioCtx();
        const master = ctx.createGain();
        const reverb = createSoftReverb(ctx);
        const reverbGain = ctx.createGain();

        master.gain.setValueAtTime(0.0001, ctx.currentTime);
        reverbGain.gain.setValueAtTime(0.28, ctx.currentTime);

        master.connect(ctx.destination);
        reverb.connect(reverbGain);
        reverbGain.connect(ctx.destination);

        ctxRef.current = ctx;
        masterRef.current = master;
        reverbRef.current = reverb;
      }

      const ctx = ctxRef.current;
      const master = masterRef.current!;
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), now);
      master.gain.linearRampToValueAtTime(0.52, now + 0.9);

      playChord();
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
      timerRef.current = window.setInterval(playChord, 4400);
    } catch {
      // Quietly fail if browser blocks Web Audio
    }
  };

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
      if (ctxRef.current) {
        ctxRef.current.close().catch(() => {});
        ctxRef.current = null;
      }
    };
  }, []);

  const handleToggle = () => {
    if (playing) {
      playingRef.current = false;
      setPlaying(false);
      stopScore();
    } else {
      playingRef.current = true;
      setPlaying(true);
      startScore();
    }
  };

  const styleClasses =
    tone === 'dark'
      ? 'bg-white/12 hover:bg-white/22 border-white/25 text-white'
      : 'bg-white hover:bg-[#F4F8F7] border-[#CFDDE0] text-[#3D6E7E]';

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-pressed={playing}
      aria-label={playing ? 'Mute gentle ambient piano music' : 'Play gentle ambient piano music'}
      className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-full border text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${styleClasses} ${className}`}
    >
      {playing ? (
        <Volume2 className="w-3.5 h-3.5 text-[#F9B95C]" />
      ) : (
        <VolumeX className="w-3.5 h-3.5 opacity-80" />
      )}
      <span>{playing ? 'Ambient score on' : 'Ambient score'}</span>
    </button>
  );
}
