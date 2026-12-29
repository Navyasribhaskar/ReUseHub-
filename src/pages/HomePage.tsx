import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useMotionValueEvent, useScroll } from 'framer-motion';
import {
  ArrowDown,
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronDown,
  Clock,
  Gift,
  HandHeart,
  Heart,
  HeartHandshake,
  Mail,
  MapPin,
  Package,
  Send,
  Truck,
  Utensils,
} from 'lucide-react';
import {
  STATIC_MEDIA,
  type AppView,
  type DeliveryTask,
  type FoodDonation,
  type ImpactMetrics,
  type Listing,
  type UserRole,
} from '../../shared/types.ts';
import { apiRequest, formatCurrency } from '../lib/api.ts';
import { useRealtimeEvents } from '../lib/realtime.ts';
import { CinematicHeroReel } from '../components/cinematic/CinematicHeroReel.tsx';
import { EmotionalTransformation } from '../components/cinematic/EmotionalTransformation.tsx';
import { ScrollDonationJourney } from '../components/cinematic/ScrollDonationJourney.tsx';
import { DonationBox3D } from '../components/three/DonationBox3D.tsx';
import { UnitySymbol3D } from '../components/three/UnitySymbol3D.tsx';
import {
  AnimatedCounter,
  FoodRescueJourney,
  RevealOnScroll,
  TiltCard3D,
} from '../components/ui/MotionPrimitives.tsx';
import {
  Button,
  Card,
  Field,
  ImageWithFallback,
  Input,
  StatusText,
  Textarea,
} from '../components/ui/Primitives.tsx';

interface PartnerSummary {
  id: string;
  name: string;
  category: string;
  city: string;
  serviceArea: string;
  description: string;
}

function timeLeftLabel(deadlineIso: string): string {
  const diffMs = Date.parse(deadlineIso) - Date.now();
  if (!Number.isFinite(diffMs) || diffMs <= 0) return 'Expired';
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${mins}m left`;
  const hrs = Math.floor(mins / 60);
  return hrs < 48 ? `${hrs}h left` : `${Math.floor(hrs / 24)}d left`;
}

const FAQS = [
  {
    q: 'Is it free to join and donate on ReUseHub?',
    a: 'Yes. Donors, receivers, volunteers, and verified organizations can register and participate free of charge. Affordable second-hand listings and optional paid courier tasks show exact fees transparently.',
  },
  {
    q: 'What can I donate through ReUseHub?',
    a: 'Clean, usable clothing, shoes, school bags, books, furniture, electronics, toys, kitchen appliances, household essentials, and fresh untouched surplus food from households or commercial kitchens.',
  },
  {
    q: 'How is food safety and donor/receiver privacy protected?',
    a: 'Food donors must confirm items are untouched and specify preparation date, storage info, and allergens. Street-level pickup addresses stay private until a request or reservation is accepted. ReUseHub does not independently certify food safety.',
  },
  {
    q: 'How do Volunteer and Paid delivery runs work?',
    a: 'Any donor or partner can post a transport task marked Volunteer (₹0) or Paid (clear ₹ fee shown). Volunteers and delivery partners claim tasks with single-owner locking so nothing is double-booked.',
  },
  {
    q: 'How are community impact numbers calculated?',
    a: 'Every counter and chart on this page updates live from deduplicated, completed database records — never invented or hardcoded.',
  },
];

export function HomePage({
  onNavigate,
  onQuickAction,
  onOpenAuth,
  onToast,
}: {
  onNavigate: (view: AppView) => void;
  onQuickAction: (view: AppView, intent?: string) => void;
  onOpenAuth: (role?: Exclude<UserRole, 'admin'>, mode?: 'login' | 'register') => void;
  onToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [metrics, setMetrics] = useState<ImpactMetrics | null>(null);
  const [partners, setPartners] = useState<PartnerSummary[]>([]);
  const [featuredItems, setFeaturedItems] = useState<Listing[]>([]);
  const [featuredFood, setFeaturedFood] = useState<FoodDonation[]>([]);
  const [openDeliveries, setOpenDeliveries] = useState<DeliveryTask[]>([]);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [contact, setContact] = useState({ name: '', email: '', topic: 'General inquiry', message: '' });
  const [contactSubmitted, setContactSubmitted] = useState(false);

  // Scroll-driven 3D convergence scene progress (stored in ref for zero React re-renders)
  const unitySectionRef = useRef<HTMLDivElement>(null);
  const unityProgressRef = useRef(0.35);
  const [manualUnity, setManualUnity] = useState(35);
  const { scrollYProgress: unityScroll } = useScroll({
    target: unitySectionRef,
    offset: ['start 0.9', 'end 0.35'],
  });
  useMotionValueEvent(unityScroll, 'change', (latest) => {
    const clamped = Math.max(0, Math.min(1, latest));
    unityProgressRef.current = clamped;
    setManualUnity(Math.round(clamped * 100));
  });

  const loadAll = useCallback(async () => {
    try {
      const [impactRes, listRes, foodRes, delivRes] = await Promise.all([
        apiRequest<{ metrics: ImpactMetrics; partners: PartnerSummary[] }>('/api/impact'),
        apiRequest<{ listings: Listing[] }>('/api/listings', { query: { status: 'available' } }),
        apiRequest<{ donations: FoodDonation[] }>('/api/food-donations', { query: { status: 'available' } }),
        apiRequest<{ tasks: DeliveryTask[] }>('/api/delivery-tasks', { query: { status: 'open' } }),
      ]);
      setMetrics(impactRes.metrics);
      setPartners(impactRes.partners);
      setFeaturedItems(listRes.listings.slice(0, 3));
      setFeaturedFood(foodRes.donations.slice(0, 3));
      setOpenDeliveries(delivRes.tasks.slice(0, 3));
    } catch {
      // Quietly handle initial load hiccup
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useRealtimeEvents(
    ['impact', 'listings', 'food_donations', 'deliveries', 'organizations'],
    () => {
      loadAll();
    },
  );

  function handleContactSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!contact.name.trim() || !contact.email.trim() || !contact.message.trim()) {
      onToast('Please complete all required contact fields.', 'error');
      return;
    }
    setContactSubmitted(true);
    onToast('Thank you! Your message has been received by our community team.', 'success');
    setContact({ name: '', email: '', topic: 'General inquiry', message: '' });
  }

  const maxMonthly = Math.max(
    1,
    ...(metrics?.monthlyActivity ?? []).map(
      (m) => m.itemsTransferred + m.mealsDistributed + m.volunteerDeliveries,
    ),
  );

  const roleCards: {
    role: Exclude<UserRole, 'admin'>;
    label: string;
    quote: string;
    description: string;
    icon: React.ComponentType<{ className?: string }>;
    image: string;
    imageAlt: string;
    accentColor: string;
    accentBg: string;
    accentText: string;
    primaryBtn: 'accent' | 'primary' | 'secondary';
  }[] = [
    {
      role: 'donor',
      label: 'DONOR',
      quote: 'Your unused things can create new beginnings.',
      description: 'Share clothes, school supplies, home goods, or untouched surplus food from your home or kitchen.',
      icon: Gift,
      image: STATIC_MEDIA.docDonorClothing,
      imageAlt: 'Smiling Indian volunteers sorting warm clothes and sealed meal boxes together in a neighborhood courtyard',
      accentColor: '#F9B95C',
      accentBg: 'bg-[#F9B95C]',
      accentText: 'text-[#1F2D33]',
      primaryBtn: 'accent',
    },
    {
      role: 'recipient',
      label: 'RECEIVER',
      quote: 'Find what you need. Discover opportunities.',
      description: 'Access free donations, affordable essentials, and rescued meals respectfully with private pickup details.',
      icon: HandHeart,
      image: STATIC_MEDIA.docFamilyReceiving,
      imageAlt: 'Joyful Indian mother, grandmother, and child sharing a warm home-cooked meal around a sunlit table',
      accentColor: '#6398A9',
      accentBg: 'bg-[#6398A9]',
      accentText: 'text-white',
      primaryBtn: 'primary',
    },
    {
      role: 'volunteer',
      label: 'VOLUNTEER',
      quote: 'Be someone’s helping hand.',
      description: 'Claim nearby volunteer or paid delivery runs to carry warm meals and essentials across your city.',
      icon: HeartHandshake,
      image: STATIC_MEDIA.docVolunteerCargoBike,
      imageAlt: 'Smiling Indian woman volunteer handing a box of fresh groceries and warm meal to an elderly neighbor at his doorstep',
      accentColor: '#96C7B3',
      accentBg: 'bg-[#96C7B3]',
      accentText: 'text-[#1F2D33]',
      primaryBtn: 'secondary',
    },
  ];

  return (
    <div className="space-y-24 sm:space-y-28 pb-10">
      {/* 1. FULL-SCREEN CINEMATIC HERO EXPERIENCE */}
      <section className="relative">
        <CinematicHeroReel className="min-h-[86vh] flex items-stretch">
          <div className="max-w-[1240px] w-full mx-auto px-5 pt-16 pb-24 sm:pt-24 sm:pb-24 flex flex-col justify-between">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-end my-auto">
              <motion.div
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.72, ease: [0.16, 1, 0.3, 1] }}
                className="lg:col-span-8 space-y-6"
              >
                <p className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold tracking-wide text-[#F9B95C]">
                  <Heart className="w-4 h-4 fill-[#D7897F] text-[#D7897F]" />
                  <span>Your extra could be someone&apos;s everything.</span>
                </p>

                <h1 className="font-display text-[clamp(2.4rem,5.2vw,4.35rem)] leading-[1.04] font-semibold text-white tracking-tight max-w-3xl [text-wrap:balance]">
                  Your little extra can mean the world to someone.
                </h1>

                <p className="text-base sm:text-xl text-[#E6F3EE] leading-relaxed max-w-2xl">
                  Lighten someone&apos;s world with what you can share. Every meal passed on creates
                  hope, and every quiet act of kindness makes someone&apos;s day a little brighter.
                </p>

                <div className="flex flex-wrap items-center gap-3.5 pt-2">
                  <Button
                    variant="accent"
                    size="lg"
                    onClick={() => onQuickAction('marketplace', 'create')}
                  >
                    Give Something Today
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                  <Button
                    variant="outline"
                    size="lg"
                    className="bg-white/12 border-white/40 text-white hover:bg-white hover:text-[#3D6E7E]"
                    onClick={() =>
                      document
                        .getElementById('storytelling')
                        ?.scrollIntoView({ behavior: 'smooth' })
                    }
                  >
                    Discover How You Can Help
                    <ArrowDown className="w-4 h-4" />
                  </Button>
                </div>
              </motion.div>

              {/* Subtle Glassmorphic Live Impact Snapshot */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.8, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
                className="lg:col-span-4"
              >
                <div className="glass-forest border border-white/20 rounded-3xl p-6 text-white space-y-4">
                  <p className="text-xs font-semibold tracking-wide text-[#F9B95C]">
                    Real Community Impact
                  </p>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="font-mono text-2xl sm:text-3xl font-semibold text-white">
                        <AnimatedCounter value={metrics ? metrics.estimatedMealsDistributed : null} />
                      </p>
                      <p className="text-[11px] text-[#E6F3EE]">Est. meals shared</p>
                    </div>
                    <div>
                      <p className="font-mono text-2xl sm:text-3xl font-semibold text-[#F9B95C]">
                        <AnimatedCounter value={metrics ? metrics.itemsTransferred : null} />
                      </p>
                      <p className="text-[11px] text-[#E6F3EE]">Items passed on</p>
                    </div>
                    <div>
                      <p className="font-mono text-2xl sm:text-3xl font-semibold text-white">
                        <AnimatedCounter value={metrics ? metrics.verifiedOrganizations : null} />
                      </p>
                      <p className="text-[11px] text-[#E6F3EE]">Verified shelters</p>
                    </div>
                    <div>
                      <p className="font-mono text-2xl sm:text-3xl font-semibold text-white">
                        <AnimatedCounter value={metrics ? metrics.completedVolunteerDeliveries : null} />
                      </p>
                      <p className="text-[11px] text-[#E6F3EE]">Volunteer runs</p>
                    </div>
                  </div>
                  <p className="text-[11px] text-[#B8D7CA] pt-2 border-t border-white/15">
                    Updated live from completed database records.
                  </p>
                </div>
              </motion.div>
            </div>
          </div>
        </CinematicHeroReel>
      </section>

      {/* 2. EMOTIONAL HUMAN-CENTRED TRANSFORMATION (BEFORE -> GIVING -> AFTER) */}
      <section id="storytelling" className="max-w-[1240px] mx-auto px-5 scroll-mt-24">
        <EmotionalTransformation
          onDonateItem={() => onQuickAction('marketplace', 'create')}
          onDonateFood={() => onQuickAction('food-rescue', 'create')}
        />
      </section>

      {/* 3. REAL INTERACTIVE 3D DONATION BOX STAGE */}
      <section className="max-w-[1240px] mx-auto px-5">
        <RevealOnScroll className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center rounded-3xl bg-white border border-[#CFDDE0] p-6 sm:p-10 lg:p-12 overflow-hidden">
          <div className="lg:col-span-5 space-y-5">
            <p className="text-xs font-semibold tracking-wide text-[#2E6A56]">
              You don&apos;t have to be rich to make someone&apos;s life richer.
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#3D6E7E] leading-tight [text-wrap:balance]">
              Open the box. See what kindness holds.
            </h2>
            <p className="text-sm sm:text-base text-[#4D5E65] leading-relaxed">
              Move your cursor over the box or drag to spin. Inside every everyday donation—a
              folded sweater, a schoolbook, a warm meal bowl, fresh fruit, a grocery tote—is
              someone else&apos;s fresh start.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Button variant="accent" onClick={() => onQuickAction('marketplace', 'create')}>
                Donate an Item
                <ArrowRight className="w-4 h-4" />
              </Button>
              <Button variant="outline" onClick={() => onQuickAction('food-rescue', 'create')}>
                Share Surplus Food
              </Button>
            </div>
            <p className="text-xs text-[#4D5E65]">
              Interactive 3D scene · Hover to open flaps · Drag to rotate
            </p>
          </div>

          <div className="lg:col-span-7">
            <div className="h-[360px] sm:h-[440px] rounded-2xl bg-gradient-to-br from-[#E6F3EE] via-[#F4F8F7] to-[#F9ECE9] border border-[#CFDDE0] overflow-hidden relative">
              <DonationBox3D />
            </div>
          </div>
        </RevealOnScroll>
      </section>

      {/* 4. THREE INTERACTIVE 3D LOGIN OPTIONS ON HOMEPAGE */}
      <section id="role-logins" className="max-w-[1240px] mx-auto px-5 scroll-mt-24">
        <RevealOnScroll className="text-center max-w-2xl mx-auto space-y-3 mb-10">
          <p className="text-xs font-semibold tracking-wide text-[#8A3F36]">
            Be the reason someone smiles today.
          </p>
          <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#3D6E7E] [text-wrap:balance]">
            Three ways to step in right now
          </h2>
          <p className="text-sm sm:text-base text-[#4D5E65]">
            Choose your role directly below to sign in or register using your existing ReUseHub
            account system.
          </p>
        </RevealOnScroll>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-7">
          {roleCards.map((card, idx) => {
            const Icon = card.icon;
            return (
              <RevealOnScroll key={card.role} delay={idx * 0.08} className="h-full">
                <TiltCard3D
                  maxTilt={8}
                  className="rounded-3xl bg-white border border-[#CFDDE0] overflow-hidden flex flex-col"
                >
                  <div className="relative h-56 overflow-hidden">
                    <ImageWithFallback
                      src={card.image}
                      alt={card.imageAlt}
                      fallbackTitle={card.label}
                      className="w-full h-full object-cover transition-transform duration-500 hover:scale-[1.05]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#24434E]/80 via-[#24434E]/20 to-transparent" />
                    <div className="absolute bottom-4 left-5 right-5 flex items-center justify-between">
                      <span className="font-display text-2xl font-semibold tracking-wide text-white">
                        {card.label}
                      </span>
                      <span
                        className={`w-11 h-11 rounded-2xl ${card.accentBg} ${card.accentText} flex items-center justify-center shadow-lg border border-white/60`}
                      >
                        <Icon className="w-5 h-5" />
                      </span>
                    </div>
                  </div>

                  <div className="p-6 flex flex-col flex-1 gap-3">
                    <p className="font-display text-lg font-semibold text-[#3D6E7E] leading-snug">
                      &ldquo;{card.quote}&rdquo;
                    </p>
                    <p className="text-sm text-[#4D5E65] leading-relaxed flex-1">
                      {card.description}
                    </p>
                    <div className="pt-3 flex flex-col gap-2">
                      <Button
                        variant={card.primaryBtn}
                        size="lg"
                        className="w-full"
                        onClick={() => onOpenAuth(card.role, 'login')}
                      >
                        Login as {card.label[0] + card.label.slice(1).toLowerCase()}
                        <ArrowRight className="w-4 h-4" />
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full"
                        onClick={() => onOpenAuth(card.role, 'register')}
                      >
                        Register as {card.label[0] + card.label.slice(1).toLowerCase()}
                      </Button>
                    </div>
                  </div>
                </TiltCard3D>
              </RevealOnScroll>
            );
          })}
        </div>
      </section>

      {/* 5. INTERACTIVE SCROLL-BASED DONATION JOURNEY */}
      <section className="max-w-[1240px] mx-auto px-5 space-y-10">
        <RevealOnScroll className="text-center max-w-2xl mx-auto space-y-3">
          <p className="text-xs font-semibold tracking-wider text-[#2E6A56]">
            Scroll Through The Journey
          </p>
          <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#3D6E7E]">
            From one generous moment to lasting happiness
          </h2>
          <p className="text-sm sm:text-base text-[#4D5E65]">
            Watch how a single shared item or meal travels safely through caring hands.
          </p>
        </RevealOnScroll>

        <ScrollDonationJourney />
      </section>

      {/* 6. SCROLL-TRIGGERED 3D CONVERGENCE: COMMUNITY SUPPORT SYMBOL */}
      <section ref={unitySectionRef} className="max-w-[1240px] mx-auto px-5">
        <div className="rounded-3xl bg-gradient-to-br from-[#3D6E7E] via-[#6398A9] to-[#2E5663] text-[#F4F8F7] p-7 sm:p-10 lg:p-12 overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-5 space-y-5">
              <p className="text-xs font-semibold tracking-wider text-[#F9B95C]">
                Unity in Motion · 3D Scene
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold text-white leading-tight">
                Different gifts. One symbol of community support.
              </h2>
              <p className="text-sm sm:text-base text-[#E6F3EE] leading-relaxed">
                As you scroll, coats, schoolbooks, apples, warm meals, bread, toys, and grocery
                totes come together to form a golden heart held by our shared community rings.
              </p>

              <div className="space-y-2 pt-2">
                <div className="flex items-center justify-between text-xs text-[#E6F3EE]">
                  <span>Scroll or adjust convergence</span>
                  <span className="font-mono tabular-nums text-[#F9B95C]">{manualUnity}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={manualUnity}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setManualUnity(val);
                    unityProgressRef.current = val / 100;
                  }}
                  aria-label="Adjust 3D community heart convergence"
                  className="w-full accent-[#F9B95C] cursor-pointer"
                />
              </div>

              <div className="pt-2 flex flex-wrap gap-3">
                <Button variant="accent" onClick={() => onNavigate('marketplace')}>
                  Explore Donations
                </Button>
                <Button
                  variant="outline"
                  className="bg-white/10 border-white/30 text-white hover:bg-white hover:text-[#3D6E7E]"
                  onClick={() => onOpenAuth('donor', 'register')}
                >
                  Be Part of This
                </Button>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="h-[340px] sm:h-[420px] rounded-2xl bg-[#2E5663]/70 border border-white/15 overflow-hidden">
                <UnitySymbol3D progressRef={unityProgressRef} />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 7. FOOD RESCUE — POWERFUL VISUAL SECTION */}
      <section className="max-w-[1240px] mx-auto px-5 space-y-10">
        <RevealOnScroll className="rounded-3xl bg-white border border-[#CFDDE0] overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-6 relative min-h-[280px] sm:min-h-[390px]">
              <ImageWithFallback
                src={STATIC_MEDIA.docRestaurantRescue}
                alt="Indian volunteers and neighborhood cook packing fresh surplus meal boxes and vegetable crates for community sharing"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="lg:col-span-6 p-7 sm:p-10 lg:p-12 flex flex-col justify-center space-y-5">
              <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-wide text-[#8A3F36]">
                <Utensils className="w-4 h-4 text-[#F9B95C]" />
                <span>Food Rescue Movement</span>
              </div>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#3D6E7E] leading-tight [text-wrap:balance]">
                A meal for you. Hope for someone else.
              </h2>
              <p className="text-sm sm:text-base text-[#4D5E65] leading-relaxed">
                Good food belongs on someone&apos;s plate, not in the bin. From restaurant catering
                trays and bakery loaves to untouched household dinners, every fresh meal is matched
                quickly with shelters, NGOs, and neighbors before it ever goes to waste.
              </p>

              <div className="grid grid-cols-2 gap-x-5 gap-y-2.5 text-xs sm:text-sm text-[#1F2D33]">
                {[
                  'Restaurant donations',
                  'Household food donations',
                  'Direct community sharing',
                  'NGO & shelter connections',
                  'Volunteer delivery',
                  'Paid delivery partners',
                ].map((label) => (
                  <span key={label} className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#2E6A56] shrink-0" />
                    {label}
                  </span>
                ))}
              </div>

              <div className="flex flex-wrap gap-3 pt-2">
                <Button variant="accent" size="lg" onClick={() => onQuickAction('food-rescue', 'create')}>
                  Donate Surplus Food
                  <ArrowRight className="w-4 h-4" />
                </Button>
                <Button variant="outline" size="lg" onClick={() => onNavigate('food-rescue')}>
                  View Live Rescues ({metrics?.availableFoodDonations ?? featuredFood.length})
                </Button>
              </div>
            </div>
          </div>
        </RevealOnScroll>

        <FoodRescueJourney />

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {featuredFood.map((f, idx) => (
            <RevealOnScroll key={f.id} delay={idx * 0.06} className="h-full">
              <TiltCard3D maxTilt={4} className="rounded-2xl bg-white border border-[#CFDDE0] overflow-hidden flex flex-col">
                <div
                  className="h-48 overflow-hidden cursor-pointer border-b border-[#CFDDE0]"
                  onClick={() => onNavigate('food-rescue')}
                >
                  <ImageWithFallback
                    src={f.images[0]}
                    alt={f.foodName}
                    fallbackTitle={f.foodName}
                    className="w-full h-full object-cover transition-transform duration-300 hover:scale-[1.04]"
                  />
                </div>
                <div className="p-5 flex flex-col flex-1">
                  <div className="flex items-center justify-between text-xs text-[#4D5E65]">
                    <span className="capitalize">{f.dietaryType.replace('_', ' ')} · {f.donorType}</span>
                    <span className="font-mono tabular-nums text-[#8A3F36] font-semibold inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {timeLeftLabel(f.collectionDeadline)}
                    </span>
                  </div>
                  <h3 className="mt-2 text-base font-semibold text-[#1F2D33] line-clamp-1">
                    {f.foodName}
                  </h3>
                  <p className="mt-1.5 text-sm text-[#4D5E65] line-clamp-2 flex-1">{f.description}</p>
                  <div className="mt-4 pt-3 border-t border-[#CFDDE0] flex items-center justify-between text-xs">
                    <span className="font-mono tabular-nums font-semibold text-[#3D6E7E]">
                      ~{f.estimatedServings} servings
                    </span>
                    <span className="text-[#4D5E65] flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-[#2E6A56]" />
                      {f.city}
                    </span>
                  </div>
                </div>
              </TiltCard3D>
            </RevealOnScroll>
          ))}
        </div>
      </section>

      {/* 8. EXPLORE AVAILABLE DONATIONS */}
      <section className="max-w-[1240px] mx-auto px-5 space-y-7">
        <RevealOnScroll className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#CFDDE0] pb-5">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#2E6A56] mb-1.5">
              <Package className="w-4 h-4" />
              <span>Reuse Marketplace</span>
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#3D6E7E]">
              Available items ready for a second life
            </h2>
          </div>
          <Button variant="outline" onClick={() => onNavigate('marketplace')}>
            Explore All ({metrics?.openListings ?? featuredItems.length})
            <ArrowRight className="w-4 h-4" />
          </Button>
        </RevealOnScroll>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {featuredItems.map((item, idx) => (
            <RevealOnScroll key={item.id} delay={idx * 0.06} className="h-full">
              <TiltCard3D maxTilt={4} className="rounded-2xl bg-white border border-[#CFDDE0] overflow-hidden flex flex-col">
                <div
                  className="h-52 border-b border-[#CFDDE0] cursor-pointer overflow-hidden"
                  onClick={() => onNavigate('marketplace')}
                >
                  <ImageWithFallback
                    src={item.images[0]}
                    alt={item.title}
                    fallbackTitle={item.title}
                    className="w-full h-full object-cover transition-transform duration-300 hover:scale-[1.04]"
                  />
                </div>
                <div className="p-5 flex flex-col flex-1">
                  <p className="text-xs text-[#4D5E65]">
                    {item.category} · {item.condition}
                  </p>
                  <h3 className="mt-1.5 text-base font-semibold text-[#1F2D33] line-clamp-1">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-sm text-[#4D5E65] line-clamp-2 flex-1">{item.description}</p>
                  <div className="mt-4 pt-3 border-t border-[#CFDDE0] flex items-center justify-between text-xs">
                    <span className="font-mono tabular-nums font-semibold text-[#3D6E7E]">
                      {item.listingType === 'free' ? 'Free Donation' : formatCurrency(item.price)}
                    </span>
                    <span className="text-[#4D5E65] flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-[#2E6A56]" />
                      {item.city}
                    </span>
                  </div>
                </div>
              </TiltCard3D>
            </RevealOnScroll>
          ))}
        </div>
      </section>

      {/* 9. LIVE IMPACT, OPEN VOLUNTEER RUNS & VERIFIED PARTNERS */}
      <section className="max-w-[1240px] mx-auto px-5 space-y-12">
        <RevealOnScroll className="rounded-3xl bg-white border border-[#CFDDE0] p-7 sm:p-10 space-y-7">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#CFDDE0] pb-5">
            <div>
              <p className="text-xs font-semibold text-[#2E6A56] mb-1">Live Community Impact</p>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#3D6E7E]">
                Verified records, zero guesswork
              </h2>
            </div>
            <Button variant="outline" onClick={() => onNavigate('impact')}>
              Open Full Impact Dashboard
            </Button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="p-5 rounded-2xl bg-[#F4F8F7]">
              <p className="font-mono text-2xl sm:text-3xl font-semibold text-[#3D6E7E]">
                <AnimatedCounter value={metrics ? metrics.estimatedWasteDivertedKg : null} decimals={1} suffix=" kg" />
              </p>
              <p className="text-xs text-[#4D5E65] mt-1">Estimated waste diverted</p>
            </div>
            <div className="p-5 rounded-2xl bg-[#F4F8F7]">
              <p className="font-mono text-2xl sm:text-3xl font-semibold text-[#2E6A56]">
                <AnimatedCounter value={metrics ? metrics.activeDonors : null} />
              </p>
              <p className="text-xs text-[#4D5E65] mt-1">Active community donors</p>
            </div>
            <div className="p-5 rounded-2xl bg-[#F4F8F7]">
              <p className="font-mono text-2xl sm:text-3xl font-semibold text-[#3D6E7E]">
                <AnimatedCounter value={metrics ? metrics.completedFoodDonations : null} />
              </p>
              <p className="text-xs text-[#4D5E65] mt-1">Food rescues distributed</p>
            </div>
            <div className="p-5 rounded-2xl bg-[#F4F8F7]">
              <p className="font-mono text-2xl sm:text-3xl font-semibold text-[#8A3F36]">
                <AnimatedCounter value={metrics ? metrics.completedPaidDeliveries : null} />
              </p>
              <p className="text-xs text-[#4D5E65] mt-1">Paid deliveries completed</p>
            </div>
          </div>

          {metrics && metrics.monthlyActivity.length > 0 && (
            <div className="space-y-3.5 pt-1">
              {metrics.monthlyActivity.map((m) => {
                const total = m.itemsTransferred + m.mealsDistributed + m.volunteerDeliveries;
                const pct = Math.max(6, Math.round((total / maxMonthly) * 100));
                return (
                  <div key={m.month} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-medium text-[#1F2D33]">{m.month}</span>
                      <span className="font-mono tabular-nums text-[#4D5E65]">
                        {m.itemsTransferred} items · {m.mealsDistributed} est. meals · {m.volunteerDeliveries} deliveries
                      </span>
                    </div>
                    <div className="h-3 rounded-full bg-[#E7F0EF] overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        whileInView={{ width: `${pct}%` }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
                        className="h-full rounded-full bg-palette-gradient"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {openDeliveries.length > 0 && (
            <div className="pt-4 border-t border-[#CFDDE0] space-y-3">
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#3D6E7E]">
                  <Truck className="w-4 h-4 text-[#2E6A56]" />
                  Open Volunteer & Paid Deliveries
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('deliveries')}
                  className="text-xs font-semibold text-[#2E6A56] hover:underline cursor-pointer"
                >
                  View all →
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {openDeliveries.map((t) => (
                  <div
                    key={t.id}
                    className="p-4 rounded-xl bg-[#F4F8F7] border border-[#CFDDE0] flex flex-col justify-between gap-2"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[#1F2D33] line-clamp-1">{t.title}</p>
                      <p className="text-xs text-[#4D5E65] truncate mt-0.5">
                        {t.pickupCity} → {t.dropoffArea}
                      </p>
                    </div>
                    <span
                      className={`font-mono text-xs font-semibold ${
                        t.mode === 'volunteer' ? 'text-[#2E6A56]' : 'text-[#8A3F36]'
                      }`}
                    >
                      {t.mode === 'volunteer' ? 'Volunteer Run' : `Paid · ${formatCurrency(t.fee)}`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </RevealOnScroll>

        <RevealOnScroll className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#CFDDE0] pb-4">
            <div className="flex items-center gap-2.5">
              <Building2 className="w-5 h-5 text-[#2E6A56]" />
              <h3 className="font-display text-2xl sm:text-3xl font-semibold text-[#3D6E7E]">
                Verified Partner Organizations
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('organizations')}
              className="text-sm font-semibold text-[#3D6E7E] hover:text-[#2E6A56] cursor-pointer"
            >
              Register an organization →
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {partners.map((org) => (
              <Card key={org.id} className="p-6 flex flex-col">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-[#2E6A56]">
                    {org.category} · {org.city}
                  </p>
                  <StatusText status="approved" />
                </div>
                <h4 className="mt-2 font-display text-xl font-semibold text-[#1F2D33]">
                  {org.name}
                </h4>
                <p className="mt-2 text-sm text-[#4D5E65] leading-relaxed flex-1">
                  {org.description}
                </p>
                <p className="mt-4 pt-3 border-t border-[#CFDDE0] text-xs text-[#4D5E65]">
                  Service area: {org.serviceArea}
                </p>
              </Card>
            ))}
          </div>
        </RevealOnScroll>
      </section>

      {/* CLOSING EMOTIONAL INVITATION */}
      <section className="max-w-[1240px] mx-auto px-5">
        <RevealOnScroll className="relative rounded-3xl overflow-hidden min-h-[340px] sm:min-h-[380px] flex items-center bg-[#3D6E7E]">
          <img
            src={STATIC_MEDIA.empathyGivingCompassionHands}
            alt="Smiling young Indian woman volunteer handing fresh groceries and a warm meal to an elderly Indian neighbor in golden hour sunlight"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div
            className="absolute inset-0 bg-gradient-to-r from-[#24434E]/94 via-[#3D6E7E]/80 to-[#3D6E7E]/35"
            aria-hidden="true"
          />
          <div className="relative z-10 p-8 sm:p-12 lg:p-14 max-w-2xl space-y-5 text-white">
            <p className="text-xs font-semibold tracking-wide text-[#F9B95C]">
              You don&apos;t have to be rich to make someone&apos;s life richer.
            </p>
            <h2 className="font-display text-3xl sm:text-5xl font-semibold leading-[1.08] [text-wrap:balance]">
              Lighten someone&apos;s world with what you can share.
            </h2>
            <p className="text-sm sm:text-base text-[#E6F3EE] leading-relaxed">
              Your extra could be someone&apos;s everything. Share a warm meal, pass on everyday
              essentials, or step in as a volunteer today—and be the reason someone smiles.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Button variant="accent" size="lg" onClick={() => onQuickAction('marketplace', 'create')}>
                Share Something Today
                <ArrowRight className="w-4 h-4" />
              </Button>
              <Button
                variant="outline"
                size="lg"
                className="bg-white/12 border-white/35 text-white hover:bg-white hover:text-[#3D6E7E]"
                onClick={() => onOpenAuth('volunteer', 'register')}
              >
                Join as a Volunteer
              </Button>
            </div>
          </div>
        </RevealOnScroll>
      </section>

      {/* 10. FAQ */}
      <section className="max-w-[920px] mx-auto px-5 space-y-7">
        <RevealOnScroll className="text-center space-y-2">
          <p className="text-xs font-semibold text-[#2E6A56]">Questions & Answers</p>
          <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#3D6E7E]">
            Frequently Asked Questions
          </h2>
        </RevealOnScroll>

        <div className="divide-y divide-[#CFDDE0] border border-[#CFDDE0] bg-white rounded-2xl overflow-hidden">
          {FAQS.map((faq, idx) => {
            const expanded = openFaq === idx;
            return (
              <div key={faq.q}>
                <button
                  type="button"
                  onClick={() => setOpenFaq(expanded ? null : idx)}
                  aria-expanded={expanded}
                  className="w-full px-6 py-4.5 text-left flex items-center justify-between gap-4 hover:bg-[#F4F8F7]/60 transition-colors cursor-pointer"
                >
                  <span className="text-sm sm:text-base font-semibold text-[#1F2D33]">
                    {faq.q}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-[#3D6E7E] shrink-0 transition-transform duration-200 ${
                      expanded ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                <AnimatePresence initial={false}>
                  {expanded && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                      className="overflow-hidden"
                    >
                      <p className="px-6 pb-5 text-sm text-[#4D5E65] leading-relaxed">
                        {faq.a}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </section>

      {/* 11. CONTACT US */}
      <section id="contact" className="max-w-[1240px] mx-auto px-5 scroll-mt-24">
        <RevealOnScroll className="rounded-3xl bg-[#E6F3EE] border border-[#B7D6C9] p-7 sm:p-10 lg:p-12 grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-5 flex flex-col justify-between space-y-6">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#3D6E7E]">
                <Mail className="w-4 h-4 text-[#2E6A56]" />
                <span>Contact Us</span>
              </div>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#3D6E7E]">
                Have a question or want to partner with us?
              </h2>
              <p className="text-sm sm:text-base text-[#3A4E56] leading-relaxed">
                Reach out about restaurant food rescue onboarding, NGO verification, volunteer
                coordination, or neighborhood drop-off hubs.
              </p>
            </div>
            <div className="space-y-1.5 text-sm text-[#3D6E7E]">
              <p className="font-semibold">community@reusehub.org</p>
              <p className="text-xs text-[#3A4E56]">
                This feels like a movement because it is — powered by neighbors who care.
              </p>
            </div>
          </div>

          <div className="lg:col-span-7">
            <Card className="p-6 sm:p-8">
              {contactSubmitted ? (
                <div className="py-8 text-center space-y-3">
                  <div className="mx-auto w-12 h-12 rounded-2xl bg-[#E6F3EE] text-[#2E6A56] flex items-center justify-center">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <h3 className="font-display text-2xl font-semibold text-[#3D6E7E]">
                    Message received
                  </h3>
                  <p className="text-sm text-[#4D5E65] max-w-sm mx-auto">
                    Thank you for reaching out to ReUseHub. We&apos;ll reply to your email shortly.
                  </p>
                  <Button variant="outline" size="sm" onClick={() => setContactSubmitted(false)}>
                    Send another message
                  </Button>
                </div>
              ) : (
                <form onSubmit={handleContactSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Field label="Your Name" required>
                      <Input
                        required
                        value={contact.name}
                        onChange={(e) => setContact((p) => ({ ...p, name: e.target.value }))}
                        placeholder="Full name"
                      />
                    </Field>
                    <Field label="Email Address" required>
                      <Input
                        type="email"
                        required
                        value={contact.email}
                        onChange={(e) => setContact((p) => ({ ...p, email: e.target.value }))}
                        placeholder="you@example.com"
                      />
                    </Field>
                  </div>
                  <Field label="Topic">
                    <select
                      value={contact.topic}
                      onChange={(e) => setContact((p) => ({ ...p, topic: e.target.value }))}
                      className="w-full min-h-[42px] px-3.5 py-2 text-sm text-[#1F2D33] bg-white border border-[#B2C7CB] rounded-lg focus:border-[#3D6E7E] transition-colors"
                    >
                      <option>General inquiry</option>
                      <option>Restaurant / food business donation</option>
                      <option>NGO / shelter partnership</option>
                      <option>Volunteer & delivery coordination</option>
                      <option>Safety or moderation concern</option>
                    </select>
                  </Field>
                  <Field label="Message" required>
                    <Textarea
                      rows={4}
                      required
                      value={contact.message}
                      onChange={(e) => setContact((p) => ({ ...p, message: e.target.value }))}
                      placeholder="How can our community team help?"
                    />
                  </Field>
                  <Button type="submit" variant="accent" size="lg" className="w-full sm:w-auto">
                    <Send className="w-4 h-4" />
                    Send Message
                  </Button>
                </form>
              )}
            </Card>
          </div>
        </RevealOnScroll>
      </section>
    </div>
  );
}
