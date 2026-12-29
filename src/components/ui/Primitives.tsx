import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Info,
  Package,
  X,
  XCircle,
} from 'lucide-react';

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'accent' | 'ghost' | 'danger' | 'outline';
  size?: 'sm' | 'md' | 'lg';
}) {
  const base =
    'inline-flex items-center justify-center gap-2 font-semibold rounded-xl transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98]';
  const sizes = {
    sm: 'text-xs px-3.5 py-1.5 min-h-[36px]',
    md: 'text-sm px-4.5 py-2.5 min-h-[42px]',
    lg: 'text-sm px-6 py-3 min-h-[48px]',
  };
  const variants = {
    primary: 'bg-[#3D6E7E] text-white hover:bg-[#2E5663] shadow-[0_8px_18px_-10px_rgba(99,152,169,0.6)]',
    accent: 'bg-[#F9B95C] text-[#1F2D33] hover:bg-[#ECA43E] shadow-[0_10px_22px_-10px_rgba(249,185,92,0.7)]',
    secondary: 'bg-[#96C7B3] text-[#1F2D33] hover:bg-[#7EB7A0]',
    coral: 'bg-[#D7897F] text-[#1F2D33] hover:bg-[#C87469]',
    outline: 'bg-white border border-[#B2C7CB] text-[#1F2D33] hover:border-[#6398A9] hover:text-[#2E5A69]',
    ghost: 'bg-transparent text-[#1F2D33] hover:bg-[#E8F1F0]',
    danger: 'bg-[#9B2C2C] text-white hover:bg-[#7F1D1D]',
  };
  return (
    <button className={`${base} ${sizes[size]} ${variants[variant]} ${className}`} {...props}>
      {children}
    </button>
  );
}

export function Card({
  className = '',
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`bg-white border border-[#CFDDE0] rounded-2xl shadow-[0_4px_20px_-14px_rgba(99,152,169,0.2)] ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  maxWidth = 'max-w-xl',
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1F2D33]/50 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`w-full ${maxWidth} max-h-[90vh] bg-white border border-[#CFDDE0] rounded-2xl flex flex-col overflow-hidden`}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-[#CFDDE0]">
          <div className="min-w-0">
            <h2 className="text-xl font-semibold text-[#1F2D33] font-display">{title}</h2>
            {subtitle && <p className="mt-1 text-sm text-[#4D5E65]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-lg text-[#4D5E65] hover:bg-[#E7F0EF] hover:text-[#1F2D33] transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="px-6 py-5 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function Field({
  label,
  hint,
  required,
  children,
}: {
  label: string;
  hint?: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-[#1F2D33]">
        {label}
        {required && <span className="text-[#9B2C2C] ml-0.5">*</span>}
      </span>
      {children}
      {hint && <span className="block text-xs text-[#4D5E65]">{hint}</span>}
    </label>
  );
}

export function Input({ className = '', ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={`w-full min-h-[42px] px-3.5 py-2 text-sm text-[#1F2D33] bg-white border border-[#B2C7CB] rounded-lg placeholder:text-[#788B91] focus:border-[#3D6E7E] transition-colors ${className}`}
      {...props}
    />
  );
}

export function Textarea({
  className = '',
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={`w-full px-3.5 py-2.5 text-sm text-[#1F2D33] bg-white border border-[#B2C7CB] rounded-lg placeholder:text-[#788B91] focus:border-[#3D6E7E] transition-colors ${className}`}
      {...props}
    />
  );
}

export function Select({
  className = '',
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={`w-full min-h-[42px] px-3.5 py-2 text-sm text-[#1F2D33] bg-white border border-[#B2C7CB] rounded-lg focus:border-[#3D6E7E] transition-colors ${className}`}
      {...props}
    >
      {children}
    </select>
  );
}

// Accessible semantic status text (color + explicit icon + text — never hue-only, never pill-cluttered)
export function StatusText({ status }: { status: string }) {
  const normalized = status.toLowerCase();
  let tone = 'text-[#4D5E65]';
  let Icon = Info;
  if (
    ['available', 'approved', 'completed', 'delivered', 'distributed', 'accepted', 'open', 'resolved'].includes(
      normalized,
    )
  ) {
    tone = 'text-[#3D6E7E]';
    Icon = CheckCircle2;
  } else if (['pending', 'reserved', 'assigned', 'picked_up', 'reviewed'].includes(normalized)) {
    tone = 'text-[#8A3F36]';
    Icon = Clock;
  } else if (['rejected', 'cancelled', 'expired', 'suspended', 'unavailable', 'dismissed'].includes(normalized)) {
    tone = 'text-[#9B2C2C]';
    Icon = XCircle;
  }

  const label = normalized.replace(/_/g, ' ');
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium capitalize whitespace-nowrap ${tone}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function EmptyState({
  title,
  description,
  action,
  icon: Icon = Package,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div className="py-14 px-6 text-center bg-white border border-[#CFDDE0] rounded-xl">
      <div className="mx-auto w-11 h-11 rounded-xl bg-[#E6F3EE] text-[#3D6E7E] flex items-center justify-center mb-4">
        <Icon className="w-5 h-5" />
      </div>
      <h3 className="text-base font-semibold text-[#1F2D33]">{title}</h3>
      <p className="mt-1.5 max-w-md mx-auto text-sm text-[#4D5E65]">{description}</p>
      {action && <div className="mt-5 flex items-center justify-center gap-3">{action}</div>}
    </div>
  );
}

export function Banner({
  tone = 'info',
  children,
  onDismiss,
}: {
  tone?: 'info' | 'error' | 'success' | 'warning';
  children: React.ReactNode;
  onDismiss?: () => void;
}) {
  const styles = {
    info: 'bg-[#E6F3EE] text-[#3D6E7E] border-[#B7D6C9]',
    success: 'bg-[#E6F3EE] text-[#3D6E7E] border-[#B7D6C9]',
    warning: 'bg-[#FFF3DD] text-[#8A3F36] border-[#FAD293]',
    error: 'bg-[#FDECEC] text-[#9B2C2C] border-[#F5C6C6]',
  };
  const Icon = tone === 'error' ? AlertCircle : tone === 'warning' ? AlertCircle : CheckCircle2;
  return (
    <div
      className={`flex items-start justify-between gap-3 px-4 py-3 text-sm border rounded-xl ${styles[tone]}`}
      role={tone === 'error' ? 'alert' : 'status'}
    >
      <div className="flex items-start gap-2.5">
        <Icon className="w-4 h-4 mt-0.5 shrink-0" />
        <div className="leading-relaxed">{children}</div>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
          aria-label="Dismiss message"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

export function ImageWithFallback({
  src,
  alt,
  fallbackTitle,
  className = '',
}: {
  src?: string;
  alt: string;
  fallbackTitle?: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#E6F3EE] text-[#2E6A56] p-4 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <Package className="w-7 h-7 opacity-60 mb-1.5" />
        {fallbackTitle && (
          <span className="text-xs font-medium text-[#3D6E7E] line-clamp-2 max-w-[180px]">
            {fallbackTitle}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function SegmentedTabs<T extends string>({
  value,
  onChange,
  tabs,
}: {
  value: T;
  onChange: (next: T) => void;
  tabs: { id: T; label: string; count?: number }[];
}) {
  return (
    <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#E7F0EF] rounded-lg">
      {tabs.map((tab) => {
        const active = value === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={`px-3.5 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              active
                ? 'bg-white text-[#3D6E7E]'
                : 'text-[#4D5E65] hover:text-[#1F2D33]'
            }`}
          >
            {tab.label}
            {typeof tab.count === 'number' && tab.count > 0 && (
              <span className="ml-1.5 text-xs tabular-nums opacity-75">({tab.count})</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export interface ToastItem {
  id: number;
  message: string;
  tone: 'success' | 'error' | 'info';
}

export function ToastHost({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: number) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div className="fixed bottom-5 right-5 z-[60] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto flex items-start justify-between gap-3 px-4 py-3 text-sm rounded-xl border bg-white ${
            t.tone === 'error'
              ? 'border-[#F5C6C6] text-[#9B2C2C]'
              : 'border-[#B7D6C9] text-[#3D6E7E]'
          }`}
        >
          <span>{t.message}</span>
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            className="opacity-60 hover:opacity-100 cursor-pointer"
            aria-label="Close notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
}

export function SkeletonGrid({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="bg-white border border-[#CFDDE0] rounded-xl overflow-hidden animate-pulse">
          <div className="h-44 bg-[#E7F0EF]" />
          <div className="p-5 space-y-3">
            <div className="h-3 w-24 bg-[#E7F0EF] rounded" />
            <div className="h-5 w-3/4 bg-[#E7F0EF] rounded" />
            <div className="h-4 w-full bg-[#E7F0EF] rounded" />
          </div>
        </div>
      ))}
    </div>
  );
}
