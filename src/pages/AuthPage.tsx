import React, { useEffect, useState } from 'react';
import { Gift, HandHeart, HeartHandshake, ShieldCheck } from 'lucide-react';
import { SELECTABLE_ROLES, type AppView, type UserRole } from '../../shared/types.ts';
import { apiRequest } from '../lib/api.ts';
import { useAuth } from '../context/AuthContext.tsx';
import {
  Banner,
  Button,
  Card,
  Field,
  Input,
  SegmentedTabs,
  Select,
} from '../components/ui/Primitives.tsx';

type AuthMode = 'login' | 'register' | 'reset' | 'claim-admin';

const ROLE_META: Partial<
  Record<
    Exclude<UserRole, 'admin'>,
    { title: string; subtitle: string; icon: React.ComponentType<{ className?: string }>; bg: string; color: string }
  >
> = {
  donor: {
    title: 'Donor Portal',
    subtitle: 'Share reusable essentials or fresh surplus food with neighbors who need them.',
    icon: Gift,
    bg: 'bg-[#FFF3DD]',
    color: 'text-[#8A3F36]',
  },
  recipient: {
    title: 'Receiver Portal',
    subtitle: 'Browse free community donations, affordable goods, and surplus meals with dignity.',
    icon: HandHeart,
    bg: 'bg-[#E6F3EE]',
    color: 'text-[#3D6E7E]',
  },
  volunteer: {
    title: 'Volunteer & Delivery Partner',
    subtitle: 'Claim volunteer or paid delivery runs and help connect donations to local families.',
    icon: HeartHandshake,
    bg: 'bg-[#E6F3EE]',
    color: 'text-[#2E6A56]',
  },
};

export function AuthPage({
  onNavigate,
  onToast,
  initialRole,
  initialMode,
}: {
  onNavigate: (view: AppView) => void;
  onToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
  initialRole?: Exclude<UserRole, 'admin'>;
  initialMode?: 'login' | 'register';
}) {
  const { login, register, claimAdmin, adminClaimRequired } = useAuth();
  const [mode, setMode] = useState<AuthMode>(initialMode || 'login');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Login state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register state
  const [reg, setReg] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    city: '',
    location: '',
    primaryRole: (initialRole || 'general') as Exclude<UserRole, 'admin'>,
    roles: [initialRole || 'general'] as Exclude<UserRole, 'admin'>[],
  });

  useEffect(() => {
    if (initialMode) {
      setMode(initialMode);
    }
    if (initialRole) {
      setReg((prev) => ({
        ...prev,
        primaryRole: initialRole,
        roles: Array.from(new Set([initialRole, ...prev.roles])),
      }));
    }
  }, [initialRole, initialMode]);

  // Reset state
  const [resetEmail, setResetEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');

  // First-run admin claim state
  const [adminForm, setAdminForm] = useState({ fullName: '', email: '', password: '' });

  function toggleExtraRole(roleId: Exclude<UserRole, 'admin'>) {
    setReg((prev) => {
      const exists = prev.roles.includes(roleId);
      const next = exists ? prev.roles.filter((r) => r !== roleId) : [...prev.roles, roleId];
      if (next.length === 0) next.push(prev.primaryRole);
      return { ...prev, roles: next };
    });
  }

  function routeAfterAuth(role: UserRole) {
    if (role === 'admin') return onNavigate('admin');
    if (role === 'volunteer') return onNavigate('deliveries');
    if (role === 'ngo') return onNavigate('organizations');
    if (role === 'food_business') return onNavigate('food-rescue');
    if (role === 'recipient') return onNavigate('marketplace');
    return onNavigate('home');
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const u = await login(loginEmail, loginPassword);
      onToast(`Welcome back, ${u.fullName}.`, 'success');
      routeAfterAuth(u.primaryRole);
    } catch (err: any) {
      setError(err.message || 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const roles = Array.from(new Set([reg.primaryRole, ...reg.roles]));
      const u = await register({ ...reg, roles });
      onToast(`Account created. Welcome, ${u.fullName}!`, 'success');
      routeAfterAuth(u.primaryRole);
    } catch (err: any) {
      setError(err.message || 'Unable to create account.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRequestReset(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setInfo('');
    setSubmitting(true);
    try {
      const res = await apiRequest<{ message: string; previewResetToken?: string }>(
        '/api/auth/request-reset',
        { method: 'POST', body: { email: resetEmail } },
      );
      setInfo(res.message);
      if (res.previewResetToken) {
        setResetToken(res.previewResetToken);
      }
    } catch (err: any) {
      setError(err.message || 'Unable to request reset.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCompleteReset(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await apiRequest('/api/auth/reset-password', {
        method: 'POST',
        body: { token: resetToken, newPassword },
      });
      onToast('Password updated. Please sign in.', 'success');
      setMode('login');
      setResetToken('');
      setNewPassword('');
    } catch (err: any) {
      setError(err.message || 'Unable to reset password.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleClaimAdmin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const u = await claimAdmin(adminForm);
      onToast(`Administrator account claimed for ${u.email}.`, 'success');
      onNavigate('admin');
    } catch (err: any) {
      setError(err.message || 'Unable to claim administrator account.');
    } finally {
      setSubmitting(false);
    }
  }

  const roleMeta = initialRole ? ROLE_META[initialRole] : undefined;
  const RoleIcon = roleMeta?.icon;

  return (
    <div className="max-w-[560px] mx-auto px-5 py-12 space-y-6">
      <div className="text-center space-y-2">
        <p className="text-xs font-semibold text-[#2E6A56]">ReUseHub Account</p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#1F2D33]">
          {mode === 'login'
            ? roleMeta
              ? roleMeta.title
              : 'Sign in to your account'
            : mode === 'register'
              ? roleMeta
                ? `Join as a ${initialRole === 'recipient' ? 'Receiver' : initialRole === 'donor' ? 'Donor' : 'Volunteer'}`
                : 'Join the community'
              : mode === 'reset'
                ? 'Reset your password'
                : 'Initial administrator setup'}
        </h1>
        {roleMeta && (
          <div className={`mx-auto max-w-md mt-3 px-4 py-3 rounded-xl flex items-center gap-3 text-left border border-[#CFDDE0] ${roleMeta.bg}`}>
            {RoleIcon && <RoleIcon className={`w-5 h-5 shrink-0 ${roleMeta.color}`} />}
            <p className={`text-xs leading-relaxed ${roleMeta.color}`}>{roleMeta.subtitle}</p>
          </div>
        )}
      </div>

      <div className="flex justify-center">
        <SegmentedTabs
          value={mode}
          onChange={(next) => {
            setMode(next);
            setError('');
            setInfo('');
          }}
          tabs={[
            { id: 'login', label: 'Sign In' },
            { id: 'register', label: 'Register' },
            { id: 'reset', label: 'Reset Password' },
            ...(adminClaimRequired ? [{ id: 'claim-admin' as const, label: 'Admin Setup' }] : []),
          ]}
        />
      </div>

      <Card className="p-6 sm:p-8 space-y-5">
        {error && <Banner tone="error">{error}</Banner>}
        {info && <Banner tone="info">{info}</Banner>}

        {mode === 'login' && (
          <form onSubmit={handleLogin} className="space-y-4">
            <Field label="Email" required>
              <Input
                type="email"
                required
                autoComplete="email"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </Field>
            <Field label="Password" required>
              <Input
                type="password"
                required
                autoComplete="current-password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Enter your password"
              />
            </Field>
            <Button type="submit" variant={initialRole === 'donor' ? 'accent' : 'primary'} size="lg" className="w-full" disabled={submitting}>
              {submitting ? 'Signing in...' : 'Sign In'}
            </Button>
            <p className="text-center text-xs text-[#4D5E65] pt-1">
              New to ReUseHub?{' '}
              <button
                type="button"
                onClick={() => setMode('register')}
                className="font-semibold text-[#3D6E7E] hover:underline cursor-pointer"
              >
                Create an account
              </button>
            </p>
          </form>
        )}

        {mode === 'register' && (
          <form onSubmit={handleRegister} className="space-y-4">
            <Field label="Full Name" required>
              <Input
                required
                value={reg.fullName}
                onChange={(e) => setReg((p) => ({ ...p, fullName: e.target.value }))}
                placeholder="Your full name"
              />
            </Field>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Email" required>
                <Input
                  type="email"
                  required
                  value={reg.email}
                  onChange={(e) => setReg((p) => ({ ...p, email: e.target.value }))}
                  placeholder="you@example.com"
                />
              </Field>
              <Field label="Phone Number">
                <Input
                  type="tel"
                  value={reg.phone}
                  onChange={(e) => setReg((p) => ({ ...p, phone: e.target.value }))}
                  placeholder="Optional"
                />
              </Field>
            </div>
            <Field label="Password" required hint="Minimum 8 characters. Stored securely hashed on the server.">
              <Input
                type="password"
                required
                minLength={8}
                value={reg.password}
                onChange={(e) => setReg((p) => ({ ...p, password: e.target.value }))}
              />
            </Field>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="City" required>
                <Input
                  required
                  value={reg.city}
                  onChange={(e) => setReg((p) => ({ ...p, city: e.target.value }))}
                />
              </Field>
              <Field label="Neighborhood / Location">
                <Input
                  value={reg.location}
                  onChange={(e) => setReg((p) => ({ ...p, location: e.target.value }))}
                />
              </Field>
            </div>
            <Field label="Primary Account Type" required>
              <Select
                value={reg.primaryRole}
                onChange={(e) => {
                  const val = e.target.value as Exclude<UserRole, 'admin'>;
                  setReg((p) => ({ ...p, primaryRole: val, roles: Array.from(new Set([val, ...p.roles])) }));
                }}
              >
                {SELECTABLE_ROLES.map((r) => (
                  <option key={r.id} value={r.id}>{r.label}</option>
                ))}
              </Select>
            </Field>
            <div className="space-y-2">
              <span className="text-sm font-medium text-[#1F2D33]">Additional Activities (optional)</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {SELECTABLE_ROLES.map((r) => (
                  <label key={r.id} className="flex items-center gap-2 text-xs text-[#1F2D33] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={reg.roles.includes(r.id) || reg.primaryRole === r.id}
                      disabled={reg.primaryRole === r.id}
                      onChange={() => toggleExtraRole(r.id)}
                      className="accent-[#3D6E7E]"
                    />
                    <span>{r.label}</span>
                  </label>
                ))}
              </div>
            </div>
            <Button type="submit" variant={reg.primaryRole === 'donor' ? 'accent' : 'primary'} size="lg" className="w-full" disabled={submitting}>
              {submitting ? 'Creating account...' : 'Create Account'}
            </Button>
          </form>
        )}

        {mode === 'reset' && (
          <div className="space-y-6">
            <form onSubmit={handleRequestReset} className="space-y-3">
              <Field label="Step 1: Enter your account email" required>
                <Input
                  type="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                />
              </Field>
              <Button type="submit" variant="secondary" disabled={submitting}>
                Generate Reset Token
              </Button>
            </form>

            <form onSubmit={handleCompleteReset} className="space-y-3 pt-4 border-t border-[#CFDDE0]">
              <Field label="Step 2: One-time reset token" required>
                <Input
                  required
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                  placeholder="Paste reset token"
                />
              </Field>
              <Field label="New Password (min 8 chars)" required>
                <Input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </Field>
              <Button type="submit" disabled={submitting}>
                Update Password
              </Button>
            </form>
          </div>
        )}

        {mode === 'claim-admin' && adminClaimRequired && (
          <form onSubmit={handleClaimAdmin} className="space-y-4">
            <div className="flex items-start gap-2.5 text-xs text-[#3D6E7E] bg-[#E6F3EE] p-3.5 rounded-xl border border-[#B7D6C9]">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                First-run setup: no administrator is configured yet. Create the initial
                administrator account once. This setup form permanently locks as soon as it is
                claimed or when <code>ADMIN_PASSCODE</code> is configured on the server.
              </span>
            </div>
            <Field label="Administrator Name" required>
              <Input
                required
                value={adminForm.fullName}
                onChange={(e) => setAdminForm((p) => ({ ...p, fullName: e.target.value }))}
              />
            </Field>
            <Field label="Administrator Email" required>
              <Input
                type="email"
                required
                value={adminForm.email}
                onChange={(e) => setAdminForm((p) => ({ ...p, email: e.target.value }))}
              />
            </Field>
            <Field label="Strong Password (min 8 chars)" required>
              <Input
                type="password"
                required
                minLength={8}
                value={adminForm.password}
                onChange={(e) => setAdminForm((p) => ({ ...p, password: e.target.value }))}
              />
            </Field>
            <Button type="submit" size="lg" className="w-full" disabled={submitting}>
              {submitting ? 'Setting up...' : 'Claim Administrator Account'}
            </Button>
          </form>
        )}
      </Card>
    </div>
  );
}
