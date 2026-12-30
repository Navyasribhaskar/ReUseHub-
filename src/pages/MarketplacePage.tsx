import React, { useCallback, useEffect, useState } from 'react';
import { Flag, MapPin, Plus, Search, Trash2, Truck, Upload, Edit3, Package } from 'lucide-react';
import {
  ITEM_CATEGORIES,
  ITEM_CONDITIONS,
  type AppView,
  type ItemRequest,
  type Listing,
  type ListingType,
} from '../../shared/types.ts';
import { apiRequest, formatCurrency, formatShortDate, readAndCompressImage } from '../lib/api.ts';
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
  SkeletonGrid,
  StatusText,
  Textarea,
} from '../components/ui/Primitives.tsx';

export function MarketplacePage({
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
  const [tab, setTab] = useState<'browse' | 'requests' | 'mine'>('browse');
  const [listings, setListings] = useState<Listing[]>([]);
  const [requests, setRequests] = useState<ItemRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('all');
  const [city, setCity] = useState('');
  const [condition, setCondition] = useState('all');
  const [listingType, setListingType] = useState<'all' | ListingType>('all');
  const [maxPrice, setMaxPrice] = useState('');
  const [sort, setSort] = useState('newest');

  // Modals
  const [createOpen, setCreateOpen] = useState(false);
  const [editingListing, setEditingListing] = useState<Listing | null>(null);
  const [selectedListing, setSelectedListing] = useState<Listing | null>(null);
  const [requestMessage, setRequestMessage] = useState('');
  const [requestMethod, setRequestMethod] = useState<'pickup' | 'delivery'>('pickup');
  const [requestQty, setRequestQty] = useState(1);
  const [reportTarget, setReportTarget] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [reportDetails, setReportDetails] = useState('');

  // Form state
  const [form, setForm] = useState({
    title: '',
    description: '',
    category: ITEM_CATEGORIES[0] as string,
    condition: 'Good' as string,
    quantity: 1,
    city: '',
    pickupArea: '',
    listingType: 'free' as ListingType,
    price: '',
    images: [] as string[],
  });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const loadListings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<{ listings: Listing[] }>('/api/listings', {
        query: {
          q,
          category,
          city,
          condition,
          type: listingType === 'all' ? '' : listingType,
          maxPrice,
          sort,
          mine: tab === 'mine' ? 'true' : undefined,
        },
      });
      setListings(Array.isArray(res?.listings) ? res.listings : []);
    } catch (err: any) {
      setListings([]);
      setError(err?.message || 'Unable to load listings. Please try again later.');
    } finally {
      setLoading(false);
    }
  }, [q, category, city, condition, listingType, maxPrice, sort, tab]);

  const loadRequests = useCallback(async () => {
    if (!user) return;
    try {
      const res = await apiRequest<{ requests: ItemRequest[] }>('/api/item-requests');
      setRequests(Array.isArray(res?.requests) ? res.requests : []);
    } catch (err: any) {
      setRequests([]);
      setError(err?.message || 'Unable to load requests. Please try again later.');
    }
  }, [user]);

  useEffect(() => {
    if (tab === 'requests') {
      loadRequests();
    } else {
      loadListings();
    }
  }, [tab, loadListings, loadRequests]);

  useRealtimeEvents(['listings'], () => {
    if (tab === 'requests') loadRequests();
    else loadListings();
  });

  useEffect(() => {
    if (initialIntent === 'create') {
      onClearIntent?.();
      if (user) {
        openCreateModal();
      } else {
        onToast('Please sign in to create a listing.', 'info');
        onNavigate('auth');
      }
    }
  }, [initialIntent, user]);

  function openCreateModal() {
    setEditingListing(null);
    setFormError('');
    setForm({
      title: '',
      description: '',
      category: ITEM_CATEGORIES[0],
      condition: 'Good',
      quantity: 1,
      city: user?.city || '',
      pickupArea: user?.location || '',
      listingType: 'free',
      price: '',
      images: [],
    });
    setCreateOpen(true);
  }

  function openEditModal(item: Listing) {
    setEditingListing(item);
    setFormError('');
    setForm({
      title: item.title,
      description: item.description,
      category: item.category,
      condition: item.condition,
      quantity: item.quantity,
      city: item.city,
      pickupArea: item.pickupArea,
      listingType: item.listingType,
      price: item.price ? String(item.price) : '',
      images: item.images,
    });
    setCreateOpen(true);
  }

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    try {
      const remaining = Math.max(0, 4 - form.images.length);
      const next = await Promise.all(
        files.slice(0, remaining).map((f) => readAndCompressImage(f)),
      );
      setForm((prev) => ({ ...prev, images: [...prev.images, ...next] }));
    } catch (err: any) {
      setFormError(err.message || 'Could not process image.');
    }
    e.target.value = '';
  }

  async function handleSaveListing(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);
    try {
      const payload = {
        ...form,
        quantity: Number(form.quantity),
        price: form.listingType === 'free' ? 0 : Number(form.price),
      };
      if (editingListing) {
        await apiRequest(`/api/listings/${editingListing.id}`, { method: 'PATCH', body: payload });
        onToast('Listing updated.', 'success');
      } else {
        await apiRequest('/api/listings', { method: 'POST', body: payload });
        onToast('Listing published to the marketplace.', 'success');
      }
      setCreateOpen(false);
      await loadListings();
    } catch (err: any) {
      setFormError(err.message || 'Failed to save listing.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteListing(id: string) {
    try {
      await apiRequest(`/api/listings/${id}`, { method: 'DELETE' });
      onToast('Listing removed.', 'info');
      setSelectedListing(null);
      await loadListings();
    } catch (err: any) {
      onToast(err.message || 'Could not remove listing.', 'error');
    }
  }

  async function handleToggleAvailability(item: Listing) {
    const nextStatus = item.status === 'available' ? 'unavailable' : 'available';
    try {
      await apiRequest(`/api/listings/${item.id}`, {
        method: 'PATCH',
        body: { status: nextStatus },
      });
      onToast(`Listing marked ${nextStatus}.`, 'success');
      await loadListings();
    } catch (err: any) {
      onToast(err.message || 'Could not update availability.', 'error');
    }
  }

  async function handleSubmitRequest(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedListing) return;
    if (!user) {
      onToast('Please sign in to request an item.', 'info');
      onNavigate('auth');
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest(`/api/listings/${selectedListing.id}/request`, {
        method: 'POST',
        body: {
          message: requestMessage,
          handoverMethod: requestMethod,
          quantityRequested: requestQty,
        },
      });
      onToast('Request sent to the owner.', 'success');
      setSelectedListing(null);
      setRequestMessage('');
      await refreshUnreadCount();
      setTab('requests');
    } catch (err: any) {
      onToast(err.message || 'Could not submit request.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRequestAction(id: string, action: 'accept' | 'reject' | 'cancel' | 'complete') {
    try {
      await apiRequest(`/api/item-requests/${id}/action`, {
        method: 'POST',
        body: { action },
      });
      const labels = {
        accept: 'Request accepted and item reserved.',
        reject: 'Request declined.',
        cancel: 'Request cancelled.',
        complete: 'Collection confirmed. Impact updated.',
      };
      onToast(labels[action], 'success');
      await Promise.all([loadRequests(), loadListings(), refreshUnreadCount()]);
    } catch (err: any) {
      onToast(err.message || 'Action failed.', 'error');
    }
  }

  async function handleSubmitReport(e: React.FormEvent) {
    e.preventDefault();
    if (!reportTarget) return;
    try {
      await apiRequest('/api/reports', {
        method: 'POST',
        body: {
          targetType: 'listing',
          targetId: reportTarget,
          reason: reportReason,
          details: reportDetails,
        },
      });
      onToast('Report submitted for administrator review.', 'success');
      setReportTarget(null);
      setReportReason('');
      setReportDetails('');
    } catch (err: any) {
      onToast(err.message || 'Unable to submit report.', 'error');
    }
  }

  return (
    <div className="max-w-[1200px] mx-auto px-5 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#CFDDE0] pb-6">
        <div>
          <p className="text-xs font-medium text-[#2E6A56] mb-1.5">Reuse Marketplace</p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#1F2D33]">
            Reusable goods & second-hand exchange
          </h1>
          <p className="mt-2 text-sm text-[#4D5E65]">
            Free community donations and affordable second-hand items across neighborhoods.
          </p>
        </div>
        <Button
          onClick={() => {
            if (!user) {
              onToast('Sign in to post a reusable item.', 'info');
              onNavigate('auth');
            } else {
              openCreateModal();
            }
          }}
        >
          <Plus className="w-4 h-4" />
          Create Listing
        </Button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <SegmentedTabs
          value={tab}
          onChange={setTab}
          tabs={[
            { id: 'browse', label: 'Browse Items' },
            ...(user
              ? [
                  { id: 'requests' as const, label: 'Requests', count: requests.filter((r) => r.status === 'pending').length },
                  { id: 'mine' as const, label: 'My Listings' },
                ]
              : []),
          ]}
        />
      </div>

      {error && <Banner tone="error">{error}</Banner>}

      {tab !== 'requests' ? (
        <>
          {/* Filter Bar */}
          <Card className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
            <div className="lg:col-span-2 relative">
              <Search className="w-4 h-4 text-[#4D5E65] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search title, category, or area..."
                className="pl-9"
              />
            </div>
            <Select value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="all">All categories</option>
              {ITEM_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </Select>
            <Select value={listingType} onChange={(e) => setListingType(e.target.value as any)}>
              <option value="all">Free & Exchange</option>
              <option value="free">Free Donation</option>
              <option value="exchange">Affordable Exchange</option>
            </Select>
            <Select value={condition} onChange={(e) => setCondition(e.target.value)}>
              <option value="all">Any condition</option>
              {ITEM_CONDITIONS.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </Select>
            <Select value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="newest">Newest first</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="oldest">Oldest first</option>
            </Select>
            <Input
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Filter by city or area"
              className="lg:col-span-2"
            />
            <Input
              type="number"
              min="0"
              step="1"
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              placeholder="Max price (₹)"
              className="lg:col-span-1"
            />
            <div className="lg:col-span-3 flex items-center justify-end gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setQ('');
                  setCategory('all');
                  setCity('');
                  setCondition('all');
                  setListingType('all');
                  setMaxPrice('');
                  setSort('newest');
                }}
              >
                Reset filters
              </Button>
            </div>
          </Card>

          {loading ? (
            <SkeletonGrid />
          ) : listings.length === 0 ? (
            <EmptyState
              icon={Package}
              title={tab === 'mine' ? 'You have not created any listings yet' : 'No matching items found'}
              description={
                tab === 'mine'
                  ? 'Share something useful from your home as a free donation or an affordable second-hand exchange.'
                  : 'Try adjusting your search filters or be the first to share an item in your community.'
              }
              action={
                <Button onClick={() => (user ? openCreateModal() : onNavigate('auth'))}>
                  Create First Listing
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {listings.map((item) => {
                const isOwner = user?.id === item.ownerUserId;
                return (
                  <Card key={item.id} className="overflow-hidden flex flex-col">
                    <div
                      className="h-48 border-b border-[#CFDDE0] bg-[#E6F3EE] cursor-pointer overflow-hidden"
                      onClick={() => setSelectedListing(item)}
                    >
                      <ImageWithFallback
                        src={item.images[0]}
                        alt={item.title}
                        fallbackTitle={item.title}
                        className="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-200"
                      />
                    </div>
                    <div className="p-5 flex flex-col flex-1">
                      <div className="flex items-center justify-between gap-2 text-xs text-[#4D5E65]">
                        <span className="truncate">{item.category} · {item.condition}</span>
                        <StatusText status={item.status} />
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedListing(item)}
                        className="mt-2 text-left text-base font-semibold text-[#1F2D33] hover:text-[#3D6E7E] line-clamp-1 cursor-pointer"
                      >
                        {item.title}
                      </button>
                      <p className="mt-1.5 text-sm text-[#4D5E65] line-clamp-2 flex-1">
                        {item.description}
                      </p>
                      <div className="mt-4 pt-3.5 border-t border-[#CFDDE0] flex items-center justify-between gap-3">
                        <div>
                          <p className="font-mono tabular-nums text-sm font-semibold text-[#3D6E7E]">
                            {item.listingType === 'free' ? 'Free Donation' : formatCurrency(item.price)}
                          </p>
                          <p className="text-xs text-[#4D5E65] flex items-center gap-1 mt-0.5">
                            <MapPin className="w-3 h-3" />
                            <span className="truncate max-w-[150px]">{item.pickupArea}, {item.city}</span>
                          </p>
                        </div>
                        {isOwner ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(item)}
                              aria-label="Edit listing"
                              className="p-2 rounded-lg text-[#4D5E65] hover:bg-[#E7F0EF] hover:text-[#3D6E7E] cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteListing(item.id)}
                              aria-label="Delete listing"
                              className="p-2 rounded-lg text-[#9B2C2C] hover:bg-[#FDECEC] cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <Button size="sm" variant="outline" onClick={() => setSelectedListing(item)}>
                            View
                          </Button>
                        )}
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <div className="space-y-4">
          {requests.length === 0 ? (
            <EmptyState
              title="No item requests yet"
              description="Requests you submit for items or receive on your listings will appear here."
              action={<Button onClick={() => setTab('browse')}>Browse Items</Button>}
            />
          ) : (
            requests.map((r) => {
              const isOwner = user?.id === r.ownerUserId;
              return (
                <Card key={r.id} className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-5">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-3">
                      <StatusText status={r.status} />
                      <span className="text-xs text-[#4D5E65]">
                        {isOwner ? 'Incoming request' : 'Your request'} · {r.handoverMethod} · Qty{' '}
                        <span className="font-mono tabular-nums">{r.quantityRequested}</span> ·{' '}
                        {formatShortDate(r.createdAt)}
                      </span>
                    </div>
                    <h3 className="text-base font-semibold text-[#1F2D33]">{r.listingTitle}</h3>
                    <p className="text-sm text-[#4D5E65]">
                      {isOwner ? `From: ${r.requesterName}` : `Owner: ${r.ownerName}`}
                      {r.listingCity ? ` · ${r.listingPickupArea}, ${r.listingCity}` : ''}
                    </p>
                    {r.message && <p className="text-sm text-[#1F2D33]">“{r.message}”</p>}
                    {(r.status === 'accepted' || r.status === 'completed') && (
                      <p className="text-xs text-[#3D6E7E] font-medium">
                        {isOwner
                          ? `Requester contact: ${r.requesterContact || 'Not provided'}`
                          : `Owner contact: ${r.ownerContact || 'Not provided'}`}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {isOwner && r.status === 'pending' && (
                      <>
                        <Button size="sm" onClick={() => handleRequestAction(r.id, 'accept')}>
                          Accept
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => handleRequestAction(r.id, 'reject')}>
                          Decline
                        </Button>
                      </>
                    )}
                    {r.status === 'accepted' && (
                      <>
                        <Button size="sm" onClick={() => handleRequestAction(r.id, 'complete')}>
                          Confirm Collection
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => onNavigate('deliveries')}
                        >
                          <Truck className="w-3.5 h-3.5" />
                          Delivery
                        </Button>
                      </>
                    )}
                    {['pending', 'accepted'].includes(r.status) && (
                      <Button size="sm" variant="ghost" onClick={() => handleRequestAction(r.id, 'cancel')}>
                        Cancel
                      </Button>
                    )}
                  </div>
                </Card>
              );
            })
          )}
        </div>
      )}

      {/* Create / Edit Listing Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={editingListing ? 'Edit Listing' : 'Share a Reusable Item'}
        subtitle="Offer an item for free donation or at an affordable second-hand price."
      >
        <form onSubmit={handleSaveListing} className="space-y-4">
          {formError && <Banner tone="error">{formError}</Banner>}

          <Field label="Listing Type" required>
            <div className="grid grid-cols-2 gap-2">
              {(['free', 'exchange'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, listingType: t, price: t === 'free' ? '' : p.price }))}
                  className={`py-2.5 px-3 text-sm font-medium rounded-lg border cursor-pointer transition-colors ${
                    form.listingType === t
                      ? 'bg-[#E6F3EE] border-[#3D6E7E] text-[#3D6E7E]'
                      : 'bg-white border-[#B2C7CB] text-[#4D5E65]'
                  }`}
                >
                  {t === 'free' ? 'Free Donation' : 'Affordable Exchange'}
                </button>
              ))}
            </div>
          </Field>

          <Field label="Item Title" required>
            <Input
              required
              minLength={3}
              maxLength={120}
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="e.g., Study Desk Lamp or Winter Coat (Size M)"
            />
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Category" required>
              <Select
                value={form.category}
                onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
              >
                {ITEM_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </Select>
            </Field>
            <Field label="Condition" required>
              <Select
                value={form.condition}
                onChange={(e) => setForm((p) => ({ ...p, condition: e.target.value }))}
              >
                {ITEM_CONDITIONS.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Quantity" required>
              <Input
                type="number"
                min={1}
                max={1000}
                value={form.quantity}
                onChange={(e) => setForm((p) => ({ ...p, quantity: Number(e.target.value) || 1 }))}
              />
            </Field>
            {form.listingType === 'exchange' && (
              <Field label="Affordable Price (₹ / INR)" required>
                <Input
                  type="number"
                  min={1}
                  step={1}
                  required
                  value={form.price}
                  onChange={(e) => setForm((p) => ({ ...p, price: e.target.value }))}
                  placeholder="e.g., 500"
                />
              </Field>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="City" required>
              <Input
                required
                value={form.city}
                onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))}
                placeholder="City name"
              />
            </Field>
            <Field label="Pickup Area" required>
              <Input
                required
                value={form.pickupArea}
                onChange={(e) => setForm((p) => ({ ...p, pickupArea: e.target.value }))}
                placeholder="Neighborhood or landmark"
              />
            </Field>
          </div>

          <Field label="Description" required>
            <Textarea
              rows={3}
              required
              minLength={10}
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Describe dimensions, wear, included parts, and pickup availability."
            />
          </Field>

          <Field label="Photos (optional, up to 4)">
            <div className="flex flex-wrap items-center gap-3">
              {form.images.map((img, i) => (
                <div key={i} className="relative w-20 h-20 rounded-lg overflow-hidden border border-[#CFDDE0]">
                  <img src={img} alt="Upload preview" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, images: p.images.filter((_, idx) => idx !== i) }))}
                    className="absolute top-1 right-1 bg-white/90 text-[#9B2C2C] rounded px-1 text-xs cursor-pointer"
                  >
                    ×
                  </button>
                </div>
              ))}
              {form.images.length < 4 && (
                <label className="w-20 h-20 rounded-lg border border-dashed border-[#B2C7CB] flex flex-col items-center justify-center text-xs text-[#4D5E65] hover:border-[#3D6E7E] cursor-pointer">
                  <Upload className="w-4 h-4 mb-1" />
                  <span>Add</span>
                  <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={handleImageUpload} />
                </label>
              )}
            </div>
          </Field>

          <div className="flex items-center justify-end gap-3 pt-2">
            <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Saving...' : editingListing ? 'Save Changes' : 'Publish Listing'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Item Detail & Request Modal */}
      <Modal
        open={Boolean(selectedListing)}
        onClose={() => setSelectedListing(null)}
        title={selectedListing?.title || ''}
        subtitle={selectedListing ? `${selectedListing.category} · ${selectedListing.condition}` : undefined}
        maxWidth="max-w-2xl"
      >
        {selectedListing && (
          <div className="space-y-5">
            {selectedListing.images.length > 0 && (
              <div className="grid grid-cols-2 gap-3">
                {selectedListing.images.map((src, i) => (
                  <div key={i} className="h-44 rounded-xl overflow-hidden border border-[#CFDDE0] bg-[#E6F3EE]">
                    <ImageWithFallback src={src} alt={selectedListing.title} className="w-full h-full object-cover" />
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#CFDDE0]">
              <div>
                <p className="font-mono tabular-nums text-lg font-semibold text-[#3D6E7E]">
                  {selectedListing.listingType === 'free'
                    ? 'Free Donation'
                    : formatCurrency(selectedListing.price)}
                </p>
                <p className="text-xs text-[#4D5E65]">
                  Qty {selectedListing.quantity} · {selectedListing.pickupArea}, {selectedListing.city} · Listed by{' '}
                  {selectedListing.ownerName}
                </p>
              </div>
              <StatusText status={selectedListing.status} />
            </div>

            <p className="text-sm text-[#1F2D33] leading-relaxed whitespace-pre-wrap">
              {selectedListing.description}
            </p>

            {user?.id === selectedListing.ownerUserId ? (
              <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#CFDDE0]">
                <Button variant="outline" onClick={() => { setSelectedListing(null); openEditModal(selectedListing); }}>
                  Edit Listing
                </Button>
                {selectedListing.status !== 'completed' && (
                  <Button variant="secondary" onClick={() => handleToggleAvailability(selectedListing)}>
                    {selectedListing.status === 'available' ? 'Mark Unavailable' : 'Mark Available'}
                  </Button>
                )}
                <Button variant="danger" onClick={() => handleDeleteListing(selectedListing.id)}>
                  Delete Listing
                </Button>
              </div>
            ) : selectedListing.status === 'available' ? (
              <form onSubmit={handleSubmitRequest} className="space-y-4 pt-4 border-t border-[#CFDDE0]">
                <h3 className="text-sm font-semibold text-[#1F2D33]">Request this item</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Field label="Quantity needed">
                    <Input
                      type="number"
                      min={1}
                      max={selectedListing.quantity}
                      value={requestQty}
                      onChange={(e) => setRequestQty(Number(e.target.value) || 1)}
                    />
                  </Field>
                  <Field label="Handover preference">
                    <Select
                      value={requestMethod}
                      onChange={(e) => setRequestMethod(e.target.value as 'pickup' | 'delivery')}
                    >
                      <option value="pickup">Self pickup</option>
                      <option value="delivery">Volunteer / Paid delivery</option>
                    </Select>
                  </Field>
                </div>
                <Field label="Message to owner">
                  <Textarea
                    rows={2}
                    value={requestMessage}
                    onChange={(e) => setRequestMessage(e.target.value)}
                    placeholder="Share when you can collect or why this item helps."
                  />
                </Field>
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setReportTarget(selectedListing.id);
                      setSelectedListing(null);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs text-[#4D5E65] hover:text-[#9B2C2C] cursor-pointer"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    Report listing
                  </button>
                  <Button type="submit" disabled={submitting}>
                    {submitting ? 'Sending...' : 'Send Request'}
                  </Button>
                </div>
              </form>
            ) : (
              <Banner tone="info">This item is currently {selectedListing.status} and cannot receive new requests.</Banner>
            )}
          </div>
        )}
      </Modal>

      {/* Report Modal */}
      <Modal
        open={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        title="Report Listing"
        subtitle="Help keep ReUseHub trustworthy and safe."
      >
        <form onSubmit={handleSubmitReport} className="space-y-4">
          <Field label="Reason" required>
            <Select required value={reportReason} onChange={(e) => setReportReason(e.target.value)}>
              <option value="">Select reason</option>
              <option value="Misleading or inaccurate listing">Misleading or inaccurate listing</option>
              <option value="Unsafe or prohibited item">Unsafe or prohibited item</option>
              <option value="Spam or duplicate">Spam or duplicate</option>
              <option value="Suspicious behavior">Suspicious behavior</option>
            </Select>
          </Field>
          <Field label="Additional details">
            <Textarea
              rows={3}
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder="Provide brief context for our moderators."
            />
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
