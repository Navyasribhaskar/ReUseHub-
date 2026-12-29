import React, { useCallback, useEffect, useState } from 'react';
import { Building2, Plus } from 'lucide-react';
import {
  ORG_CATEGORIES,
  STATIC_MEDIA,
  type AppView,
  type DistributionRecord,
  type FoodDonation,
  type Listing,
  type Organization,
} from '../../shared/types.ts';
import { apiRequest, formatDateTime, formatShortDate } from '../lib/api.ts';
import { useRealtimeEvents } from '../lib/realtime.ts';
import { useAuth } from '../context/AuthContext.tsx';
import {
  Banner,
  Button,
  Card,
  EmptyState,
  Field,
  ImageWithFallback,
  Input,
  Modal,
  SegmentedTabs,
  Select,
  StatusText,
  Textarea,
} from '../components/ui/Primitives.tsx';

export function OrganizationPortalPage({
  onNavigate,
  onToast,
}: {
  onNavigate: (view: AppView) => void;
  onToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const { user, refreshUnreadCount } = useAuth();
  const [tab, setTab] = useState<'overview' | 'food' | 'items' | 'records' | 'directory'>(
    user ? 'overview' : 'directory',
  );
  const [myOrgs, setMyOrgs] = useState<Organization[]>([]);
  const [records, setRecords] = useState<DistributionRecord[]>([]);
  const [directory, setDirectory] = useState<Partial<Organization>[]>([]);
  const [availableFood, setAvailableFood] = useState<FoodDonation[]>([]);
  const [availableItems, setAvailableItems] = useState<Listing[]>([]);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const [form, setForm] = useState({
    name: '',
    category: ORG_CATEGORIES[0] as string,
    registrationInfo: '',
    contactPerson: '',
    phone: '',
    email: '',
    address: '',
    city: '',
    serviceArea: '',
    description: '',
    verificationDocLink: '',
  });

  const approvedOrg = myOrgs.find((o) => o.status === 'approved');

  const loadData = useCallback(async () => {
    try {
      const [dirRes, foodRes, itemRes] = await Promise.all([
        apiRequest<{ organizations: Partial<Organization>[] }>('/api/organizations'),
        apiRequest<{ donations: FoodDonation[] }>('/api/food-donations', { query: { status: 'available' } }),
        apiRequest<{ listings: Listing[] }>('/api/listings', { query: { type: 'free', status: 'available' } }),
      ]);
      setDirectory(dirRes.organizations);
      setAvailableFood(foodRes.donations);
      setAvailableItems(itemRes.listings);
      if (user) {
        const mineRes = await apiRequest<{ organizations: Organization[]; distributionRecords: DistributionRecord[] }>(
          '/api/organizations/mine',
        );
        setMyOrgs(mineRes.organizations);
        setRecords(mineRes.distributionRecords);
      } else {
        setMyOrgs([]);
        setRecords([]);
      }
    } catch {
      // Quietly ignore
    }
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useRealtimeEvents(['organizations', 'food_donations', 'listings'], () => {
    loadData();
  });

  async function handleRegisterOrg(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      onNavigate('auth');
      return;
    }
    setFormError('');
    setSubmitting(true);
    try {
      await apiRequest('/api/organizations', {
        method: 'POST',
        body: {
          ...form,
          verificationDocs: form.verificationDocLink ? [form.verificationDocLink] : [],
        },
      });
      onToast('Organization registration submitted for admin verification.', 'success');
      setRegisterOpen(false);
      await Promise.all([loadData(), refreshUnreadCount()]);
    } catch (err: any) {
      setFormError(err.message || 'Unable to register organization.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAcceptFood(donationId: string) {
    if (!approvedOrg) {
      onToast('Only administrator-approved organizations can accept donations here.', 'info');
      return;
    }
    try {
      await apiRequest(`/api/food-donations/${donationId}/reserve`, {
        method: 'POST',
        body: { organizationId: approvedOrg.id, notes: `Reserved by ${approvedOrg.name}` },
      });
      onToast('Food donation accepted for your organization.', 'success');
      await Promise.all([loadData(), refreshUnreadCount()]);
    } catch (err: any) {
      onToast(err.message || 'Unable to accept donation.', 'error');
    }
  }

  return (
    <div className="max-w-[1200px] mx-auto px-5 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#CFDDE0] pb-6">
        <div>
          <p className="text-xs font-medium text-[#2E6A56] mb-1.5">NGO & Recipient Portal</p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#1F2D33]">
            Verified community organizations
          </h1>
          <p className="mt-2 text-sm text-[#4D5E65]">
            Register NGOs, shelters, and community kitchens to receive and distribute donations.
          </p>
        </div>
        <Button
          onClick={() => {
            if (!user) {
              onToast('Please sign in to register an organization.', 'info');
              onNavigate('auth');
            } else {
              setForm((p) => ({
                ...p,
                contactPerson: user.fullName,
                email: user.email,
                phone: user.phone,
                city: user.city,
              }));
              setRegisterOpen(true);
            }
          }}
        >
          <Plus className="w-4 h-4" />
          Register Organization
        </Button>
      </div>

      <div className="rounded-2xl overflow-hidden border border-[#CFDDE0] grid grid-cols-1 lg:grid-cols-12 bg-white">
        <div className="lg:col-span-5 h-52 lg:h-auto min-h-[210px]">
          <ImageWithFallback
            src={STATIC_MEDIA.distribution}
            alt="Community kitchen volunteers organizing boxes for neighborhood distribution"
            fallbackTitle="NGO & Shelter Network"
            className="w-full h-full object-cover"
          />
        </div>
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-center space-y-2">
          <p className="text-xs font-medium text-[#2E6A56]">Community Distribution Network</p>
          <h2 className="font-display text-2xl font-semibold text-[#1F2D33]">
            {directory.length} verified partner {directory.length === 1 ? 'organization' : 'organizations'} active
          </h2>
          <p className="text-sm text-[#4D5E65] leading-relaxed">
            Verified shelters, NGOs, and community kitchens reserve commercial food rescue batches
            directly from restaurants and bakeries and log transparent distribution records.
          </p>
        </div>
      </div>

      <SegmentedTabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'overview', label: 'Overview' },
          { id: 'food', label: 'Available Food', count: availableFood.length },
          { id: 'items', label: 'Free Items', count: availableItems.length },
          { id: 'records', label: 'Distribution Records', count: records.length },
          { id: 'directory', label: 'Verified Directory', count: directory.length },
        ]}
      />

      {tab === 'overview' && (
        <div className="space-y-6">
          {!user ? (
            <EmptyState
              icon={Building2}
              title="Sign in to manage your organization"
              description="Register your NGO, shelter, or community kitchen to track verification status and accept bulk food donations."
              action={<Button onClick={() => onNavigate('auth')}>Sign In / Register</Button>}
            />
          ) : myOrgs.length === 0 ? (
            <EmptyState
              icon={Building2}
              title="No organization registered under your account"
              description="Submit your organization details for administrator verification. Once approved, you can accept earmarked donations."
              action={<Button onClick={() => setRegisterOpen(true)}>Register Organization</Button>}
            />
          ) : (
            <div className="space-y-5">
              {myOrgs.map((org) => (
                <Card key={org.id} className="p-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#CFDDE0] pb-4">
                    <div>
                      <p className="text-xs text-[#2E6A56] font-medium">
                        {org.category} · {org.city}
                      </p>
                      <h2 className="font-display text-2xl font-semibold text-[#1F2D33] mt-1">
                        {org.name}
                      </h2>
                      <p className="text-sm text-[#4D5E65] mt-1">{org.description}</p>
                    </div>
                    <StatusText status={org.status} />
                  </div>

                  {org.status === 'pending' && (
                    <Banner tone="warning">
                      Your registration is pending administrator verification. Only approved
                      organizations can accept donations through the NGO portal.
                    </Banner>
                  )}
                  {org.status === 'rejected' && (
                    <Banner tone="error">
                      Verification declined.{org.verificationNotes ? ` Note: ${org.verificationNotes}` : ''}
                    </Banner>
                  )}
                  {org.status === 'approved' && (
                    <Banner tone="success">
                      Verified partner organization. You can reserve food donations directly under the
                      Available Food tab.{org.verificationNotes ? ` Note: ${org.verificationNotes}` : ''}
                    </Banner>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                    <div><span className="text-[#4D5E65] block text-xs">Contact Person</span>{org.contactPerson}</div>
                    <div><span className="text-[#4D5E65] block text-xs">Phone / Email</span>{org.phone} · {org.email}</div>
                    <div><span className="text-[#4D5E65] block text-xs">Service Area</span>{org.serviceArea}</div>
                    <div className="sm:col-span-2"><span className="text-[#4D5E65] block text-xs">Address</span>{org.address}, {org.city}</div>
                    <div><span className="text-[#4D5E65] block text-xs">Registration Info</span>{org.registrationInfo || 'Not provided'}</div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'food' && (
        <div className="space-y-4">
          {!approvedOrg && (
            <Banner tone="info">
              Only approved organizations can reserve donations from this portal. Register and wait
              for admin verification to unlock one-click acceptance.
            </Banner>
          )}
          {availableFood.length === 0 ? (
            <EmptyState
              title="No available food donations right now"
              description="Check back soon or ask local restaurants and households to share surplus food."
              action={<Button onClick={() => onNavigate('food-rescue')}>Open Food Rescue</Button>}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {availableFood.map((f) => (
                <Card key={f.id} className="p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-[#4D5E65]">
                      <span>{f.category} · {f.city}</span>
                      <span className="font-mono tabular-nums text-[#3D6E7E] font-semibold">~{f.estimatedServings} servings</span>
                    </div>
                    <h3 className="text-base font-semibold text-[#1F2D33]">{f.foodName}</h3>
                    <p className="text-xs text-[#4D5E65]">Collect by {formatDateTime(f.collectionDeadline)} · Allergens: {f.allergens}</p>
                  </div>
                  <div className="flex justify-end">
                    <Button
                      size="sm"
                      disabled={!approvedOrg}
                      onClick={() => handleAcceptFood(f.id)}
                    >
                      Accept for Organization
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'items' && (
        availableItems.length === 0 ? (
          <EmptyState
            title="No free item donations available right now"
            description="Browse the full Reuse Marketplace for affordable second-hand essentials."
            action={<Button onClick={() => onNavigate('marketplace')}>Open Marketplace</Button>}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {availableItems.map((l) => (
              <Card key={l.id} className="p-5 space-y-2">
                <p className="text-xs text-[#4D5E65]">{l.category} · {l.condition}</p>
                <h3 className="text-base font-semibold text-[#1F2D33]">{l.title}</h3>
                <p className="text-xs text-[#4D5E65]">{l.pickupArea}, {l.city} · Qty {l.quantity}</p>
                <Button size="sm" variant="outline" onClick={() => onNavigate('marketplace')}>
                  View in Marketplace
                </Button>
              </Card>
            ))}
          </div>
        )
      )}

      {tab === 'records' && (
        records.length === 0 ? (
          <EmptyState
            title="No distribution records yet"
            description="Once your organization confirms food distribution, verified meal and waste diversion records appear here."
          />
        ) : (
          <Card className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="border-b border-[#CFDDE0] bg-[#E7F0EF] text-xs text-[#4D5E65]">
                <tr>
                  <th className="py-3 px-4 font-medium">Date</th>
                  <th className="py-3 px-4 font-medium">Organization</th>
                  <th className="py-3 px-4 font-medium">Recipient Group</th>
                  <th className="py-3 px-4 font-medium text-right">Est. Meals</th>
                  <th className="py-3 px-4 font-medium text-right">Est. Waste (kg)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#CFDDE0]">
                {records.map((r) => (
                  <tr key={r.id}>
                    <td className="py-3 px-4 text-[#4D5E65]">{formatShortDate(r.recordedAt)}</td>
                    <td className="py-3 px-4 font-medium text-[#1F2D33]">{r.organizationName || '—'}</td>
                    <td className="py-3 px-4 text-[#4D5E65]">{r.recipientGroup}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{r.mealsDistributed}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{r.estimatedWasteKg}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )
      )}

      {tab === 'directory' && (
        directory.length === 0 ? (
          <EmptyState
            title="No verified organizations listed yet"
            description="Register an NGO, shelter, or community kitchen and submit it for administrator verification."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {directory.map((org) => (
              <Card key={org.id} className="p-5 space-y-2">
                <p className="text-xs text-[#2E6A56] font-medium">{org.category} · {org.city}</p>
                <h3 className="text-base font-semibold text-[#1F2D33]">{org.name}</h3>
                <p className="text-sm text-[#4D5E65]">{org.description}</p>
                <p className="text-xs text-[#4D5E65] pt-2 border-t border-[#CFDDE0]">Service area: {org.serviceArea}</p>
              </Card>
            ))}
          </div>
        )
      )}

      <Modal
        open={registerOpen}
        onClose={() => setRegisterOpen(false)}
        title="Register Organization"
        subtitle="Submit your NGO, shelter, or community kitchen for verification."
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleRegisterOrg} className="space-y-4">
          {formError && <Banner tone="error">{formError}</Banner>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Organization Name" required>
              <Input
                required
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              />
            </Field>
            <Field label="Category" required>
              <Select
                value={form.category}
                onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
              >
                {ORG_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Contact Person" required>
              <Input required value={form.contactPerson} onChange={(e) => setForm((p) => ({ ...p, contactPerson: e.target.value }))} />
            </Field>
            <Field label="Registration / Tax ID (optional)">
              <Input value={form.registrationInfo} onChange={(e) => setForm((p) => ({ ...p, registrationInfo: e.target.value }))} />
            </Field>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Phone Number" required>
              <Input required value={form.phone} onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))} />
            </Field>
            <Field label="Organization Email" required>
              <Input type="email" required value={form.email} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} />
            </Field>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="City" required>
              <Input required value={form.city} onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))} />
            </Field>
            <Field label="Service Area" required>
              <Input required value={form.serviceArea} onChange={(e) => setForm((p) => ({ ...p, serviceArea: e.target.value }))} placeholder="Districts or neighborhoods served" />
            </Field>
          </div>
          <Field label="Street Address" required>
            <Input required value={form.address} onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))} />
          </Field>
          <Field label="Verification Document Reference / URL (optional)">
            <Input value={form.verificationDocLink} onChange={(e) => setForm((p) => ({ ...p, verificationDocLink: e.target.value }))} placeholder="https://... or registration summary" />
          </Field>
          <Field label="Mission & Description" required>
            <Textarea rows={3} required value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} />
          </Field>
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="ghost" onClick={() => setRegisterOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Submitting...' : 'Submit for Verification'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
