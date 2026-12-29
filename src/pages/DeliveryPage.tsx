import React, { useCallback, useEffect, useState } from 'react';
import { MapPin, Plus, Truck } from 'lucide-react';
import type {
  AppView,
  DeliveryMode,
  DeliveryStatus,
  DeliveryTask,
  FoodDonation,
  ItemRequest,
} from '../../shared/types.ts';
import { apiRequest, formatCurrency, formatShortDate } from '../lib/api.ts';
import { useRealtimeEvents } from '../lib/realtime.ts';
import { useAuth } from '../context/AuthContext.tsx';
import {
  Banner,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Modal,
  SegmentedTabs,
  Select,
  StatusText,
  Textarea,
} from '../components/ui/Primitives.tsx';

export function DeliveryPage({
  onNavigate,
  onToast,
}: {
  onNavigate: (view: AppView) => void;
  onToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const { user, refreshUnreadCount } = useAuth();
  const [tab, setTab] = useState<'open' | 'mine' | 'completed'>('open');
  const [modeFilter, setModeFilter] = useState<'all' | DeliveryMode>('all');
  const [cityFilter, setCityFilter] = useState('');
  const [tasks, setTasks] = useState<DeliveryTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Create task modal
  const [createOpen, setCreateOpen] = useState(false);
  const [myFood, setMyFood] = useState<FoodDonation[]>([]);
  const [myItemReqs, setMyItemReqs] = useState<ItemRequest[]>([]);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    linkedType: 'food_donation' as 'food_donation' | 'item_request',
    linkedId: '',
    title: '',
    notes: '',
    mode: 'volunteer' as DeliveryMode,
    fee: '0',
    pickupArea: '',
    pickupCity: '',
    dropoffArea: '',
    dropoffCity: '',
  });

  const loadTasks = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<{ tasks: DeliveryTask[] }>('/api/delivery-tasks', {
        query: {
          mode: modeFilter === 'all' ? '' : modeFilter,
          city: cityFilter,
          status: tab === 'open' ? 'open' : tab === 'completed' ? 'delivered' : undefined,
          mine: tab === 'mine' ? 'true' : undefined,
        },
      });
      setTasks(res.tasks);
    } catch (err: any) {
      setError(err.message || 'Unable to load delivery tasks.');
    } finally {
      setLoading(false);
    }
  }, [modeFilter, cityFilter, tab]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  useRealtimeEvents(['deliveries'], () => {
    loadTasks();
  });

  async function openCreateModal() {
    if (!user) {
      onToast('Please sign in to create a delivery task.', 'info');
      onNavigate('auth');
      return;
    }
    setFormError('');
    try {
      const [foodRes, reqRes] = await Promise.all([
        apiRequest<{ donations: FoodDonation[] }>('/api/food-donations', { query: { mine: 'true' } }),
        apiRequest<{ requests: ItemRequest[] }>('/api/item-requests'),
      ]);
      setMyFood(foodRes.donations.filter((f) => ['available', 'reserved'].includes(f.status)));
      setMyItemReqs(reqRes.requests.filter((r) => ['pending', 'accepted'].includes(r.status)));
      const firstFood = foodRes.donations.find((f) => ['available', 'reserved'].includes(f.status));
      const firstReq = reqRes.requests.find((r) => ['pending', 'accepted'].includes(r.status));
      if (firstFood) {
        setForm({
          linkedType: 'food_donation',
          linkedId: firstFood.id,
          title: `Deliver ${firstFood.foodName}`,
          notes: '',
          mode: 'volunteer',
          fee: '0',
          pickupArea: firstFood.pickupLocation,
          pickupCity: firstFood.city,
          dropoffArea: '',
          dropoffCity: firstFood.city,
        });
      } else if (firstReq) {
        setForm({
          linkedType: 'item_request',
          linkedId: firstReq.id,
          title: `Deliver ${firstReq.listingTitle || 'item'}`,
          notes: '',
          mode: 'volunteer',
          fee: '0',
          pickupArea: firstReq.listingPickupArea || '',
          pickupCity: firstReq.listingCity || user.city,
          dropoffArea: user.location,
          dropoffCity: user.city,
        });
      }
      setCreateOpen(true);
    } catch (err: any) {
      onToast(err.message || 'Could not load linked donations.', 'error');
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    const numericFee = form.mode === 'volunteer' ? 0 : Number(form.fee);
    if (form.mode === 'paid' && (!Number.isFinite(numericFee) || numericFee <= 0)) {
      setFormError('Paid delivery tasks must have a positive fee.');
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest('/api/delivery-tasks', {
        method: 'POST',
        body: { ...form, fee: numericFee },
      });
      onToast('Delivery task created.', 'success');
      setCreateOpen(false);
      setTab('open');
      await loadTasks();
    } catch (err: any) {
      setFormError(err.message || 'Unable to create task.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleClaim(taskId: string) {
    if (!user) {
      onToast('Please sign in to claim a delivery task.', 'info');
      onNavigate('auth');
      return;
    }
    try {
      await apiRequest(`/api/delivery-tasks/${taskId}/claim`, { method: 'POST' });
      onToast('Delivery task claimed and assigned to you.', 'success');
      await Promise.all([loadTasks(), refreshUnreadCount()]);
    } catch (err: any) {
      onToast(err.message || 'Could not claim task.', 'error');
    }
  }

  async function handleStatus(taskId: string, status: DeliveryStatus) {
    try {
      await apiRequest(`/api/delivery-tasks/${taskId}/status`, {
        method: 'POST',
        body: { status },
      });
      onToast(`Delivery marked ${status.replace('_', ' ')}.`, 'success');
      await Promise.all([loadTasks(), refreshUnreadCount()]);
    } catch (err: any) {
      onToast(err.message || 'Could not update delivery status.', 'error');
    }
  }

  return (
    <div className="max-w-[1200px] mx-auto px-5 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#CFDDE0] pb-6">
        <div>
          <p className="text-xs font-medium text-[#2E6A56] mb-1.5">Delivery & Volunteering</p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#1F2D33]">
            Coordinate pickups & community drop-offs
          </h1>
          <p className="mt-2 text-sm text-[#4D5E65]">
            Zero-fee volunteer deliveries and transparently priced paid delivery tasks.
          </p>
        </div>
        <Button onClick={openCreateModal}>
          <Plus className="w-4 h-4" />
          Create Delivery Task
        </Button>
      </div>

      <Banner tone="info">
        Paid delivery fees are displayed transparently for coordination only — ReUseHub does not
        process online payments until a payment gateway is integrated.
      </Banner>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <SegmentedTabs
          value={tab}
          onChange={setTab}
          tabs={[
            { id: 'open', label: 'Open Opportunities' },
            ...(user ? [{ id: 'mine' as const, label: 'My Tasks & Assignments' }] : []),
            { id: 'completed', label: 'Completed' },
          ]}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={modeFilter}
            onChange={(e) => setModeFilter(e.target.value as any)}
            className="w-auto min-w-[155px]"
          >
            <option value="all">Volunteer & Paid</option>
            <option value="volunteer">Volunteer (₹0)</option>
            <option value="paid">Paid delivery</option>
          </Select>
          <Input
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            placeholder="Filter by city"
            className="w-44"
          />
        </div>
      </div>

      {error && <Banner tone="error">{error}</Banner>}

      {loading ? (
        <p className="text-sm text-[#4D5E65] py-8">Loading delivery tasks...</p>
      ) : tasks.length === 0 ? (
        <EmptyState
          icon={Truck}
          title="No delivery tasks match your filter"
          description="Create a delivery task linked to an item request or food donation, or check back for new volunteer runs."
          action={<Button onClick={openCreateModal}>Create Delivery Task</Button>}
        />
      ) : (
        <div className="space-y-4">
          {tasks.map((task) => {
            const isDriver = user?.id === task.assignedDriverUserId;
            const isCreator = user?.id === task.creatorUserId;
            return (
              <Card key={task.id} className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-3 text-xs text-[#4D5E65]">
                    <StatusText status={task.status} />
                    <span className="font-mono tabular-nums font-semibold text-[#3D6E7E]">
                      {task.mode === 'volunteer' ? 'Volunteer · ₹0 fee' : `Paid · ${formatCurrency(task.fee)}`}
                    </span>
                    <span>· Linked: {task.linkedType === 'food_donation' ? 'Food donation' : 'Item request'}</span>
                    <span>· {formatShortDate(task.createdAt)}</span>
                  </div>
                  <h3 className="text-base font-semibold text-[#1F2D33]">{task.title}</h3>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[#4D5E65]">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#3D6E7E]" />
                      Pickup: {task.pickupArea}, {task.pickupCity}
                    </span>
                    <span>→</span>
                    <span>Drop-off: {task.dropoffArea}, {task.dropoffCity}</span>
                  </div>
                  {task.notes && <p className="text-xs text-[#4D5E65]">{task.notes}</p>}
                  {task.assignedDriverName && (
                    <p className="text-xs text-[#3D6E7E] font-medium">
                      Assigned to: {task.assignedDriverName}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {task.status === 'open' && !task.assignedDriverUserId && (
                    <Button size="sm" onClick={() => handleClaim(task.id)}>
                      {task.mode === 'volunteer' ? 'Volunteer to Deliver' : 'Claim Paid Task'}
                    </Button>
                  )}
                  {task.status === 'assigned' && isDriver && (
                    <Button size="sm" onClick={() => handleStatus(task.id, 'picked_up')}>
                      Confirm Pickup
                    </Button>
                  )}
                  {task.status === 'picked_up' && (isDriver || isCreator) && (
                    <Button size="sm" onClick={() => handleStatus(task.id, 'delivered')}>
                      Confirm Delivered
                    </Button>
                  )}
                  {task.status === 'assigned' && isDriver && (
                    <Button size="sm" variant="outline" onClick={() => handleStatus(task.id, 'open')}>
                      Release Task
                    </Button>
                  )}
                  {['open', 'assigned'].includes(task.status) && isCreator && (
                    <Button size="sm" variant="ghost" onClick={() => handleStatus(task.id, 'cancelled')}>
                      Cancel
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create Task Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Delivery Task"
        subtitle="Connect a transport request to an existing food donation or item request."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          {formError && <Banner tone="error">{formError}</Banner>}

          {myFood.length === 0 && myItemReqs.length === 0 ? (
            <Banner tone="warning">
              You need an active food donation or item request first before creating a delivery
              task. Visit Food Rescue or the Marketplace to create one.
            </Banner>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label="Linked Record Type" required>
                  <Select
                    value={form.linkedType}
                    onChange={(e) => {
                      const next = e.target.value as 'food_donation' | 'item_request';
                      const firstId = next === 'food_donation' ? myFood[0]?.id || '' : myItemReqs[0]?.id || '';
                      setForm((p) => ({ ...p, linkedType: next, linkedId: firstId }));
                    }}
                  >
                    <option value="food_donation">Food Donation ({myFood.length})</option>
                    <option value="item_request">Item Request ({myItemReqs.length})</option>
                  </Select>
                </Field>
                <Field label="Select Record" required>
                  <Select
                    required
                    value={form.linkedId}
                    onChange={(e) => setForm((p) => ({ ...p, linkedId: e.target.value }))}
                  >
                    <option value="">Choose record...</option>
                    {form.linkedType === 'food_donation'
                      ? myFood.map((f) => (
                          <option key={f.id} value={f.id}>{f.foodName} ({f.city})</option>
                        ))
                      : myItemReqs.map((r) => (
                          <option key={r.id} value={r.id}>{r.listingTitle} ({r.status})</option>
                        ))}
                  </Select>
                </Field>
              </div>

              <Field label="Task Title" required>
                <Input
                  required
                  value={form.title}
                  onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="e.g., Transport 20 meal boxes from Oak Bakery to Hope Shelter"
                />
              </Field>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label="Delivery Mode" required>
                  <Select
                    value={form.mode}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        mode: e.target.value as DeliveryMode,
                        fee: e.target.value === 'volunteer' ? '0' : p.fee === '0' ? '150' : p.fee,
                      }))
                    }
                  >
                    <option value="volunteer">Volunteer Delivery (₹0 fee)</option>
                    <option value="paid">Paid Delivery (positive fee)</option>
                  </Select>
                </Field>
                <Field label="Delivery Fee (₹ / INR)" required>
                  <Input
                    type="number"
                    min={form.mode === 'paid' ? 1 : 0}
                    step="1"
                    disabled={form.mode === 'volunteer'}
                    value={form.mode === 'volunteer' ? '0' : form.fee}
                    onChange={(e) => setForm((p) => ({ ...p, fee: e.target.value }))}
                  />
                </Field>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label="Pickup Area" required>
                  <Input
                    required
                    value={form.pickupArea}
                    onChange={(e) => setForm((p) => ({ ...p, pickupArea: e.target.value }))}
                  />
                </Field>
                <Field label="Pickup City" required>
                  <Input
                    required
                    value={form.pickupCity}
                    onChange={(e) => setForm((p) => ({ ...p, pickupCity: e.target.value }))}
                  />
                </Field>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label="Drop-off Area" required>
                  <Input
                    required
                    value={form.dropoffArea}
                    onChange={(e) => setForm((p) => ({ ...p, dropoffArea: e.target.value }))}
                  />
                </Field>
                <Field label="Drop-off City" required>
                  <Input
                    required
                    value={form.dropoffCity}
                    onChange={(e) => setForm((p) => ({ ...p, dropoffCity: e.target.value }))}
                  />
                </Field>
              </div>

              <Field label="Transport Notes">
                <Textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                  placeholder="Insulated bag recommended, fragile items, or entry instructions."
                />
              </Field>

              <div className="flex justify-end gap-3 pt-2">
                <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={submitting}>
                  {submitting ? 'Creating...' : 'Post Delivery Task'}
                </Button>
              </div>
            </>
          )}
        </form>
      </Modal>
    </div>
  );
}
