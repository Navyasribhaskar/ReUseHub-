import React, { useCallback, useEffect, useState } from 'react';
import { Clock, Flag, MapPin, Plus, Search, ShieldAlert, Upload, Utensils } from 'lucide-react';
import {
  DIETARY_TYPES,
  DONOR_TYPES,
  FOOD_CATEGORIES,
  RECIPIENT_PREFERENCES,
  type AppView,
  type DietaryType,
  type DistributionMethod,
  type DonorType,
  type FoodDonation,
  type Organization,
} from '../../shared/types.ts';
import {
  apiRequest,
  formatDateTime,
  isDeadlinePassed,
  readAndCompressImage,
} from '../lib/api.ts';
import { useRealtimeEvents } from '../lib/realtime.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { FoodRescueJourney } from '../components/ui/MotionPrimitives.tsx';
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
  SkeletonGrid,
  StatusText,
  Textarea,
} from '../components/ui/Primitives.tsx';

function defaultDeadline(): string {
  const d = new Date(Date.now() + 6 * 3600_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function todayDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function FoodRescuePage({
  onNavigate,
  onToast,
  initialIntent,
  onClearIntent,
}: {
  onNavigate: (view: AppView) => void;
  onToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
  initialIntent?: string;
  onClearIntent?: () => void;
}) {
  const { user, refreshUnreadCount } = useAuth();
  const [tab, setTab] = useState<'available' | 'mine' | 'all'>('available');
  const [donations, setDonations] = useState<FoodDonation[]>([]);
  const [myApprovedOrgs, setMyApprovedOrgs] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters
  const [q, setQ] = useState('');
  const [city, setCity] = useState('');
  const [dietary, setDietary] = useState('all');
  const [category, setCategory] = useState('all');
  const [method, setMethod] = useState<'all' | DistributionMethod>('all');

  // Create form modal
  const [createOpen, setCreateOpen] = useState(false);
  const [selected, setSelected] = useState<FoodDonation | null>(null);
  const [reserveOrgId, setReserveOrgId] = useState('');
  const [reserveNotes, setReserveNotes] = useState('');
  const [reportTarget, setReportTarget] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const [form, setForm] = useState({
    donorType: 'household' as DonorType,
    foodName: '',
    description: '',
    quantityText: '',
    estimatedServings: 4,
    category: FOOD_CATEGORIES[0] as string,
    dietaryType: 'vegetarian' as DietaryType,
    prepDate: todayDate(),
    prepTime: '12:00',
    collectionDeadline: defaultDeadline(),
    storageInfo: 'Kept refrigerated in sealed containers',
    packagingDetails: 'Sealed food-grade boxes',
    allergens: '',
    city: '',
    pickupLocation: '',
    recipientPreference: RECIPIENT_PREFERENCES[4] as string,
    distributionMethod: 'organization' as DistributionMethod,
    safetyConfirmed: false,
    images: [] as string[],
  });

  const loadDonations = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<{ donations: FoodDonation[] }>('/api/food-donations', {
        query: {
          q,
          city,
          dietary,
          category,
          method: method === 'all' ? '' : method,
          status: tab === 'available' ? 'available' : tab === 'all' ? 'all' : undefined,
          mine: tab === 'mine' ? 'true' : undefined,
        },
      });
      setDonations(Array.isArray(res?.donations) ? res.donations : []);
    } catch (err: any) {
      setDonations([]);
      setError(err?.message || 'Unable to load food donations. Please try again later.');
    } finally {
      setLoading(false);
    }
  }, [q, city, dietary, category, method, tab]);

  useEffect(() => {
    loadDonations();
  }, [loadDonations]);

  useRealtimeEvents(['food_donations'], () => {
    loadDonations();
  });

  useEffect(() => {
    if (!user) {
      setMyApprovedOrgs([]);
      return;
    }
    apiRequest<{ organizations: Organization[] }>('/api/organizations/mine')
      .then((res) => {
        const list = Array.isArray(res?.organizations) ? res.organizations : [];
        const approved = list.filter((o) => o.status === 'approved');
        setMyApprovedOrgs(approved);
        if (approved[0]) setReserveOrgId(approved[0].id);
      })
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    if (initialIntent === 'create') {
      onClearIntent?.();
      if (user) {
        openCreate();
      } else {
        onToast('Please sign in to donate surplus food.', 'info');
        onNavigate('auth');
      }
    }
  }, [initialIntent, user]);

  function openCreate() {
    setFormError('');
    setForm((prev) => ({
      ...prev,
      city: user?.city || prev.city,
      pickupLocation: user?.location || prev.pickupLocation,
      collectionDeadline: defaultDeadline(),
      prepDate: todayDate(),
      safetyConfirmed: false,
      images: [],
    }));
    setCreateOpen(true);
  }

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await readAndCompressImage(file);
      setForm((p) => ({ ...p, images: [...p.images.slice(0, 3), compressed] }));
    } catch (err: any) {
      setFormError(err.message || 'Image upload failed.');
    }
    e.target.value = '';
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    if (!form.safetyConfirmed) {
      setFormError('Please confirm the food safety declaration before posting.');
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest('/api/food-donations', {
        method: 'POST',
        body: {
          ...form,
          estimatedServings: Number(form.estimatedServings),
          collectionDeadline: new Date(form.collectionDeadline).toISOString(),
        },
      });
      onToast('Food donation published for rescue.', 'success');
      setCreateOpen(false);
      setTab('available');
      await loadDonations();
    } catch (err: any) {
      setFormError(err.message || 'Unable to publish donation.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReserve(donation: FoodDonation) {
    if (!user) {
      onToast('Please sign in to reserve food donations.', 'info');
      onNavigate('auth');
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest(`/api/food-donations/${donation.id}/reserve`, {
        method: 'POST',
        body: {
          organizationId: donation.distributionMethod === 'organization' ? reserveOrgId || undefined : undefined,
          notes: reserveNotes,
        },
      });
      onToast('Donation reserved successfully.', 'success');
      setSelected(null);
      setReserveNotes('');
      await Promise.all([loadDonations(), refreshUnreadCount()]);
    } catch (err: any) {
      onToast(err.message || 'Unable to reserve donation.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatus(id: string, status: 'picked_up' | 'distributed' | 'cancelled' | 'available') {
    try {
      await apiRequest(`/api/food-donations/${id}/status`, {
        method: 'POST',
        body: { status },
      });
      onToast(`Food donation updated to ${status.replace('_', ' ')}.`, 'success');
      setSelected(null);
      await Promise.all([loadDonations(), refreshUnreadCount()]);
    } catch (err: any) {
      onToast(err.message || 'Could not update status.', 'error');
    }
  }

  async function handleReport(e: React.FormEvent) {
    e.preventDefault();
    if (!reportTarget) return;
    try {
      await apiRequest('/api/reports', {
        method: 'POST',
        body: {
          targetType: 'food_donation',
          targetId: reportTarget,
          reason: reportReason,
          details: '',
        },
      });
      onToast('Food donation reported for review.', 'success');
      setReportTarget(null);
      setReportReason('');
    } catch (err: any) {
      onToast(err.message || 'Could not submit report.', 'error');
    }
  }

  return (
    <div className="max-w-[1200px] mx-auto px-5 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#CFDDE0] pb-6">
        <div>
          <p className="text-xs font-medium text-[#8A3F36] mb-1.5">Food Rescue Module</p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#3D6E7E] [text-wrap:balance]">
            A meal for you. Hope for someone else.
          </h1>
          <p className="mt-2 text-sm text-[#4D5E65]">
            Fresh, untouched surplus food from households, restaurants, hotels, cafes, and bakeries.
          </p>
        </div>
        <Button variant="accent" onClick={() => (user ? openCreate() : onNavigate('auth'))}>
          <Plus className="w-4 h-4" />
          Donate Food
        </Button>
      </div>

      <div className="space-y-3">
        <p className="text-xs font-semibold text-[#2E6A56]">How surplus food reaches tables</p>
        <FoodRescueJourney />
      </div>

      {/* Honest food safety notice */}
      <Banner tone="warning">
        <span className="font-semibold">Food Safety Notice:</span> Only fresh, untouched surplus
        food may be shared. Never donate expired food, spoiled food, plate leftovers, or items with
        uncertain handling. ReUseHub does not independently certify food safety.
      </Banner>

      <SegmentedTabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'available', label: 'Available Now' },
          ...(user ? [{ id: 'mine' as const, label: 'My Donations & Reservations' }] : []),
          { id: 'all', label: 'All History' },
        ]}
      />

      {error && <Banner tone="error">{error}</Banner>}

      {/* Filters */}
      <Card className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="lg:col-span-2 relative">
          <Search className="w-4 h-4 text-[#4D5E65] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search meal name, allergens, or kitchen..."
            className="pl-9"
          />
        </div>
        <Input
          value={city}
          onChange={(e) => setCity(e.target.value)}
          placeholder="City or pickup area"
        />
        <Select value={dietary} onChange={(e) => setDietary(e.target.value)}>
          <option value="all">All dietary types</option>
          {DIETARY_TYPES.map((d) => (
            <option key={d.id} value={d.id}>{d.label}</option>
          ))}
        </Select>
        <Select value={method} onChange={(e) => setMethod(e.target.value as any)}>
          <option value="all">All distribution modes</option>
          <option value="organization">Organization-based (NGO)</option>
          <option value="direct">Direct community handover</option>
        </Select>
      </Card>

      {loading ? (
        <SkeletonGrid />
      ) : donations.length === 0 ? (
        <EmptyState
          icon={Utensils}
          title="No food donations found"
          description="Share untouched surplus meals or packaged food from your kitchen or restaurant so it reaches someone who needs it."
          action={
            <Button onClick={() => (user ? openCreate() : onNavigate('auth'))}>
              List Surplus Food
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {donations.map((d) => {
            const expired = d.status === 'expired' || isDeadlinePassed(d.collectionDeadline);
            const dietLabel = DIETARY_TYPES.find((x) => x.id === d.dietaryType)?.label ?? d.dietaryType;
            return (
              <Card key={d.id} className="overflow-hidden flex flex-col">
                <div
                  className="h-44 border-b border-[#CFDDE0] bg-[#E6F3EE] cursor-pointer overflow-hidden"
                  onClick={() => setSelected(d)}
                >
                  <ImageWithFallback
                    src={d.images[0]}
                    alt={d.foodName}
                    fallbackTitle={d.foodName}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-5 flex flex-col flex-1">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#4D5E65]">
                    <span className="truncate">{dietLabel} · {d.category}</span>
                    <StatusText status={expired && d.status === 'available' ? 'expired' : d.status} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelected(d)}
                    className="mt-2 text-left text-base font-semibold text-[#1F2D33] hover:text-[#3D6E7E] line-clamp-1 cursor-pointer"
                  >
                    {d.foodName}
                  </button>
                  <p className="mt-1 text-xs text-[#4D5E65]">
                    <span className="font-mono tabular-nums font-semibold text-[#3D6E7E]">
                      ~{d.estimatedServings} servings
                    </span>{' '}
                    · {d.quantityText} · {d.donorType}
                  </p>
                  <p className="mt-2 text-sm text-[#4D5E65] line-clamp-2 flex-1">{d.description}</p>
                  <div className="mt-4 pt-3 border-t border-[#CFDDE0] space-y-1.5 text-xs text-[#4D5E65]">
                    <p className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">Collect by {formatDateTime(d.collectionDeadline)}</span>
                    </p>
                    <p className="flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{d.city} · {d.distributionMethod === 'organization' ? 'NGO / Shelter' : 'Direct handover'}</span>
                    </p>
                    <div className="pt-2 flex items-center justify-between">
                      <span className="text-[11px] text-[#8A3F36] truncate max-w-[170px]">
                        Allergens: {d.allergens}
                      </span>
                      <Button size="sm" variant="outline" onClick={() => setSelected(d)}>
                        Details
                      </Button>
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create Food Donation Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Donate Surplus Food"
        subtitle="Provide accurate preparation time, storage details, and allergen information."
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          {formError && <Banner tone="error">{formError}</Banner>}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Donor Type" required>
              <Select
                value={form.donorType}
                onChange={(e) => setForm((p) => ({ ...p, donorType: e.target.value as DonorType }))}
              >
                {DONOR_TYPES.map((dt) => (
                  <option key={dt.id} value={dt.id}>{dt.label}</option>
                ))}
              </Select>
            </Field>
            <Field label="Food Category" required>
              <Select
                value={form.category}
                onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
              >
                {FOOD_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </Select>
            </Field>
          </div>

          <Field label="Food Name" required>
            <Input
              required
              minLength={3}
              value={form.foodName}
              onChange={(e) => setForm((p) => ({ ...p, foodName: e.target.value }))}
              placeholder="e.g., Sealed Vegetable Rice Trays or Fresh Sourdough Loaves"
            />
          </Field>

          <Field label="Description" required>
            <Textarea
              rows={2}
              required
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Ingredients summary, freshness context, and handling notes."
            />
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Field label="Quantity" required>
              <Input
                required
                value={form.quantityText}
                onChange={(e) => setForm((p) => ({ ...p, quantityText: e.target.value }))}
                placeholder="e.g., 4 trays / 8 kg"
              />
            </Field>
            <Field label="Estimated Servings" required>
              <Input
                type="number"
                min={1}
                max={10000}
                required
                value={form.estimatedServings}
                onChange={(e) => setForm((p) => ({ ...p, estimatedServings: Number(e.target.value) || 1 }))}
              />
            </Field>
            <Field label="Dietary Type" required>
              <Select
                value={form.dietaryType}
                onChange={(e) => setForm((p) => ({ ...p, dietaryType: e.target.value as DietaryType }))}
              >
                {DIETARY_TYPES.map((d) => (
                  <option key={d.id} value={d.id}>{d.label}</option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Field label="Preparation Date" required>
              <Input
                type="date"
                required
                value={form.prepDate}
                onChange={(e) => setForm((p) => ({ ...p, prepDate: e.target.value }))}
              />
            </Field>
            <Field label="Preparation Time" required>
              <Input
                type="time"
                required
                value={form.prepTime}
                onChange={(e) => setForm((p) => ({ ...p, prepTime: e.target.value }))}
              />
            </Field>
            <Field label="Collection Deadline" required>
              <Input
                type="datetime-local"
                required
                value={form.collectionDeadline}
                onChange={(e) => setForm((p) => ({ ...p, collectionDeadline: e.target.value }))}
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Storage Information" required>
              <Input
                required
                value={form.storageInfo}
                onChange={(e) => setForm((p) => ({ ...p, storageInfo: e.target.value }))}
                placeholder="e.g., Refrigerated at 4°C"
              />
            </Field>
            <Field label="Packaging Details" required>
              <Input
                required
                value={form.packagingDetails}
                onChange={(e) => setForm((p) => ({ ...p, packagingDetails: e.target.value }))}
                placeholder="e.g., Sealed food-grade containers"
              />
            </Field>
          </div>

          <Field label="Allergen Information" hint="List nuts, dairy, gluten, soy, shellfish, eggs, etc. Write 'None declared' if absent.">
            <Input
              value={form.allergens}
              onChange={(e) => setForm((p) => ({ ...p, allergens: e.target.value }))}
              placeholder="e.g., Contains gluten and sesame"
            />
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="City" required>
              <Input
                required
                value={form.city}
                onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))}
              />
            </Field>
            <Field label="Pickup Location" required hint="Full address is kept private until reservation.">
              <Input
                required
                value={form.pickupLocation}
                onChange={(e) => setForm((p) => ({ ...p, pickupLocation: e.target.value }))}
                placeholder="Street or landmark"
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Distribution Method" required>
              <Select
                value={form.distributionMethod}
                onChange={(e) =>
                  setForm((p) => ({ ...p, distributionMethod: e.target.value as DistributionMethod }))
                }
              >
                <option value="organization">Organization-Based (Verified NGOs / Shelters)</option>
                <option value="direct">Direct Community Handover</option>
              </Select>
            </Field>
            <Field label="Recipient Preference">
              <Select
                value={form.recipientPreference}
                onChange={(e) => setForm((p) => ({ ...p, recipientPreference: e.target.value }))}
              >
                {RECIPIENT_PREFERENCES.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </Select>
            </Field>
          </div>

          <Field label="Photo (optional)">
            <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium border border-dashed border-[#B2C7CB] rounded-lg cursor-pointer hover:border-[#3D6E7E]">
              <Upload className="w-4 h-4" />
              <span>{form.images.length ? `${form.images.length} photo(s) attached` : 'Upload photo'}</span>
              <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={handleImageUpload} />
            </label>
          </Field>

          <label className="flex items-start gap-3 p-4 rounded-xl bg-[#FFF3DD] border border-[#FAD293] cursor-pointer">
            <input
              type="checkbox"
              checked={form.safetyConfirmed}
              onChange={(e) => setForm((p) => ({ ...p, safetyConfirmed: e.target.checked }))}
              className="mt-0.5 accent-[#3D6E7E] w-4 h-4 shrink-0"
            />
            <span className="text-xs text-[#6E4200] leading-relaxed">
              <strong className="text-[#1F2D33]">Food safety declaration (required):</strong> I confirm
              this food is fresh, untouched surplus prepared under sanitary conditions. It is not
              expired, spoiled, or leftover plate food. I understand ReUseHub does not independently
              certify food safety.
            </span>
          </label>

          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Publishing...' : 'Publish Food Donation'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Food Donation Detail & Action Modal */}
      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.foodName || ''}
        subtitle={selected ? `${selected.category} · ${selected.donorType} · ${selected.city}` : undefined}
        maxWidth="max-w-2xl"
      >
        {selected && (() => {
          const isDonor = user?.id === selected.donorUserId;
          const isReserver =
            user?.id === selected.reservedByUserId ||
            myApprovedOrgs.some((o) => o.id === selected.reservedByOrgId);
          const expired = selected.status === 'expired' || isDeadlinePassed(selected.collectionDeadline);

          return (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#CFDDE0]">
                <StatusText status={expired && selected.status === 'available' ? 'expired' : selected.status} />
                <span className="font-mono tabular-nums text-sm font-semibold text-[#3D6E7E]">
                  ~{selected.estimatedServings} servings ({selected.quantityText})
                </span>
              </div>

              <p className="text-sm text-[#1F2D33] leading-relaxed">{selected.description}</p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm bg-[#E7F0EF] p-4 rounded-xl">
                <div><span className="text-[#4D5E65]">Dietary:</span> <strong className="capitalize">{selected.dietaryType.replace('_', ' ')}</strong></div>
                <div><span className="text-[#4D5E65]">Prepared:</span> <strong>{selected.prepDate} {selected.prepTime}</strong></div>
                <div><span className="text-[#4D5E65]">Deadline:</span> <strong>{formatDateTime(selected.collectionDeadline)}</strong></div>
                <div><span className="text-[#4D5E65]">Distribution:</span> <strong>{selected.distributionMethod === 'organization' ? 'Verified NGO / Shelter' : 'Direct handover'}</strong></div>
                <div className="sm:col-span-2"><span className="text-[#4D5E65]">Storage & packaging:</span> <strong>{selected.storageInfo} · {selected.packagingDetails}</strong></div>
                <div className="sm:col-span-2 text-[#8A3F36]"><ShieldAlert className="w-4 h-4 inline mr-1" />Allergens: <strong>{selected.allergens}</strong></div>
                <div className="sm:col-span-2"><span className="text-[#4D5E65]">Pickup location:</span> <strong>{selected.pickupLocation}</strong></div>
                {selected.donorContact && (
                  <div className="sm:col-span-2 text-[#3D6E7E]">Donor contact: <strong>{selected.donorContact}</strong></div>
                )}
                {selected.reservedByOrgName && (
                  <div className="sm:col-span-2">Reserved by organization: <strong>{selected.reservedByOrgName}</strong></div>
                )}
                {selected.reservedByName && !selected.reservedByOrgName && (
                  <div className="sm:col-span-2">Reserved by: <strong>{selected.reservedByName}</strong></div>
                )}
              </div>

              {selected.status === 'available' && !expired && !isDonor && (
                <div className="space-y-3 pt-2 border-t border-[#CFDDE0]">
                  {selected.distributionMethod === 'organization' ? (
                    myApprovedOrgs.length > 0 ? (
                      <Field label="Reserve as Verified Organization">
                        <Select value={reserveOrgId} onChange={(e) => setReserveOrgId(e.target.value)}>
                          {myApprovedOrgs.map((org) => (
                            <option key={org.id} value={org.id}>{org.name} ({org.city})</option>
                          ))}
                        </Select>
                      </Field>
                    ) : (
                      <Banner tone="info">
                        This donation is reserved for approved NGOs, shelters, or community kitchens.{' '}
                        <button
                          type="button"
                          onClick={() => { setSelected(null); onNavigate('organizations'); }}
                          className="underline font-semibold cursor-pointer"
                        >
                          Register your organization
                        </button>
                      </Banner>
                    )
                  ) : null}

                  <Field label="Collection notes (optional)">
                    <Input
                      value={reserveNotes}
                      onChange={(e) => setReserveNotes(e.target.value)}
                      placeholder="Estimated pickup time or container note"
                    />
                  </Field>

                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => { setReportTarget(selected.id); setSelected(null); }}
                      className="inline-flex items-center gap-1.5 text-xs text-[#4D5E65] hover:text-[#9B2C2C] cursor-pointer"
                    >
                      <Flag className="w-3.5 h-3.5" />
                      Report donation
                    </button>
                    <Button
                      disabled={
                        submitting ||
                        (selected.distributionMethod === 'organization' && myApprovedOrgs.length === 0)
                      }
                      onClick={() => handleReserve(selected)}
                    >
                      {submitting ? 'Reserving...' : 'Reserve Food Donation'}
                    </Button>
                  </div>
                </div>
              )}

              {(isDonor || isReserver) && ['reserved', 'picked_up'].includes(selected.status) && (
                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#CFDDE0]">
                  {selected.status === 'reserved' && (
                    <Button size="sm" onClick={() => handleStatus(selected.id, 'picked_up')}>
                      Confirm Pickup / Receipt
                    </Button>
                  )}
                  <Button size="sm" variant="secondary" onClick={() => handleStatus(selected.id, 'distributed')}>
                    Confirm Distribution
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => { setSelected(null); onNavigate('deliveries'); }}>
                    Arrange Delivery
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => handleStatus(selected.id, 'cancelled')}>
                    Cancel Donation
                  </Button>
                </div>
              )}

              {isDonor && selected.status === 'available' && (
                <div className="flex justify-end pt-3 border-t border-[#CFDDE0]">
                  <Button size="sm" variant="danger" onClick={() => handleStatus(selected.id, 'cancelled')}>
                    Cancel Donation
                  </Button>
                </div>
              )}

              {expired && selected.status === 'available' && (
                <Banner tone="error">This food donation has passed its collection deadline and can no longer be reserved.</Banner>
              )}
            </div>
          );
        })()}
      </Modal>

      <Modal
        open={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        title="Report Food Donation"
      >
        <form onSubmit={handleReport} className="space-y-4">
          <Field label="Reason" required>
            <Select required value={reportReason} onChange={(e) => setReportReason(e.target.value)}>
              <option value="">Select reason</option>
              <option value="Food safety concern">Food safety concern</option>
              <option value="Expired or spoiled item">Expired or spoiled item</option>
              <option value="Misleading description">Misleading description</option>
              <option value="Spam">Spam</option>
            </Select>
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setReportTarget(null)}>Cancel</Button>
            <Button type="submit" variant="danger">Submit Report</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
