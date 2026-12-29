import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, MessageSquareHeart, MoveHorizontal, Star, Sun } from 'lucide-react';
import { STATIC_MEDIA } from '../../../shared/types.ts';
import { Button } from '../ui/Primitives.tsx';
import { AmbientScoreToggle, type ScoreMood } from './AmbientScoreToggle.tsx';

interface ChapterDef {
  id: ScoreMood;
  number: string;
  label: string;
  headline: string;
  prose: string;
  quote: string;
  image: string;
  alt: string;
  imageFilter: string;
  scrim: string;
  accentColor: string;
  surfaceClass: string;
  textMutedClass: string;
  ctaLabel: string;
}

const CHAPTERS: ChapterDef[] = [
  {
    id: 'before',
    number: '01',
    label: 'Before Donation',
    headline: 'When ordinary days quietly carry heavy weight.',
    prose:
      'Across our own neighborhoods, parents stretch a handful of coins across a week of groceries, older neighbors sit with quiet cupboards, and determined children finish homework by a dim desk lamp with a worn stub of pencil.',
    quote: '“Your extra could be someone’s everything.”',
    image: STATIC_MEDIA.empathyBeforeEmptyTable,
    alt: 'A dignified Indian mother in a simple cotton saree sitting quietly at a modest wooden kitchen table beside a steel bowl and glass of water',
    imageFilter: 'saturate(0.72) contrast(1.04) brightness(0.92)',
    scrim: 'from-[#182124]/92 via-[#182124]/50 to-transparent',
    accentColor: '#D7897F',
    surfaceClass: 'bg-[#24343B] text-[#F1F5F5]',
    textMutedClass: 'text-[#C6D3D6]',
    ctaLabel: 'See how a single gift shifts this moment',
  },
  {
    id: 'giving',
    number: '02',
    label: 'The Act of Giving',
    headline: 'Two pairs of hands meeting as equals.',
    prose:
      'A warm meal packed with care, clean coats from a hallway closet, or a fresh box of produce carried to a doorway. Giving is never about pity—it is about one human being telling another: you are seen, and you are not alone.',
    quote: '“Lighten someone’s world with what you can share.”',
    image: STATIC_MEDIA.empathyGivingCompassionHands,
    alt: 'A smiling young Indian woman volunteer in a teal cotton kurti gently handing a box of fresh groceries and a warm meal to a grateful elderly Indian man at his doorstep',
    imageFilter: 'saturate(1.0) contrast(1.03) brightness(0.98)',
    scrim: 'from-[#264854]/90 via-[#264854]/42 to-transparent',
    accentColor: '#96C7B3',
    surfaceClass: 'bg-[#3D6E7E] text-[#F4F8F7]',
    textMutedClass: 'text-[#D4E8E0]',
    ctaLabel: 'See the warmth that follows',
  },
  {
    id: 'after',
    number: '03',
    label: 'After Donation',
    headline: 'Relief, laughter, and the quiet return of hope.',
    prose:
      'What sat unused in a cupboard or kitchen becomes steam rising from evening bowls, shoulders easing after a long week, and children walking into tomorrow carrying everything they need with pride.',
    quote: '“Be the reason someone smiles today.”',
    image: STATIC_MEDIA.empathyAfterWarmSmiles,
    alt: 'A smiling Indian mother, grandmother, and delighted young girl sharing warm dal, sabzi, and rotis around a sunlit kitchen table beside fresh vegetables',
    imageFilter: 'saturate(1.06) contrast(1.02) brightness(1.02)',
    scrim: 'from-[#3A2928]/88 via-[#3A2928]/38 to-transparent',
    accentColor: '#F9B95C',
    surfaceClass: 'bg-gradient-to-br from-[#4D3434] via-[#40373A] to-[#2F4A54] text-[#FCF5F3]',
    textMutedClass: 'text-[#EEDBD7]',
    ctaLabel: 'Give something today',
  },
];

interface SampleReview {
  id: string;
  name: string;
  role: string;
  city: string;
  avatar: string;
  avatarAlt: string;
  ringColor: string;
  rating: number;
  quote: string;
}

const SAMPLE_REVIEWS: SampleReview[] = [
  {
    id: 'ananya',
    name: 'Ananya Nair',
    role: 'Home Donor',
    city: 'Kochi',
    avatar: STATIC_MEDIA.reviewerAnanyaNair,
    avatarAlt: 'Portrait of Ananya Nair',
    ringColor: '#F9B95C',
    rating: 5,
    quote:
      'Passing on my daughter’s outgrown uniforms and schoolbooks took just two minutes. Knowing they went straight to a family nearby made our weekend feel lighter.',
  },
  {
    id: 'rajesh',
    name: 'Rajesh Kulkarni',
    role: 'Food Rescue Partner',
    city: 'Pune',
    avatar: STATIC_MEDIA.reviewerRajeshKulkarni,
    avatarAlt: 'Portrait of Rajesh Kulkarni',
    ringColor: '#6398A9',
    rating: 5,
    quote:
      'Whenever our catering kitchen has untouched food trays left after an event, posting them here connects us with a nearby community kitchen before anything spoils.',
  },
  {
    id: 'meenakshi',
    name: 'Meenakshi Iyer',
    role: 'Recipient',
    city: 'Chennai',
    avatar: STATIC_MEDIA.reviewerMeenakshiIyer,
    avatarAlt: 'Portrait of Meenakshi Iyer',
    ringColor: '#96C7B3',
    rating: 5,
    quote:
      'What touched me most was the respect. Nobody makes you feel awkward for needing a warm meal or a box of groceries—everyone greets you like an old neighbor.',
  },
  {
    id: 'vikramjit',
    name: 'Vikramjit Singh',
    role: 'Volunteer Rider',
    city: 'Chandigarh',
    avatar: STATIC_MEDIA.reviewerVikramjitSingh,
    avatarAlt: 'Portrait of Vikramjit Singh',
    ringColor: '#6398A9',
    rating: 5,
    quote:
      'I pick up a couple of volunteer delivery runs every Sunday morning. Seeing someone’s smile at the doorstep makes it the best hour of my entire week.',
  },
  {
    id: 'farhana',
    name: 'Farhana Shaikh',
    role: 'College Student',
    city: 'Hyderabad',
    avatar: STATIC_MEDIA.reviewerFarhanaShaikh,
    avatarAlt: 'Portrait of Farhana Shaikh',
    ringColor: '#D7897F',
    rating: 5,
    quote:
      'Finding an affordable study table and clean reference books for ₹450 saved my semester budget. I have already listed my older notes for junior students.',
  },
  {
    id: 'suresh',
    name: 'Suresh Babu',
    role: 'Community Volunteer',
    city: 'Bengaluru',
    avatar: STATIC_MEDIA.reviewerSureshBabu,
    avatarAlt: 'Portrait of Suresh Babu',
    ringColor: '#F9B95C',
    rating: 5,
    quote:
      'Everything is transparent—from allergen notes on fresh food to clear ₹0 volunteer runs. It feels honest, grounded, and genuinely built to help people.',
  },
];

export function EmotionalTransformation({
  onDonateItem,
  onDonateFood,
}: {
  onDonateItem: () => void;
  onDonateFood: () => void;
}) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [comparePct, setComparePct] = useState(50);
  const reduced = useReducedMotion();
  const active = CHAPTERS[activeIdx];

  const handleAdvance = () => {
    if (activeIdx < CHAPTERS.length - 1) {
      setActiveIdx((i) => i + 1);
    } else {
      onDonateItem();
    }
  };

  return (
    <div className="space-y-12">
      {/* Section Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="max-w-3xl space-y-3">
          <p className="text-xs font-semibold tracking-wide text-[#8A3F36]">
            Human-Centred Storytelling
          </p>
          <h2 className="font-display text-[clamp(2rem,3.6vw,3.1rem)] font-semibold text-[#3D6E7E] leading-[1.08] [text-wrap:balance]">
            You are not giving away an unused item. You are lighting up someone&apos;s world.
          </h2>
          <p className="text-sm sm:text-base text-[#4D5E65] leading-relaxed max-w-2xl">
            Step through three moments—from quiet hardship, to the act of giving, to the relief and
            warmth left behind when neighbors share with dignity.
          </p>
        </div>
        <div className="shrink-0">
          <AmbientScoreToggle mood={active.id} tone="light" />
        </div>
      </div>

      {/* Main 3-Act Interactive Transformation Stage */}
      <motion.div
        layout={!reduced}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className={`rounded-3xl overflow-hidden transition-colors duration-700 ${active.surfaceClass}`}
      >
        {/* Interactive Act Selector Bar */}
        <div
          role="tablist"
          aria-label="Emotional transformation chapters"
          className="grid grid-cols-1 sm:grid-cols-3 border-b border-white/12"
        >
          {CHAPTERS.map((ch, idx) => {
            const selected = idx === activeIdx;
            return (
              <button
                key={ch.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveIdx(idx)}
                className={`relative px-6 py-4 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                  selected ? 'bg-white/10 text-white' : 'text-white/65 hover:text-white hover:bg-white/5'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="font-mono text-xs tabular-nums"
                    style={{ color: selected ? ch.accentColor : 'rgba(255,255,255,0.5)' }}
                  >
                    {ch.number}
                  </span>
                  <span className="text-sm font-semibold whitespace-nowrap truncate">
                    {ch.label}
                  </span>
                </div>
                {selected && (
                  <motion.span
                    layoutId="activeActBar"
                    className="absolute bottom-0 left-0 right-0 h-[2px]"
                    style={{ backgroundColor: ch.accentColor }}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Photographic & Narrative Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 relative min-h-[320px] sm:min-h-[440px] overflow-hidden bg-black/30">
            <AnimatePresence mode="wait">
              <motion.div
                key={active.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.55, ease: 'easeInOut' }}
                className="absolute inset-0"
              >
                <motion.img
                  src={active.image}
                  alt={active.alt}
                  referrerPolicy="no-referrer"
                  initial={reduced ? { scale: 1.01 } : { scale: 1.06 }}
                  animate={{ scale: 1.0 }}
                  transition={{ duration: 1.6, ease: [0.16, 1, 0.3, 1] }}
                  style={{ filter: active.imageFilter }}
                  className="w-full h-full object-cover object-center transition-[filter] duration-700"
                />
                <div
                  className={`absolute inset-0 bg-gradient-to-t ${active.scrim}`}
                  aria-hidden="true"
                />
                <div className="absolute bottom-5 left-6 right-6">
                  <p
                    className="font-display text-lg sm:text-xl font-medium italic leading-snug"
                    style={{ color: active.accentColor }}
                  >
                    {active.quote}
                  </p>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="lg:col-span-5 p-7 sm:p-10 flex flex-col justify-between gap-6">
            <AnimatePresence mode="wait">
              <motion.div
                key={active.id}
                initial={reduced ? { opacity: 1 } : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
                className="space-y-4 my-auto"
              >
                <p
                  className="text-xs font-semibold tracking-wide"
                  style={{ color: active.accentColor }}
                >
                  {active.number}. {active.label}
                </p>
                <h3 className="font-display text-2xl sm:text-3xl font-semibold text-white leading-tight [text-wrap:balance]">
                  {active.headline}
                </h3>
                <p className={`text-sm sm:text-base leading-relaxed ${active.textMutedClass}`}>
                  {active.prose}
                </p>
              </motion.div>
            </AnimatePresence>

            <div className="pt-4 border-t border-white/12 flex flex-wrap items-center gap-3">
              <Button variant="accent" onClick={handleAdvance}>
                {active.ctaLabel}
                <ArrowRight className="w-4 h-4" />
              </Button>
              {activeIdx === 2 && (
                <Button
                  variant="outline"
                  className="bg-white/10 border-white/30 text-white hover:bg-white hover:text-[#3D6E7E]"
                  onClick={onDonateFood}
                >
                  Share a Meal
                </Button>
              )}
            </div>
          </div>
        </div>
      </motion.div>

      {/* Interactive Before → After Reveal Slider */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center rounded-3xl bg-white border border-[#CFDDE0] p-6 sm:p-9">
        <div className="lg:col-span-5 space-y-4">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#2E6A56]">
            <Sun className="w-4 h-4 text-[#F9B95C]" />
            <span>Slide From Hardship To Hope</span>
          </div>
          <h3 className="font-display text-2xl sm:text-3xl font-semibold text-[#3D6E7E] leading-snug [text-wrap:balance]">
            One thoughtful act bridges the distance between struggle and warmth.
          </h3>
          <p className="text-sm text-[#4D5E65] leading-relaxed">
            Drag the slider across the frame to witness the emotional shift—from a quiet dusk
            table to a sunlit evening meal shared in relief and dignity.
          </p>
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between text-xs text-[#4D5E65]">
              <span>Before donation</span>
              <span className="font-mono tabular-nums font-semibold text-[#3D6E7E]">
                {comparePct}% warmth
              </span>
              <span>After donation</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={comparePct}
              onChange={(e) => setComparePct(Number(e.target.value))}
              aria-label="Compare before donation and after donation scenes"
              className="w-full accent-[#3D6E7E] cursor-pointer"
            />
          </div>
        </div>

        <div className="lg:col-span-7">
          <div className="relative aspect-[16/9] rounded-2xl overflow-hidden border border-[#CFDDE0] select-none bg-[#24343B]">
            {/* Base layer: BEFORE DONATION */}
            <img
              src={STATIC_MEDIA.empathyBeforeEmptyTable}
              alt="Before donation: Indian mother sitting thoughtfully at a modest kitchen table beside a steel bowl"
              referrerPolicy="no-referrer"
              style={{ filter: 'saturate(0.68) contrast(1.04) brightness(0.9)' }}
              className="absolute inset-0 w-full h-full object-cover"
            />
            {/* Revealed layer: AFTER DONATION */}
            <div
              className="absolute inset-0 overflow-hidden"
              style={{ clipPath: `inset(0 ${100 - comparePct}% 0 0)` }}
            >
              <img
                src={STATIC_MEDIA.empathyAfterWarmSmiles}
                alt="After donation: joyful Indian family sharing warm dal, sabzi, and rotis around a sunlit kitchen table"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>

            {/* Clean Divider Handle */}
            <div
              className="absolute top-0 bottom-0 w-[2px] bg-[#F9B95C] shadow-[0_0_12px_rgba(0,0,0,0.45)] pointer-events-none"
              style={{ left: `${comparePct}%` }}
              aria-hidden="true"
            >
              <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-9 h-9 rounded-full bg-[#F9B95C] text-[#1F2D33] shadow-md flex items-center justify-center">
                <MoveHorizontal className="w-4 h-4" />
              </div>
            </div>

            {/* Minimal unboxed corner labels with soft scrims */}
            <span className="absolute bottom-3 left-3 text-xs font-semibold text-white bg-black/55 px-2.5 py-1 rounded">
              After
            </span>
            <span className="absolute bottom-3 right-3 text-xs font-semibold text-white bg-black/55 px-2.5 py-1 rounded">
              Before
            </span>
          </div>
        </div>
      </div>

      {/* What People Say About ReUseHub (Sample Reviews) */}
      <div className="space-y-8" aria-labelledby="reviews-heading">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#CFDDE0] pb-5">
          <div className="space-y-1.5 max-w-2xl">
            <p className="text-xs font-semibold text-[#8A3F36] flex items-center gap-1.5">
              <MessageSquareHeart className="w-3.5 h-3.5 text-[#D7897F]" />
              <span>Community Voices · Sample Reviews</span>
            </p>
            <h3
              id="reviews-heading"
              className="font-display text-2xl sm:text-4xl font-semibold text-[#3D6E7E] leading-tight [text-wrap:balance]"
            >
              What People Say About ReUseHub
            </h3>
            <p className="text-sm text-[#4D5E65]">
              Illustrative sample reviews showing how donors, recipients, and volunteers connect
              with dignity.
            </p>
          </div>
          <p className="text-xs font-medium text-[#4D5E65] shrink-0">
            5.0 average · Sample preview
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {SAMPLE_REVIEWS.map((review, idx) => (
            <motion.article
              key={review.id}
              initial={reduced ? { opacity: 1 } : { opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.18 }}
              transition={{
                duration: 0.45,
                delay: reduced ? 0 : idx * 0.05,
                ease: [0.16, 1, 0.3, 1],
              }}
              className="group bg-white border border-[#CFDDE0] rounded-2xl p-6 flex flex-col justify-between gap-5 shadow-[0_6px_22px_-16px_rgba(61,110,126,0.2)] transition-all duration-300 hover:-translate-y-1 hover:border-[#6398A9] hover:shadow-[0_18px_36px_-20px_rgba(61,110,126,0.3)]"
            >
              <div className="space-y-4">
                <div
                  className="flex items-center gap-1"
                  aria-label={`${review.rating} out of 5 stars`}
                >
                  {Array.from({ length: review.rating }).map((_, i) => (
                    <Star
                      key={i}
                      className="w-4 h-4 fill-[#F9B95C] text-[#F9B95C]"
                      aria-hidden="true"
                    />
                  ))}
                </div>
                <p className="text-sm sm:text-[15px] text-[#1F2D33] leading-relaxed">
                  &ldquo;{review.quote}&rdquo;
                </p>
              </div>

              <div className="flex items-center gap-3.5 pt-4 border-t border-[#CFDDE0]">
                <img
                  src={review.avatar}
                  alt={review.avatarAlt}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-full object-cover object-top shrink-0 border-2 transition-transform duration-300 group-hover:scale-105"
                  style={{ borderColor: review.ringColor }}
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#1F2D33] truncate">
                    {review.name}
                  </p>
                  <p className="text-xs text-[#4D5E65] truncate">
                    {review.role} · {review.city}
                  </p>
                </div>
              </div>
            </motion.article>
          ))}
        </div>

        <p className="text-xs text-[#4D5E65] text-center max-w-2xl mx-auto pt-1 leading-relaxed">
          Sample review notice: The entries above are clearly labelled illustrative sample reviews
          and portraits previewing the testimonials section until real member feedback is submitted.
        </p>
      </div>
    </div>
  );
}
