import { useCallback, useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import type {
  AppView,
  DeliveryTask,
  FoodDonation,
  HistoryEntry,
  ImpactMetrics,
  Listing,
  Organization,
  PublicUser,
  ReportRecord,
} from '../../shared/types.ts';
import { apiRequest, formatDateTime } from '../lib/api.ts';
import { useRealtimeEvents } from '../lib/realtime.ts';
import { useAuth } from '../context/AuthContext.tsx';
import {
  Banner,
  Button,
  Card,
  EmptyState,
  Input,
  SegmentedTabs,
  StatusText,
} from '../components/ui/Primitives.tsx';

interface AdminOverview {
  metrics: ImpactMetrics;
  counts: {
    totalUsers: number;
    suspendedUsers: number;
    pendingOrganizations: number;
    openReports: number;
    totalListings: number;
    totalFoodDonations: number;
    totalDeliveries: number;
  };
  users: PublicUser[];
  organizations: Organization[];
  reports: ReportRecord[];
  listings: Listing[];
  foodDonations: FoodDonation[];
  deliveries: DeliveryTask[];
  activity: HistoryEntry[];
}

export function AdminDashboardPage({
  onNavigate,
  onToast,
}: {
  onNavigate: (view: AppView) => void;
  onToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const { user, hasRole } = useAuth();
  const [tab, setTab] = useState<'overview' | 'orgs' | 'users' | 'content' | 'reports' | 'activity'>('overview');
  const [data, setData] = useState<AdminOverview | null>(null);
  const [error, setError] = useState('');
  const [noteById, setNoteById] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setError('');
    try {
      const res = await apiRequest<AdminOverview>('/api/admin/overview');
      setData(res);
    } catch (err: any) {
      setError(err.message || 'Access denied.');
    }
  }, []);

  useEffect(() => {
    if (user && hasRole('admin')) {
      load();
    }
  }, [user, hasRole, load]);

  useRealtimeEvents(['admin', 'organizations', 'reports', 'listings', 'food_donations', 'deliveries'], () => {
    if (user && hasRole('admin')) load();
  });

  if (!user || !hasRole('admin')) {
    return (
      <div className="max-w-[700px] mx-auto px-5 py-16">
        <EmptyState
          icon={ShieldCheck}
          title="Administrator access required"
          description="This portal is protected by server-side authorization and restricted strictly to administrator accounts."
          action={<Button onClick={() => onNavigate(user ? 'home' : 'auth')}>{user ? 'Return Home' : 'Sign In'}</Button>}
        />
      </div>
    );
  }

  async function reviewOrg(id: string, status: 'approved' | 'rejected') {
    try {
      await apiRequest(`/api/admin/organizations/${id}/review`, {
        method: 'POST',
        body: { status, verificationNotes: noteById[id] || '' },
      });
      onToast(`Organization marked ${status}.`, 'success');
      await load();
    } catch (err: any) {
      onToast(err.message || 'Review failed.', 'error');
    }
  }

  async function toggleSuspend(u: PublicUser) {
    try {
      await apiRequest(`/api/admin/users/${u.id}/suspend`, {
        method: 'POST',
        body: { suspend: !u.isSuspended, reason: noteById[u.id] || '' },
      });
      onToast(u.isSuspended ? 'Account restored.' : 'Account suspended.', 'info');
      await load();
    } catch (err: any) {
      onToast(err.message || 'Update failed.', 'error');
    }
  }

  async function resolveReport(id: string, status: 'resolved' | 'dismissed') {
    try {
      await apiRequest(`/api/admin/reports/${id}/resolve`, {
        method: 'POST',
        body: { status, adminNotes: noteById[id] || '' },
      });
      onToast(`Report marked ${status}.`, 'success');
      await load();
    } catch (err: any) {
      onToast(err.message || 'Could not resolve report.', 'error');
    }
  }

  async function moderateListing(id: string, action: 'hide' | 'restore' | 'remove') {
    try {
      await apiRequest(`/api/admin/listings/${id}/moderate`, {
        method: 'POST',
        body: { action, note: noteById[id] || '' },
      });
      onToast(`Listing ${action} action completed.`, 'success');
      await load();
    } catch (err: any) {
      onToast(err.message || 'Moderation failed.', 'error');
    }
  }

  async function moderateFood(id: string, action: 'cancel' | 'remove') {
    try {
      await apiRequest(`/api/admin/food-donations/${id}/moderate`, {
        method: 'POST',
        body: { action, note: noteById[id] || '' },
      });
      onToast(`Food donation ${action} action completed.`, 'success');
      await load();
    } catch (err: any) {
      onToast(err.message || 'Moderation failed.', 'error');
    }
  }

  return (
    <div className="max-w-[1200px] mx-auto px-5 py-10 space-y-8">
      <div className="border-b border-[#CFDDE0] pb-6">
        <p className="text-xs font-medium text-[#2E6A56] mb-1.5">Administration Panel</p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#1F2D33]">
          Platform governance & verification
        </h1>
        <p className="mt-2 text-sm text-[#4D5E65]">
          Review organizations, moderate listings, monitor deliveries, and resolve community reports.
        </p>
      </div>

      {error && <Banner tone="error">{error}</Banner>}

      {!data ? (
        <p className="text-sm text-[#4D5E65]">Loading administrator overview...</p>
      ) : (
        <>
          <SegmentedTabs
            value={tab}
            onChange={setTab}
            tabs={[
              { id: 'overview', label: 'Overview' },
              { id: 'orgs', label: 'Organizations', count: data.counts.pendingOrganizations },
              { id: 'users', label: 'Users', count: data.counts.totalUsers },
              { id: 'content', label: 'Listings & Food' },
              { id: 'reports', label: 'Reports', count: data.counts.openReports },
              { id: 'activity', label: 'Activity Log' },
            ]}
          />

          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
                <Card className="p-5">
                  <p className="font-mono tabular-nums text-2xl font-semibold text-[#3D6E7E]">{data.counts.totalUsers}</p>
                  <p className="text-xs text-[#4D5E65] mt-1">Registered users ({data.counts.suspendedUsers} suspended)</p>
                </Card>
                <Card className="p-5">
                  <p className="font-mono tabular-nums text-2xl font-semibold text-[#8A3F36]">{data.counts.pendingOrganizations}</p>
                  <p className="text-xs text-[#4D5E65] mt-1">Pending org reviews</p>
                </Card>
                <Card className="p-5">
                  <p className="font-mono tabular-nums text-2xl font-semibold text-[#9B2C2C]">{data.counts.openReports}</p>
                  <p className="text-xs text-[#4D5E65] mt-1">Open community reports</p>
                </Card>
                <Card className="p-5">
                  <p className="font-mono tabular-nums text-2xl font-semibold text-[#3D6E7E]">{data.metrics.estimatedMealsDistributed}</p>
                  <p className="text-xs text-[#4D5E65] mt-1">Est. meals distributed</p>
                </Card>
              </div>
              <Card className="p-5 space-y-2">
                <h2 className="text-sm font-semibold text-[#1F2D33]">Platform totals</h2>
                <p className="text-sm text-[#4D5E65]">
                  Listings: <span className="font-mono tabular-nums">{data.counts.totalListings}</span> · Food donations:{' '}
                  <span className="font-mono tabular-nums">{data.counts.totalFoodDonations}</span> · Delivery tasks:{' '}
                  <span className="font-mono tabular-nums">{data.counts.totalDeliveries}</span> · Verified orgs:{' '}
                  <span className="font-mono tabular-nums">{data.metrics.verifiedOrganizations}</span>
                </p>
              </Card>
            </div>
          )}

          {tab === 'orgs' && (
            <div className="space-y-4">
              {data.organizations.length === 0 ? (
                <EmptyState title="No organizations registered yet" description="Applications from NGOs, shelters, and community kitchens appear here." />
              ) : (
                data.organizations.map((org) => (
                  <Card key={org.id} className="p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-xs text-[#2E6A56] font-medium">{org.category} · {org.city}</p>
                        <h3 className="text-base font-semibold text-[#1F2D33]">{org.name}</h3>
                        <p className="text-xs text-[#4D5E65]">
                          {org.contactPerson} · {org.email} · {org.phone} · Reg: {org.registrationInfo || 'N/A'}
                        </p>
                        <p className="text-sm text-[#4D5E65] mt-1">{org.description}</p>
                      </div>
                      <StatusText status={org.status} />
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <Input
                        placeholder="Verification notes (shared with organization)"
                        value={noteById[org.id] ?? org.verificationNotes}
                        onChange={(e) => setNoteById((p) => ({ ...p, [org.id]: e.target.value }))}
                      />
                      <Button size="sm" onClick={() => reviewOrg(org.id, 'approved')}>Approve</Button>
                      <Button size="sm" variant="danger" onClick={() => reviewOrg(org.id, 'rejected')}>Reject</Button>
                    </div>
                  </Card>
                ))
              )}
            </div>
          )}

          {tab === 'users' && (
            <Card className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#E7F0EF] border-b border-[#CFDDE0] text-xs text-[#4D5E65]">
                  <tr>
                    <th className="py-3 px-4 font-medium">User</th>
                    <th className="py-3 px-4 font-medium">Roles</th>
                    <th className="py-3 px-4 font-medium">City</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#CFDDE0]">
                  {data.users.map((u) => (
                    <tr key={u.id}>
                      <td className="py-3 px-4">
                        <p className="font-medium text-[#1F2D33]">{u.fullName}</p>
                        <p className="text-xs text-[#4D5E65]">{u.email}</p>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#4D5E65]">{u.roles.join(', ')}</td>
                      <td className="py-3 px-4 text-xs text-[#4D5E65]">{u.city || '—'}</td>
                      <td className="py-3 px-4"><StatusText status={u.isSuspended ? 'suspended' : 'approved'} /></td>
                      <td className="py-3 px-4 text-right">
                        {u.id !== user.id && (
                          <Button size="sm" variant={u.isSuspended ? 'secondary' : 'outline'} onClick={() => toggleSuspend(u)}>
                            {u.isSuspended ? 'Restore' : 'Suspend'}
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}

          {tab === 'content' && (
            <div className="space-y-8">
              <div className="space-y-3">
                <h2 className="font-display text-xl font-semibold text-[#1F2D33]">Marketplace Listings</h2>
                {data.listings.length === 0 ? (
                  <p className="text-sm text-[#4D5E65]">No listings posted.</p>
                ) : (
                  <div className="space-y-2">
                    {data.listings.map((l) => (
                      <Card key={l.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-[#1F2D33]">{l.title}</p>
                          <p className="text-xs text-[#4D5E65]">{l.ownerName} · {l.category} · {l.city}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <StatusText status={l.status} />
                          {l.status === 'available' && (
                            <Button size="sm" variant="outline" onClick={() => moderateListing(l.id, 'hide')}>Hide</Button>
                          )}
                          {l.status === 'unavailable' && (
                            <Button size="sm" variant="secondary" onClick={() => moderateListing(l.id, 'restore')}>Restore</Button>
                          )}
                          <Button size="sm" variant="danger" onClick={() => moderateListing(l.id, 'remove')}>Remove</Button>
                        </div>
                      </Card>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <h2 className="font-display text-xl font-semibold text-[#1F2D33]">Food Donations</h2>
                {data.foodDonations.length === 0 ? (
                  <p className="text-sm text-[#4D5E65]">No food donations posted.</p>
                ) : (
                  <div className="space-y-2">
                    {data.foodDonations.map((f) => (
                      <Card key={f.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-[#1F2D33]">{f.foodName}</p>
                          <p className="text-xs text-[#4D5E65]">{f.donorName} · {f.donorType} · ~{f.estimatedServings} servings · {f.city}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <StatusText status={f.status} />
                          {f.status !== 'cancelled' && f.status !== 'distributed' && (
                            <Button size="sm" variant="outline" onClick={() => moderateFood(f.id, 'cancel')}>Cancel</Button>
                          )}
                          <Button size="sm" variant="danger" onClick={() => moderateFood(f.id, 'remove')}>Remove</Button>
                        </div>
                      </Card>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'reports' && (
            <div className="space-y-4">
              {data.reports.length === 0 ? (
                <EmptyState title="No community reports" description="Flagged listings or donations will appear here for moderation." />
              ) : (
                data.reports.map((r) => (
                  <Card key={r.id} className="p-5 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs text-[#4D5E65]">Target: {r.targetType} ({r.targetId}) · By {r.reporterName}</p>
                        <h3 className="text-sm font-semibold text-[#1F2D33] mt-0.5">{r.reason}</h3>
                        {r.details && <p className="text-sm text-[#4D5E65] mt-1">{r.details}</p>}
                      </div>
                      <StatusText status={r.status} />
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <Input
                        placeholder="Moderator resolution notes"
                        value={noteById[r.id] ?? r.adminNotes}
                        onChange={(e) => setNoteById((p) => ({ ...p, [r.id]: e.target.value }))}
                      />
                      <Button size="sm" onClick={() => resolveReport(r.id, 'resolved')}>Resolve</Button>
                      <Button size="sm" variant="ghost" onClick={() => resolveReport(r.id, 'dismissed')}>Dismiss</Button>
                    </div>
                  </Card>
                ))
              )}
            </div>
          )}

          {tab === 'activity' && (
            <Card className="divide-y divide-[#CFDDE0]">
              {data.activity.length === 0 ? (
                <p className="p-6 text-sm text-[#4D5E65]">No platform activity recorded yet.</p>
              ) : (
                data.activity.map((h) => (
                  <div key={h.id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-sm">
                    <div>
                      <span className="font-medium text-[#1F2D33]">{h.actorName}</span>
                      <span className="text-[#4D5E65]"> · {h.action.replace('_', ' ')} ({h.entityType}) · {h.details}</span>
                    </div>
                    <span className="text-xs font-mono text-[#4D5E65] shrink-0">{formatDateTime(h.createdAt)}</span>
                  </div>
                ))
              )}
            </Card>
          )}
        </>
      )}
    </div>
  );
}
