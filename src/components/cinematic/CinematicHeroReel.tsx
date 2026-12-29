import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Pause, Play } from 'lucide-react';
import { STATIC_MEDIA } from '../../../shared/types.ts';
import { AmbientScoreToggle, type ScoreMood } from './AmbientScoreToggle.tsx';

interface ReelScene {
  src: string;
  alt: string;
  caption: string;
  mood: ScoreMood;
  scrimTone: string;
  scaleFrom: number;
  scaleTo: number;
  panX: number;
}

const REEL_SCENES: ReelScene[] = [
  {
    src: STATIC_MEDIA.empathyBeforeEmptyTable,
    alt: 'A dignified Indian mother in a simple cotton saree sitting quietly at a modest wooden kitchen table beside a steel bowl and glass of water',
    caption: 'Before · Quiet moments when basic meals feel out of reach',
    mood: 'before',
    scrimTone: 'from-[#1F2E36]/90 via-[#27414B]/70 to-[#1F2E36]/35',
    scaleFrom: 1.0,
    scaleTo: 1.07,
    panX: -8,
  },
  {
    src: STATIC_MEDIA.empathyGivingCompassionHands,
    alt: 'A smiling young Indian woman volunteer in a cotton kurti handing a box of fresh groceries and a warm meal to an elderly Indian neighbor at his sunlit doorstep',
    caption: 'The Act of Giving · Compassion offered hand to hand',
    mood: 'giving',
    scrimTone: 'from-[#24434E]/90 via-[#3D6E7E]/66 to-[#3D6E7E]/32',
    scaleFrom: 1.05,
    scaleTo: 1.0,
    panX: 10,
  },
  {
    src: STATIC_MEDIA.empathyAfterWarmSmiles,
    alt: 'A smiling Indian mother, grandmother, and delighted young daughter sharing warm dal, sabzi, and rotis around a sunlit kitchen table',
    caption: 'After · Warmth, relief, and hope returning to the table',
    mood: 'after',
    scrimTone: 'from-[#2F2426]/85 via-[#3D6E7E]/60 to-[#2F2426]/28',
    scaleFrom: 1.0,
    scaleTo: 1.08,
    panX: -10,
  },
  {
    src: STATIC_MEDIA.storyChildSchoolbag,
    alt: 'A focused young Indian schoolchild writing intently in a notebook under a warm desk lamp beside a cloth schoolbag',
    caption: 'Education · Unused school supplies carrying tomorrow’s dreams',
    mood: 'after',
    scrimTone: 'from-[#24434E]/88 via-[#3D6E7E]/64 to-[#3D6E7E]/30',
    scaleFrom: 1.06,
    scaleTo: 1.0,
    panX: 8,
  },
  {
    src: STATIC_MEDIA.storyCommunityHands,
    alt: 'Diverse smiling Indian volunteers packing fresh meal boxes, folded clothes, and vegetable crates together in a sunlit neighborhood courtyard',
    caption: 'Community · Neighbors lighting one another’s world',
    mood: 'giving',
    scrimTone: 'from-[#24434E]/88 via-[#3D6E7E]/66 to-[#3D6E7E]/34',
    scaleFrom: 1.0,
    scaleTo: 1.07,
    panX: -9,
  },
];

export function CinematicHeroReel({
  className = '',
  children,
}: {
  className?: string;
  children?: React.ReactNode;
}) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (!playing || reduced) return;
    const id = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % REEL_SCENES.length);
    }, 5600);
    return () => clearInterval(id);
  }, [playing, reduced]);

  const current = REEL_SCENES[index];

  return (
    <div className={`relative overflow-hidden bg-[#2E5663] ${className}`}>
      {/* Smooth looping emotional arc documentary reel (Ken Burns GPU transforms) */}
      <AnimatePresence mode="sync">
        <motion.div
          key={index}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 1.25, ease: 'easeInOut' }}
          className="absolute inset-0"
        >
          <motion.img
            src={current.src}
            alt={current.alt}
            referrerPolicy="no-referrer"
            initial={reduced ? { scale: 1.02, x: 0 } : { scale: current.scaleFrom, x: 0 }}
            animate={
              reduced || !playing
                ? { scale: 1.03, x: 0 }
                : { scale: current.scaleTo, x: current.panX }
            }
            transition={{ duration: 6.2, ease: 'linear' }}
            className="w-full h-full object-cover object-center will-change-transform"
          />
        </motion.div>
      </AnimatePresence>

      {/* Adaptive cinematic color grade & readable gradient scrim */}
      <div
        className={`absolute inset-0 bg-gradient-to-r transition-colors duration-1000 ${current.scrimTone}`}
        aria-hidden="true"
      />
      <div
        className="absolute inset-0 bg-gradient-to-t from-[#1A323B]/88 via-transparent to-[#1A323B]/35"
        aria-hidden="true"
      />

      {/* Foreground hero content */}
      <div className="relative z-10 h-full w-full">{children}</div>

      {/* Subtle cinema reel playback, ambient score & chapter controls */}
      <div className="absolute bottom-5 left-5 right-5 z-20 flex flex-wrap items-center justify-between gap-3 text-xs text-white/90">
        <AmbientScoreToggle mood={current.mood} tone="dark" />

        <div className="flex items-center gap-3 ml-auto">
          <span className="hidden lg:inline max-w-[320px] truncate text-[#E6F3EE]">
            {current.caption}
          </span>
          <div className="flex items-center gap-1.5" role="tablist" aria-label="Story reel scenes">
            {REEL_SCENES.map((scene, i) => (
              <button
                key={scene.src}
                type="button"
                role="tab"
                aria-selected={i === index}
                aria-label={`View scene ${i + 1}: ${scene.caption}`}
                onClick={() => setIndex(i)}
                className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                  i === index ? 'w-6 bg-[#F9B95C]' : 'w-2 bg-white/45 hover:bg-white/75'
                }`}
              />
            ))}
          </div>
          {!reduced && (
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              aria-label={playing ? 'Pause cinematic reel' : 'Play cinematic reel'}
              className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center cursor-pointer transition-colors"
            >
              {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
