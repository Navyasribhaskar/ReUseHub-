import { useCallback, useEffect, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import type { AppView, ImpactMetrics } from '../../shared/types.ts';
import { apiRequest, formatDateTime } from '../lib/api.ts';
import { useRealtimeEvents } from '../lib/realtime.ts';
import { Button, Card, EmptyState } from '../components/ui/Primitives.tsx';

export function ImpactPage({ onNavigate }: { onNavigate: (view: AppView) => void }) {
  const [metrics, setMetrics] = useState<ImpactMetrics | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    apiRequest<{ metrics: ImpactMetrics }>('/api/impact')
      .then((res) => setMetrics(res.metrics))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useRealtimeEvents(['impact'], () => {
    load();
  });

  if (loading || !metrics) {
    return (
      <div className="max-w-[1200px] mx-auto px-5 py-16 text-sm text-[#4D5E65]">
        Loading live community impact records...
      </div>
    );
  }

  const totalCompletedActivity =
    metrics.itemsTransferred +
    metrics.completedFoodDonations +
    metrics.completedVolunteerDeliveries +
    metrics.completedPaidDeliveries;

  const maxBar = Math.max(
    1,
    ...metrics.monthlyActivity.map((m) => m.itemsTransferred + m.mealsDistributed + m.volunteerDeliveries),
  );

  const cards = [
    {
      label: 'Reusable items transferred',
      value: metrics.itemsTransferred,
      kind: 'Verified count',
      note: 'Completed item request handovers.',
    },
    {
      label: 'Completed food donations',
      value: metrics.completedFoodDonations,
      kind: 'Verified count',
      note: 'Food rescue donations confirmed as distributed.',
    },
    {
      label: 'Estimated meals distributed',
      value: metrics.estimatedMealsDistributed,
      kind: 'Estimate',
      note: 'Sum of donor-estimated servings across distributed records.',
    },
    {
      label: 'Active donors',
      value: metrics.activeDonors,
      kind: 'Verified count',
      note: 'Unique users with published items or food donations.',
    },
    {
      label: 'Verified organizations',
      value: metrics.verifiedOrganizations,
      kind: 'Verified count',
      note: 'Administrator-approved NGOs, shelters, and kitchens.',
    },
    {
      label: 'Completed volunteer deliveries',
      value: metrics.completedVolunteerDeliveries,
      kind: 'Verified count',
      note: 'Zero-fee delivery runs confirmed delivered.',
    },
    {
      label: 'Estimated waste diverted (kg)',
      value: metrics.estimatedWasteDivertedKg,
      kind: 'Estimate',
      note: 'Conservative factor: 1.5 kg per item, 0.45 kg per meal.',
    },
    {
      label: 'Completed paid deliveries',
      value: metrics.completedPaidDeliveries,
      kind: 'Verified count',
      note: 'Fee-based delivery tasks confirmed delivered.',
    },
  ];

  return (
    <div className="max-w-[1200px] mx-auto px-5 py-10 space-y-10">
      <div className="border-b border-[#CFDDE0] pb-6">
        <p className="text-xs font-medium text-[#2E6A56] mb-1.5">Impact Dashboard</p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#1F2D33]">
          Transparent community impact
        </h1>
        <p className="mt-2 text-sm text-[#4D5E65]">
          Every metric below is calculated from deduplicated, completed database records — updated{' '}
          {formatDateTime(metrics.computedAt)}.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {cards.map((c) => (
          <Card key={c.label} className="p-5 flex flex-col justify-between">
            <div>
              <p className="text-xs text-[#2E6A56] font-medium">{c.kind}</p>
              <p className="mt-2 font-mono tabular-nums text-3xl font-semibold text-[#3D6E7E]">
                {c.value}
              </p>
              <h2 className="mt-1.5 text-sm font-semibold text-[#1F2D33]">{c.label}</h2>
            </div>
            <p className="mt-3 pt-3 border-t border-[#CFDDE0] text-xs text-[#4D5E65]">{c.note}</p>
          </Card>
        ))}
      </div>

      {totalCompletedActivity === 0 ? (
        <EmptyState
          icon={BarChart3}
          title="No completed impact records yet"
          description="ReUseHub never displays fabricated numbers. Complete your first item handover, food distribution, or volunteer delivery to see live monthly trends here."
          action={
            <div className="flex flex-wrap gap-3 justify-center">
              <Button onClick={() => onNavigate('marketplace')}>Donate an Item</Button>
              <Button variant="outline" onClick={() => onNavigate('food-rescue')}>Donate Food</Button>
            </div>
          }
        />
      ) : (
        <Card className="p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#1F2D33]">
                Monthly Activity
              </h2>
              <p className="text-xs text-[#4D5E65] mt-1">
                Items transferred, estimated meals distributed, and completed volunteer deliveries by month.
              </p>
            </div>
          </div>

          <div className="space-y-4">
            {metrics.monthlyActivity.map((m) => {
              const total = m.itemsTransferred + m.mealsDistributed + m.volunteerDeliveries;
              const widthPct = Math.max(4, Math.round((total / maxBar) * 100));
              return (
                <div key={m.month} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono text-[#1F2D33] font-medium">{m.month}</span>
                    <span className="text-[#4D5E65] font-mono tabular-nums">
                      {m.itemsTransferred} items · {m.mealsDistributed} est. meals · {m.volunteerDeliveries} deliveries
                    </span>
                  </div>
                  <div className="h-3 rounded-full bg-[#E7F0EF] overflow-hidden">
                    <div
                      className="h-full bg-palette-gradient rounded-full transition-all duration-500"
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}
    </div>
  );
}
