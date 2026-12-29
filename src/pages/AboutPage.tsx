import { useEffect, useState } from 'react';
import { STATIC_MEDIA, type AppView } from '../../shared/types.ts';
import { apiRequest } from '../lib/api.ts';
import { Button, Card, ImageWithFallback, StatusText } from '../components/ui/Primitives.tsx';

export function AboutPage({ onNavigate }: { onNavigate: (view: AppView) => void }) {
  const [partners, setPartners] = useState<
    { id: string; name: string; category: string; city: string; serviceArea: string; description: string }[]
  >([]);

  useEffect(() => {
    apiRequest<{ partners: typeof partners }>('/api/impact')
      .then((res) => setPartners(res.partners))
      .catch(() => {});
  }, []);

  return (
    <div className="max-w-[1040px] mx-auto px-5 py-12 space-y-12">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch border-b border-[#CFDDE0] pb-10">
        <div className="lg:col-span-7 flex flex-col justify-center space-y-4">
          <p className="text-xs font-medium text-[#8A3F36]">Your extra could be someone&apos;s everything.</p>
          <h1 className="font-display text-4xl font-semibold text-[#3D6E7E] leading-tight [text-wrap:balance]">
            You don&apos;t have to be rich to make someone&apos;s life richer.
          </h1>
          <p className="text-base text-[#4D5E65] leading-relaxed">
            ReUseHub is a community-driven sustainability platform connecting households, restaurants,
            students, volunteers, NGOs, shelters, and community kitchens. We focus on empathy over
            pity: reducing food and material waste, expanding dignified access to essentials, and
            strengthening local generosity.
          </p>
        </div>
        <div className="lg:col-span-5 rounded-2xl overflow-hidden border border-[#CFDDE0] min-h-[260px]">
          <ImageWithFallback
            src={STATIC_MEDIA.empathyGivingCompassionHands}
            alt="Smiling Indian woman volunteer gently handing fresh groceries and a warm meal to an elderly Indian neighbor at his doorstep"
            fallbackTitle="ReUseHub Community"
            className="w-full h-full object-cover"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="overflow-hidden">
          <div className="h-44 border-b border-[#CFDDE0]">
            <ImageWithFallback src={STATIC_MEDIA.docDonorClothing} alt="Smiling Indian volunteers sorting folded clothes and meal boxes together" className="w-full h-full object-cover" />
          </div>
          <div className="p-5 space-y-1.5">
            <h2 className="font-display text-lg font-semibold text-[#1F2D33]">Reuse first</h2>
            <p className="text-sm text-[#4D5E65]">
              Clothing, textbooks, electronics, furniture, and household kits find a second life
              through free donations or affordable neighborhood exchange.
            </p>
          </div>
        </Card>
        <Card className="overflow-hidden">
          <div className="h-44 border-b border-[#CFDDE0]">
            <ImageWithFallback src={STATIC_MEDIA.docRestaurantRescue} alt="Indian volunteers and cook packing fresh surplus meal boxes and vegetables" className="w-full h-full object-cover" />
          </div>
          <div className="p-5 space-y-1.5">
            <h2 className="font-display text-lg font-semibold text-[#1F2D33]">Food dignity</h2>
            <p className="text-sm text-[#4D5E65]">
              Commercial kitchens and households share untouched surplus food with transparent
              allergen labels, prep timestamps, and strict pickup deadlines.
            </p>
          </div>
        </Card>
        <Card className="overflow-hidden">
          <div className="h-44 border-b border-[#CFDDE0]">
            <ImageWithFallback src={STATIC_MEDIA.docVolunteerCargoBike} alt="Indian volunteer handing fresh groceries and a warm meal box at a neighbor's doorstep" className="w-full h-full object-cover" />
          </div>
          <div className="p-5 space-y-1.5">
            <h2 className="font-display text-lg font-semibold text-[#1F2D33]">Shared logistics</h2>
            <p className="text-sm text-[#4D5E65]">
              Volunteer riders and local delivery partners bridge the gap between kitchens, donors,
              shelters, and families who lack transportation.
            </p>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <Card className="p-6 space-y-3">
          <h2 className="font-display text-xl font-semibold text-[#1F2D33]">Who ReUseHub serves</h2>
          <ul className="space-y-1.5 text-sm text-[#4D5E65]">
            <li>· People experiencing homelessness and housing insecurity</li>
            <li>· Low-income families and individuals seeking essentials</li>
            <li>· Students looking for affordable books, electronics, and furnishings</li>
            <li>· NGOs, shelters, and community kitchens</li>
            <li>· Restaurants, hotels, cafes, bakeries, and food businesses</li>
            <li>· Households, volunteers, and sustainability advocates</li>
          </ul>
        </Card>

        <Card className="p-6 space-y-3">
          <h2 className="font-display text-xl font-semibold text-[#1F2D33]">Safety & transparency</h2>
          <ul className="space-y-1.5 text-sm text-[#4D5E65]">
            <li>· Only fresh, untouched surplus food is permitted on Food Rescue</li>
            <li>· Allergen, preparation time, and storage fields are required</li>
            <li>· ReUseHub does not independently certify food safety</li>
            <li>· Contact addresses remain private until acceptance or reservation</li>
            <li>· Paid delivery listings show fees transparently (no online checkout active yet)</li>
            <li>· Real database-backed metrics power every counter on the platform</li>
          </ul>
        </Card>
      </div>

      <div className="space-y-4">
        <h2 className="font-display text-2xl font-semibold text-[#1F2D33]">Verified Partner Organizations</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {partners.map((p) => (
            <Card key={p.id} className="p-5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-[#2E6A56] font-medium">{p.category} · {p.city}</p>
                <StatusText status="approved" />
              </div>
              <p className="font-display text-lg font-semibold text-[#1F2D33]">{p.name}</p>
              <p className="text-sm text-[#4D5E65]">{p.description}</p>
              <p className="text-xs text-[#4D5E65] pt-2 border-t border-[#CFDDE0]">Service area: {p.serviceArea}</p>
            </Card>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <Button onClick={() => onNavigate('marketplace')}>Explore Marketplace</Button>
        <Button variant="secondary" onClick={() => onNavigate('food-rescue')}>Explore Food Rescue</Button>
        <Button variant="outline" onClick={() => onNavigate('organizations')}>Partner With Us</Button>
      </div>
    </div>
  );
}
