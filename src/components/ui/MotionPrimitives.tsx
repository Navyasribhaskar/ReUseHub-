import React, { useEffect, useRef, useState } from 'react';
import { motion, useInView, useMotionValue, useReducedMotion, useSpring } from 'framer-motion';
import { ArrowRight, Building2, HeartHandshake, PackageCheck, Truck, UtensilsCrossed } from 'lucide-react';

export function RevealOnScroll({
  children,
  className = '',
  delay = 0,
  y = 22,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  y?: number;
}) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      initial={reduced ? { opacity: 1 } : { opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.14 }}
      transition={{ duration: 0.52, delay, ease: [0.16, 1, 0.3, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function TiltCard3D({
  children,
  className = '',
  maxTilt = 7,
}: {
  children: React.ReactNode;
  className?: string;
  maxTilt?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const rotX = useMotionValue(0);
  const rotY = useMotionValue(0);
  const smoothX = useSpring(rotX, { stiffness: 220, damping: 24 });
  const smoothY = useSpring(rotY, { stiffness: 220, damping: 24 });
  const [hovered, setHovered] = useState(false);

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reduced || !ref.current || e.pointerType === 'touch') return;
    const rect = ref.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    rotX.set(-py * maxTilt * 2);
    rotY.set(px * maxTilt * 2);
  };

  const handleLeave = () => {
    setHovered(false);
    rotX.set(0);
    rotY.set(0);
  };

  return (
    <div style={{ perspective: '1000px' }} className="h-full">
      <motion.div
        ref={ref}
        onPointerEnter={() => setHovered(true)}
        onPointerMove={handleMove}
        onPointerLeave={handleLeave}
        style={
          reduced
            ? undefined
            : {
                rotateX: smoothX,
                rotateY: smoothY,
                transformStyle: 'preserve-3d',
              }
        }
        className={`h-full transition-shadow duration-200 ${
          hovered ? 'shadow-[0_22px_45px_-20px_rgba(61,110,126,0.28)]' : 'shadow-[0_8px_24px_-16px_rgba(61,110,126,0.16)]'
        } ${className}`}
      >
        {children}
      </motion.div>
    </div>
  );
}

export function AnimatedCounter({
  value,
  decimals = 0,
  suffix = '',
}: {
  value: number | null;
  decimals?: number;
  suffix?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.4 });
  const reduced = useReducedMotion();
  const [display, setDisplay] = useState<number>(value ?? 0);

  useEffect(() => {
    if (value === null) return;
    if (reduced || !inView) {
      setDisplay(value);
      return;
    }
    const startVal = 0;
    const duration = 900;
    const start = performance.now();
    let raf = 0;

    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      // Ease out cubic
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(startVal + (value - startVal) * eased);
      if (t < 1) {
        raf = requestAnimationFrame(step);
      } else {
        setDisplay(value);
      }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, inView, reduced]);

  if (value === null) return <span ref={ref}>—</span>;
  const formatted =
    decimals > 0
      ? display.toFixed(decimals)
      : Math.round(display).toLocaleString();

  return (
    <span ref={ref} className="tabular-nums">
      {formatted}
      {suffix}
    </span>
  );
}

export function FoodRescueJourney({
  onSelectStep,
}: {
  onSelectStep?: (stepId: string) => void;
}) {
  const [active, setActive] = useState(0);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (reduced) return;
    const id = window.setInterval(() => {
      setActive((prev) => (prev + 1) % 4);
    }, 2800);
    return () => clearInterval(id);
  }, [reduced]);

  const stages = [
    {
      id: 'source',
      title: 'Restaurant / Household',
      subtitle: 'Fresh untouched surplus is prepared with allergen & pickup details.',
      icon: UtensilsCrossed,
      accent: '#3D6E7E',
    },
    {
      id: 'donation',
      title: 'Food Donation',
      subtitle: 'Safely sealed trays or dry pantry boxes are listed with real deadlines.',
      icon: PackageCheck,
      accent: '#2E6A56',
    },
    {
      id: 'delivery',
      title: 'Volunteer / Delivery Partner',
      subtitle: 'Cargo-bike riders or paid couriers claim and transport donations.',
      icon: Truck,
      accent: '#F9B95C',
    },
    {
      id: 'recipient',
      title: 'NGO / Shelter / People in Need',
      subtitle: 'Verified kitchens and families receive nourishing meals with dignity.',
      icon: Building2,
      accent: '#3D6E7E',
    },
  ];

  return (
    <div className="relative">
      {/* Desktop animated connecting flow line */}
      <div className="hidden lg:block absolute top-[46px] left-[10%] right-[10%] h-0.5 pointer-events-none" aria-hidden="true">
        <svg viewBox="0 0 800 10" preserveAspectRatio="none" className="w-full h-3 overflow-visible">
          <line
            x1="0"
            y1="5"
            x2="800"
            y2="5"
            stroke="#CFDDE0"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <line
            x1="0"
            y1="5"
            x2="800"
            y2="5"
            stroke="#2E6A56"
            strokeWidth="2.5"
            strokeDasharray="10 12"
            className="animate-dash-flow"
            strokeLinecap="round"
          />
        </svg>
        {!reduced && (
          <motion.div
            animate={{ left: `${active * 33.33}%` }}
            transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
            className="absolute -top-1 w-3.5 h-3.5 rounded-full bg-[#F9B95C] border-2 border-white shadow-sm -translate-x-1/2"
          />
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 relative z-10">
        {stages.map((stage, idx) => {
          const Icon = stage.icon;
          const isActive = active === idx;
          return (
            <button
              key={stage.id}
              type="button"
              onClick={() => {
                setActive(idx);
                onSelectStep?.(stage.id);
              }}
              className={`group text-left rounded-2xl p-5 border transition-all duration-200 cursor-pointer flex flex-col gap-3 ${
                isActive
                  ? 'bg-white border-[#2E6A56] shadow-[0_18px_36px_-18px_rgba(61,110,126,0.28)] -translate-y-1'
                  : 'bg-white/85 border-[#CFDDE0] hover:border-[#2E6A56]/60 hover:bg-white'
              }`}
            >
              <div className="flex items-center justify-between">
                <div
                  className="w-11 h-11 rounded-xl flex items-center justify-center transition-transform duration-200 group-hover:scale-105"
                  style={{
                    backgroundColor: isActive ? stage.accent : '#E6F3EE',
                    color: isActive ? (stage.accent === '#F9B95C' ? '#1F2D33' : '#FFFFFF') : '#3D6E7E',
                  }}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <span className="font-mono text-xs tabular-nums text-[#4D5E65]">0{idx + 1}</span>
              </div>

              <div className="space-y-1.5">
                <h3 className="text-base font-semibold text-[#1F2D33] leading-snug">
                  {stage.title}
                </h3>
                <p className="text-xs sm:text-sm text-[#4D5E65] leading-relaxed">
                  {stage.subtitle}
                </p>
              </div>

              {idx < 3 && (
                <div className="lg:hidden mt-auto pt-1 flex items-center gap-1 text-xs font-medium text-[#2E6A56]">
                  <span>Next step</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </div>
              )}
              {idx === 3 && (
                <div className="mt-auto pt-1 flex items-center gap-1.5 text-xs font-medium text-[#3D6E7E]">
                  <HeartHandshake className="w-3.5 h-3.5 text-[#F9B95C]" />
                  <span>Impact recorded live</span>
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
