import { useRef } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import { Gift, HeartHandshake, Smile, Truck, UserCheck } from 'lucide-react';
import { STATIC_MEDIA } from '../../../shared/types.ts';
import { ImageWithFallback } from '../ui/Primitives.tsx';

const JOURNEY_STEPS = [
  {
    id: 'donor',
    label: 'DONOR',
    title: 'A moment of care at home or in a kitchen',
    description:
      'Someone pauses before throwing something away — a warm winter coat, untouched meal trays, a stack of schoolbooks — and chooses to share it instead.',
    image: STATIC_MEDIA.docDonorClothing,
    alt: 'Smiling Indian community volunteers sorting folded clothes and meal boxes together',
    icon: Gift,
    color: '#D7897F',
    inkDark: true,
  },
  {
    id: 'donation',
    label: 'DONATION',
    title: 'Listed safely with real details and dignity',
    description:
      'Photos, condition notes, pickup windows, and food allergen labels are shared transparently so every recipient knows what to expect.',
    image: STATIC_MEDIA.docRestaurantRescue,
    alt: 'Indian volunteers and neighborhood cook carefully packing fresh meal boxes and produce',
    icon: UserCheck,
    color: '#F9B95C',
    inkDark: true,
  },
  {
    id: 'volunteer',
    label: 'VOLUNTEER',
    title: 'Carried across the neighborhood by helping hands',
    description:
      'Volunteer riders and paid local delivery partners step in to bridge the gap — turning extra miles into meaningful community care.',
    image: STATIC_MEDIA.docVolunteerCargoBike,
    alt: 'Indian woman volunteer handing a box of fresh groceries and warm meal to an elderly neighbor',
    icon: Truck,
    color: '#96C7B3',
    inkDark: true,
  },
  {
    id: 'receiver',
    label: 'RECEIVER',
    title: 'Received with respect, never hesitation',
    description:
      'Families, students, and verified shelters receive essentials directly or through partner hubs with protected contact privacy.',
    image: STATIC_MEDIA.docFamilyReceiving,
    alt: 'Indian mother, grandmother, and child smiling warmly over a home-cooked meal',
    icon: HeartHandshake,
    color: '#6398A9',
    inkDark: false,
  },
  {
    id: 'happiness',
    label: 'HAPPINESS',
    title: 'One shared gift echoes through a whole community',
    description:
      'Less waste enters landfills, nourishing meals reach warm tables, and strangers discover they are neighbors looking out for one another.',
    image: STATIC_MEDIA.storyCommunityHands,
    alt: 'Diverse smiling Indian neighbors working together in a sunlit community courtyard',
    icon: Smile,
    color: '#F9B95C',
    inkDark: true,
  },
];

export function ScrollDonationJourney() {
  const containerRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start 0.78', 'end 0.32'],
  });
  const lineScale = useTransform(scrollYProgress, [0, 1], [0, 1]);

  return (
    <div ref={containerRef} className="relative py-4">
      {/* Central vertical animated connecting line (desktop) */}
      <div
        className="hidden lg:block absolute left-1/2 -translate-x-1/2 top-8 bottom-8 w-1 rounded-full bg-[#CFDDE0]"
        aria-hidden="true"
      >
        <motion.div
          style={reduced ? { scaleY: 1 } : { scaleY: lineScale }}
          className="w-full h-full origin-top rounded-full bg-palette-gradient-v"
        />
      </div>

      {/* Horizontal summary ribbon */}
      <div className="mb-12 flex flex-wrap items-center justify-center gap-2 sm:gap-4 text-xs font-semibold tracking-wider text-[#3D6E7E]">
        {JOURNEY_STEPS.map((s, i) => (
          <div key={s.id} className="flex items-center gap-2 sm:gap-4">
            <span>{s.label}</span>
            {i < JOURNEY_STEPS.length - 1 && (
              <span className="text-[#8A3F36] font-bold" aria-hidden="true">→</span>
            )}
          </div>
        ))}
      </div>

      <div className="space-y-12 lg:space-y-16">
        {JOURNEY_STEPS.map((step, idx) => {
          const Icon = step.icon;
          const isEven = idx % 2 === 0;
          return (
            <motion.div
              key={step.id}
              initial={reduced ? { opacity: 1 } : { opacity: 0, y: 28 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.58, ease: [0.16, 1, 0.3, 1] }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-12 items-center relative"
            >
              {/* Node emblem centered on desktop line */}
              <div
                className="hidden lg:flex absolute left-1/2 -translate-x-1/2 w-12 h-12 rounded-2xl border-4 border-[#F4F8F7] shadow-md items-center justify-center z-10"
                style={{
                  backgroundColor: step.color,
                  color: step.inkDark ? '#1F2D33' : '#FFFFFF',
                }}
              >
                <Icon className="w-5 h-5" />
              </div>

              {/* Image Column */}
              <div className={`lg:col-span-5 ${isEven ? 'lg:order-1' : 'lg:order-2 lg:col-start-8'}`}>
                <div className="rounded-3xl overflow-hidden border border-[#CFDDE0] shadow-[0_18px_40px_-20px_rgba(61,110,126,0.28)] aspect-[16/10] bg-white group">
                  <ImageWithFallback
                    src={step.image}
                    alt={step.alt}
                    fallbackTitle={step.label}
                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.05]"
                  />
                </div>
              </div>

              {/* Copy Column */}
              <div className={`lg:col-span-5 space-y-3 ${isEven ? 'lg:order-2 lg:col-start-8' : 'lg:order-1 lg:text-right'}`}>
                <div className={`inline-flex items-center gap-2 text-xs font-semibold tracking-wider text-[#2E6A56] ${isEven ? '' : 'lg:flex-row-reverse'}`}>
                  <span
                    className="lg:hidden w-8 h-8 rounded-xl inline-flex items-center justify-center"
                    style={{
                      backgroundColor: step.color,
                      color: step.inkDark ? '#1F2D33' : '#FFFFFF',
                    }}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <span className="font-mono text-[#8A3F36]">0{idx + 1}</span>
                  <span>·</span>
                  <span>{step.label}</span>
                </div>
                <h3 className="font-display text-2xl sm:text-3xl font-semibold text-[#3D6E7E] leading-snug">
                  {step.title}
                </h3>
                <p className="text-sm sm:text-base text-[#4D5E65] leading-relaxed">
                  {step.description}
                </p>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
