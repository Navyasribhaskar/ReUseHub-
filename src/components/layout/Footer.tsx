import { Leaf } from 'lucide-react';
import type { AppView } from '../../../shared/types.ts';

export function Footer({
  onNavigate,
  onOpenSearch,
  onGoContact,
}: {
  onNavigate: (view: AppView) => void;
  onOpenSearch: () => void;
  onGoContact: () => void;
}) {
  return (
    <footer className="bg-[#2E5663] text-[#F4F8F7] mt-24 overflow-hidden">
      <div
        className="h-1 w-full bg-palette-gradient"
        aria-hidden="true"
      />
      <div className="max-w-[1240px] mx-auto px-5 py-16">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
          <div className="md:col-span-5 space-y-4">
            <div className="inline-flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-[#96C7B3] text-[#1F2D33] flex items-center justify-center">
                <Leaf className="w-5 h-5" />
              </span>
              <h2 className="font-display text-2xl font-semibold text-white">ReUseHub</h2>
            </div>
            <p className="text-sm text-[#E6F3EE] max-w-sm leading-relaxed">
              Lighten someone&apos;s world with what you can share. Connecting generous households,
              restaurants, volunteers, and verified shelters so every neighbor can thrive with
              dignity.
            </p>
            <p className="text-xs text-[#B8D7CA] leading-relaxed max-w-sm pt-1">
              Community notice: ReUseHub does not independently certify food safety. Donors and
              recipients remain responsible for safe handling, storage, and allergen checks.
            </p>
          </div>

          <div className="md:col-span-2 space-y-3">
            <h3 className="text-xs font-semibold tracking-wide text-[#F9B95C]">Explore</h3>
            <ul className="space-y-2.5 text-sm text-[#E6F3EE]">
              <li><button type="button" onClick={() => onNavigate('marketplace')} className="hover:text-white cursor-pointer">Explore Donations</button></li>
              <li><button type="button" onClick={() => onNavigate('food-rescue')} className="hover:text-white cursor-pointer">Food Rescue</button></li>
              <li><button type="button" onClick={() => onNavigate('deliveries')} className="hover:text-white cursor-pointer">Volunteer Runs</button></li>
              <li><button type="button" onClick={() => onNavigate('organizations')} className="hover:text-white cursor-pointer">NGO Portal</button></li>
            </ul>
          </div>

          <div className="md:col-span-2 space-y-3">
            <h3 className="text-xs font-semibold tracking-wide text-[#F9B95C]">Community</h3>
            <ul className="space-y-2.5 text-sm text-[#E6F3EE]">
              <li><button type="button" onClick={() => onNavigate('impact')} className="hover:text-white cursor-pointer">Impact Dashboard</button></li>
              <li><button type="button" onClick={() => onNavigate('about')} className="hover:text-white cursor-pointer">About Us</button></li>
              <li><button type="button" onClick={onOpenSearch} className="hover:text-white cursor-pointer">Search Platform</button></li>
              <li><button type="button" onClick={onGoContact} className="hover:text-white cursor-pointer">Contact Us</button></li>
            </ul>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h3 className="text-xs font-semibold tracking-wide text-[#F9B95C]">Connect</h3>
            <p className="text-sm text-white font-medium">community@reusehub.org</p>
            <p className="text-xs text-[#B8D7CA] leading-relaxed">
              Organization verification, neighborhood drop-off hubs, restaurant rescue onboarding,
              and community support.
            </p>
          </div>
        </div>

        <div className="mt-14 pt-6 border-t border-white/15 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[#B8D7CA]">
          <span>© {new Date().getFullYear()} ReUseHub. Nothing useful should go to waste.</span>
          <span>Live community statistics powered by real completed records.</span>
        </div>
      </div>
    </footer>
  );
}
