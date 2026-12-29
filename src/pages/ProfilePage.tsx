import React, { useEffect, useState } from 'react';
import { SELECTABLE_ROLES, type AppView, type HistoryEntry, type UserRole } from '../../shared/types.ts';
import { apiRequest, formatDateTime } from '../lib/api.ts';
import { useAuth } from '../context/AuthContext.tsx';
import {
  Banner,
  Button,
  Card,
  Field,
  Input,
  Textarea,
} from '../components/ui/Primitives.tsx';

export function ProfilePage({
  onNavigate,
  onToast,
}: {
  onNavigate: (view: AppView) => void;
  onToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const { user, updateLocalUser, logout } = useAuth();
  const [form, setForm] = useState({
    fullName: '',
    phone: '',
    city: '',
    location: '',
    bio: '',
    roles: [] as UserRole[],
  });
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    setForm({
      fullName: user.fullName,
      phone: user.phone,
      city: user.city,
      location: user.location,
      bio: user.bio,
      roles: user.roles,
    });
    apiRequest<{ history: HistoryEntry[] }>('/api/history')
      .then((res) => setHistory(res.history))
      .catch(() => {});
  }, [user]);

  if (!user) {
    return (
      <div className="max-w-[640px] mx-auto px-5 py-16 text-center space-y-4">
        <p className="text-sm text-[#4D5E65]">Please sign in to manage your profile.</p>
        <Button onClick={() => onNavigate('auth')}>Sign In</Button>
      </div>
    );
  }

  function toggleRole(id: Exclude<UserRole, 'admin'>) {
    setForm((prev) => {
      const exists = prev.roles.includes(id);
      const next = exists ? prev.roles.filter((r) => r !== id) : [...prev.roles, id];
      return { ...prev, roles: next.length ? next : ['general'] };
    });
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest<{ user: typeof user }>('/api/auth/profile', {
        method: 'PATCH',
        body: form,
      });
      if (res.user) updateLocalUser(res.user);
      onToast('Profile updated.', 'success');
    } catch (err: any) {
      onToast(err.message || 'Could not update profile.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/api/auth/change-password', {
        method: 'POST',
        body: { currentPassword, newPassword },
      });
      setCurrentPassword('');
      setNewPassword('');
      onToast('Password updated successfully.', 'success');
    } catch (err: any) {
      onToast(err.message || 'Could not change password.', 'error');
    }
  }

  async function handleCloseAccount() {
    try {
      await apiRequest('/api/auth/account', { method: 'DELETE' });
      await logout();
      onToast('Your account has been archived.', 'info');
      onNavigate('home');
    } catch (err: any) {
      onToast(err.message || 'Could not archive account.', 'error');
    }
  }

  return (
    <div className="max-w-[960px] mx-auto px-5 py-10 space-y-8">
      <div className="border-b border-[#CFDDE0] pb-6">
        <p className="text-xs font-medium text-[#2E6A56] mb-1">Account Management</p>
        <h1 className="font-display text-3xl font-semibold text-[#1F2D33]">{user.fullName}</h1>
        <p className="text-sm text-[#4D5E65] mt-1">
          {user.email} · Roles: {user.roles.map((r) => r.replace('_', ' ')).join(', ')}
        </p>
      </div>

      <Card className="p-6">
        <h2 className="font-display text-xl font-semibold text-[#1F2D33] mb-4">Profile Details</h2>
        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Full Name" required>
              <Input required value={form.fullName} onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))} />
            </Field>
            <Field label="Phone Number">
              <Input value={form.phone} onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))} />
            </Field>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="City" required>
              <Input required value={form.city} onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))} />
            </Field>
            <Field label="Neighborhood / Location">
              <Input value={form.location} onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))} />
            </Field>
          </div>
          <Field label="Bio">
            <Textarea rows={2} value={form.bio} onChange={(e) => setForm((p) => ({ ...p, bio: e.target.value }))} />
          </Field>
          <div className="space-y-2">
            <span className="text-sm font-medium text-[#1F2D33]">Community Participation Roles</span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {SELECTABLE_ROLES.map((r) => (
                <label key={r.id} className="flex items-center gap-2 text-sm text-[#1F2D33] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.roles.includes(r.id)}
                    onChange={() => toggleRole(r.id)}
                    className="accent-[#3D6E7E]"
                  />
                  <span>{r.label}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="flex justify-end">
            <Button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save Profile'}</Button>
          </div>
        </form>
      </Card>

      <Card className="p-6">
        <h2 className="font-display text-xl font-semibold text-[#1F2D33] mb-4">Change Password</h2>
        <form onSubmit={handleChangePassword} className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
          <Field label="Current Password" required>
            <Input type="password" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
          </Field>
          <Field label="New Password" required>
            <Input type="password" required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
          </Field>
          <Button type="submit" variant="outline">Update Password</Button>
        </form>
      </Card>

      <Card className="p-6 space-y-4">
        <h2 className="font-display text-xl font-semibold text-[#1F2D33]">Recent Activity History</h2>
        {history.length === 0 ? (
          <p className="text-sm text-[#4D5E65]">No activity logged yet.</p>
        ) : (
          <div className="divide-y divide-[#CFDDE0]">
            {history.slice(0, 15).map((h) => (
              <div key={h.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-sm">
                <div>
                  <span className="font-medium text-[#1F2D33] capitalize">{h.action.replace('_', ' ')}</span>
                  <span className="text-[#4D5E65]"> · {h.details}</span>
                </div>
                <span className="text-xs font-mono text-[#4D5E65] shrink-0">{formatDateTime(h.createdAt)}</span>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="p-6 space-y-3 border-[#F5C6C6]">
        <h2 className="text-base font-semibold text-[#9B2C2C]">Archive Account</h2>
        <Banner tone="warning">
          Archiving closes your session and hides active available listings. Completed impact
          records are retained in anonymized history.
        </Banner>
        <Button variant="danger" size="sm" onClick={handleCloseAccount}>
          Archive My Account
        </Button>
      </Card>
    </div>
  );
}
