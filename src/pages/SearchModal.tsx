import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import type { AppView, DeliveryTask, FoodDonation, Listing } from '../../shared/types.ts';
import { apiRequest, formatCurrency } from '../lib/api.ts';
import { Input, Modal } from '../components/ui/Primitives.tsx';

interface OrgResult {
  id: string;
  name: string;
  category: string;
  city: string;
  serviceArea: string;
}

export function SearchModal({
  open,
  onClose,
  onNavigate,
}: {
  open: boolean;
  onClose: () => void;
  onNavigate: (view: AppView) => void;
}) {
  const [q, setQ] = useState('');
  const [city, setCity] = useState('');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<{
    listings: Listing[];
    foodDonations: FoodDonation[];
    deliveries: DeliveryTask[];
    organizations: OrgResult[];
  }>({ listings: [], foodDonations: [], deliveries: [], organizations: [] });

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await apiRequest<typeof results>('/api/search', {
          query: { q, city },
        });
        setResults(res);
      } catch {
        // Ignore transient search errors
      } finally {
        setLoading(false);
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [open, q, city]);

  const total =
    results.listings.length +
    results.foodDonations.length +
    results.deliveries.length +
    results.organizations.length;

  function go(view: AppView) {
    onClose();
    onNavigate(view);
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Search ReUseHub"
      subtitle="Discover reusable items, surplus food, delivery tasks, and verified organizations."
      maxWidth="max-w-2xl"
    >
      <div className="space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2 relative">
            <Search className="w-4 h-4 text-[#4D5E65] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search items, meals, organizations..."
              className="pl-9"
            />
          </div>
          <Input
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="City filter"
          />
        </div>

        {loading ? (
          <p className="text-sm text-[#4D5E65] py-6 text-center">Searching live records...</p>
        ) : total === 0 ? (
          <p className="text-sm text-[#4D5E65] py-8 text-center">
            No matching results found. Try a broader search term or remove the city filter.
          </p>
        ) : (
          <div className="space-y-5">
            {results.listings.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-[#2E6A56]">Marketplace Items</h3>
                <div className="divide-y divide-[#CFDDE0] border border-[#CFDDE0] rounded-xl">
                  {results.listings.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => go('marketplace')}
                      className="w-full px-4 py-3 text-left flex items-center justify-between hover:bg-[#E7F0EF] cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#1F2D33] truncate">{item.title}</p>
                        <p className="text-xs text-[#4D5E65]">{item.category} · {item.city}</p>
                      </div>
                      <span className="font-mono tabular-nums text-xs text-[#3D6E7E] font-semibold shrink-0 ml-3">
                        {item.listingType === 'free' ? 'Free' : formatCurrency(item.price)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {results.foodDonations.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-[#2E6A56]">Food Rescue</h3>
                <div className="divide-y divide-[#CFDDE0] border border-[#CFDDE0] rounded-xl">
                  {results.foodDonations.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => go('food-rescue')}
                      className="w-full px-4 py-3 text-left flex items-center justify-between hover:bg-[#E7F0EF] cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#1F2D33] truncate">{f.foodName}</p>
                        <p className="text-xs text-[#4D5E65]">{f.category} · {f.city}</p>
                      </div>
                      <span className="font-mono tabular-nums text-xs text-[#3D6E7E] shrink-0 ml-3">
                        ~{f.estimatedServings} servings
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {results.deliveries.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-[#2E6A56]">Open Deliveries</h3>
                <div className="divide-y divide-[#CFDDE0] border border-[#CFDDE0] rounded-xl">
                  {results.deliveries.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => go('deliveries')}
                      className="w-full px-4 py-3 text-left flex items-center justify-between hover:bg-[#E7F0EF] cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#1F2D33] truncate">{d.title}</p>
                        <p className="text-xs text-[#4D5E65]">{d.pickupCity} → {d.dropoffCity}</p>
                      </div>
                      <span className="font-mono tabular-nums text-xs text-[#3D6E7E] shrink-0 ml-3">
                        {d.mode === 'volunteer' ? 'Volunteer' : formatCurrency(d.fee)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {results.organizations.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-[#2E6A56]">Verified Organizations</h3>
                <div className="divide-y divide-[#CFDDE0] border border-[#CFDDE0] rounded-xl">
                  {results.organizations.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => go('organizations')}
                      className="w-full px-4 py-3 text-left hover:bg-[#E7F0EF] cursor-pointer"
                    >
                      <p className="text-sm font-medium text-[#1F2D33]">{o.name}</p>
                      <p className="text-xs text-[#4D5E65]">{o.category} · {o.city}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
