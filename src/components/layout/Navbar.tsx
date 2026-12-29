import { useState, useRef, useEffect } from 'react';
import {
  Bell,
  ChevronDown,
  Gift,
  HandHeart,
  HeartHandshake,
  Leaf,
  LogOut,
  Menu,
  Search,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import type { AppView, UserRole } from '../../../shared/types.ts';
import { useAuth } from '../../context/AuthContext.tsx';

export function Navbar({
  view,
  onNavigate,
  onOpenSearch,
  onOpenAuth,
  onGoContact,
}: {
  view: AppView;
  onNavigate: (next: AppView) => void;
  onOpenSearch: () => void;
  onOpenAuth: (role?: Exclude<UserRole, 'admin'>, mode?: 'login' | 'register') => void;
  onGoContact: () => void;
}) {
  const { user, unreadNotifications, logout, hasRole } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [loginMenuOpen, setLoginMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const loginRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
      if (loginRef.current && !loginRef.current.contains(e.target as Node)) {
        setLoginMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const navItems: { id: AppView | 'contact'; label: string }[] = [
    { id: 'home', label: 'Home' },
    { id: 'marketplace', label: 'Explore Donations' },
    { id: 'food-rescue', label: 'Food Rescue' },
    { id: 'about', label: 'About Us' },
    { id: 'contact', label: 'Contact' },
  ];

  const handleNav = (id: AppView | 'contact') => {
    setMobileOpen(false);
    setMenuOpen(false);
    setLoginMenuOpen(false);
    if (id === 'contact') {
      onGoContact();
    } else {
      onNavigate(id);
    }
  };

  const handleRoleLogin = (role?: Exclude<UserRole, 'admin'>, mode: 'login' | 'register' = 'login') => {
    setMobileOpen(false);
    setLoginMenuOpen(false);
    onOpenAuth(role, mode);
  };

  return (
    <header className="sticky top-0 z-40 bg-[#F4F8F7]/92 backdrop-blur-md border-b border-[#CFDDE0]">
      <div
        className="h-[3px] w-full bg-palette-gradient"
        aria-hidden="true"
      />
      <div className="max-w-[1240px] mx-auto px-5 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Clean ReUseHub Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="inline-flex items-center gap-2 font-display text-xl font-semibold tracking-tight text-[#2E5663] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span className="w-8 h-8 rounded-xl bg-[#6398A9] text-[#F9B95C] flex items-center justify-center shrink-0">
            <Leaf className="w-4 h-4" />
          </span>
          <span>ReUseHub</span>
        </button>

        {/* Zone 2: 5 concise single-line nav links */}
        <nav className="hidden lg:flex items-center gap-7" aria-label="Main navigation">
          {navItems.map((item) => {
            const active = item.id !== 'contact' && view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1 border-b-2 ${
                  active
                    ? 'text-[#3D6E7E] border-[#F9B95C]'
                    : 'text-[#4D5E65] border-transparent hover:text-[#3D6E7E] hover:border-[#2E6A56]/50'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Accessible Login Dropdown or Account Menu */}
        <div className="flex items-center gap-2 shrink-0">
          {!user ? (
            <div className="relative hidden sm:block" ref={loginRef}>
              <button
                type="button"
                onClick={() => setLoginMenuOpen((v) => !v)}
                aria-expanded={loginMenuOpen}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#3D6E7E] rounded-xl hover:bg-[#2E5663] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Sign In</span>
                <ChevronDown className={`w-4 h-4 transition-transform ${loginMenuOpen ? 'rotate-180' : ''}`} />
              </button>
              {loginMenuOpen && (
                <div className="absolute right-0 mt-2 w-72 bg-white border border-[#CFDDE0] rounded-2xl p-2 shadow-[0_20px_44px_-16px_rgba(61,110,126,0.28)] z-50 space-y-1">
                  <p className="px-3 pt-2 pb-1 text-xs font-medium text-[#4D5E65]">Choose your role to continue</p>
                  <button
                    type="button"
                    onClick={() => handleRoleLogin('donor', 'login')}
                    className="w-full px-3 py-2.5 text-left rounded-xl hover:bg-[#F4F8F7] flex items-center gap-3 cursor-pointer transition-colors"
                  >
                    <span className="w-8 h-8 rounded-lg bg-[#FFF3DD] text-[#8A3F36] flex items-center justify-center shrink-0">
                      <Gift className="w-4 h-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-[#1F2D33]">Donor Login</span>
                      <span className="block text-xs text-[#4D5E65]">Share items & surplus food</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRoleLogin('recipient', 'login')}
                    className="w-full px-3 py-2.5 text-left rounded-xl hover:bg-[#F4F8F7] flex items-center gap-3 cursor-pointer transition-colors"
                  >
                    <span className="w-8 h-8 rounded-lg bg-[#E6F3EE] text-[#3D6E7E] flex items-center justify-center shrink-0">
                      <HandHeart className="w-4 h-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-[#1F2D33]">Receiver Login</span>
                      <span className="block text-xs text-[#4D5E65]">Find essentials you need</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRoleLogin('volunteer', 'login')}
                    className="w-full px-3 py-2.5 text-left rounded-xl hover:bg-[#F4F8F7] flex items-center gap-3 cursor-pointer transition-colors"
                  >
                    <span className="w-8 h-8 rounded-lg bg-[#E6F3EE] text-[#2E6A56] flex items-center justify-center shrink-0">
                      <HeartHandshake className="w-4 h-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-[#1F2D33]">Volunteer Login</span>
                      <span className="block text-xs text-[#4D5E65]">Deliver & help locally</span>
                    </span>
                  </button>
                  <div className="my-1 border-t border-[#CFDDE0]" />
                  <button
                    type="button"
                    onClick={() => handleRoleLogin(undefined, 'register')}
                    className="w-full px-3 py-2 text-center text-xs font-semibold text-[#3D6E7E] bg-[#F4F8F7] hover:bg-[#E6F3EE] rounded-lg cursor-pointer transition-colors"
                  >
                    NGO, Food Business or General Register
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="relative hidden sm:block" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#3D6E7E] rounded-xl hover:bg-[#2E5663] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="max-w-[140px] truncate">{user.fullName.split(' ')[0]}</span>
                {unreadNotifications > 0 && (
                  <span className="text-xs font-mono tabular-nums bg-[#F9B95C] text-[#1F2D33] font-semibold px-1.5 py-0.5 rounded">
                    {unreadNotifications}
                  </span>
                )}
              </button>
              {menuOpen && (
                <div className="absolute right-0 mt-2 w-64 bg-white border border-[#CFDDE0] rounded-2xl py-1.5 shadow-[0_20px_44px_-16px_rgba(61,110,126,0.28)] z-50">
                  <div className="px-4 py-2.5 border-b border-[#CFDDE0]">
                    <p className="text-sm font-semibold text-[#1F2D33] truncate">{user.fullName}</p>
                    <p className="text-xs text-[#4D5E65] truncate">{user.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenSearch();
                    }}
                    className="w-full px-4 py-2 text-left text-sm text-[#1F2D33] hover:bg-[#F4F8F7] flex items-center gap-2.5 cursor-pointer"
                  >
                    <Search className="w-4 h-4 text-[#4D5E65]" />
                    Search platform
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNav('deliveries')}
                    className="w-full px-4 py-2 text-left text-sm text-[#1F2D33] hover:bg-[#F4F8F7] flex items-center gap-2.5 cursor-pointer"
                  >
                    <HeartHandshake className="w-4 h-4 text-[#4D5E65]" />
                    Deliveries & Volunteering
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNav('organizations')}
                    className="w-full px-4 py-2 text-left text-sm text-[#1F2D33] hover:bg-[#F4F8F7] flex items-center gap-2.5 cursor-pointer"
                  >
                    <Leaf className="w-4 h-4 text-[#4D5E65]" />
                    NGO Portal
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNav('impact')}
                    className="w-full px-4 py-2 text-left text-sm text-[#1F2D33] hover:bg-[#F4F8F7] flex items-center gap-2.5 cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4 text-[#4D5E65]" />
                    Impact Dashboard
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNav('profile')}
                    className="w-full px-4 py-2 text-left text-sm text-[#1F2D33] hover:bg-[#F4F8F7] flex items-center gap-2.5 cursor-pointer"
                  >
                    <User className="w-4 h-4 text-[#4D5E65]" />
                    Profile & activity
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNav('notifications')}
                    className="w-full px-4 py-2 text-left text-sm text-[#1F2D33] hover:bg-[#F4F8F7] flex items-center justify-between cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <Bell className="w-4 h-4 text-[#4D5E65]" />
                      Notifications
                    </span>
                    {unreadNotifications > 0 && (
                      <span className="text-xs font-mono tabular-nums text-[#3D6E7E] font-semibold">
                        {unreadNotifications}
                      </span>
                    )}
                  </button>
                  {hasRole('admin') && (
                    <button
                      type="button"
                      onClick={() => handleNav('admin')}
                      className="w-full px-4 py-2 text-left text-sm text-[#3D6E7E] font-semibold hover:bg-[#E6F3EE] flex items-center gap-2.5 cursor-pointer"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      Admin Dashboard
                    </button>
                  )}
                  <div className="my-1 border-t border-[#CFDDE0]" />
                  <button
                    type="button"
                    onClick={async () => {
                      setMenuOpen(false);
                      await logout();
                      onNavigate('home');
                    }}
                    className="w-full px-4 py-2 text-left text-sm text-[#9B2C2C] hover:bg-[#FDECEC] flex items-center gap-2.5 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="lg:hidden p-2 rounded-xl text-[#1F2D33] hover:bg-[#E7F0EF] cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="lg:hidden bg-white border-t border-[#CFDDE0] px-5 py-4 space-y-1 shadow-lg">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              className={`block w-full text-left px-3 py-2.5 rounded-xl text-sm font-medium cursor-pointer ${
                item.id !== 'contact' && view === item.id
                  ? 'bg-[#E6F3EE] text-[#3D6E7E]'
                  : 'text-[#1F2D33] hover:bg-[#F4F8F7]'
              }`}
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleNav('deliveries')}
            className="block w-full text-left px-3 py-2.5 rounded-xl text-sm font-medium text-[#1F2D33] hover:bg-[#F4F8F7] cursor-pointer"
          >
            Deliveries
          </button>
          <button
            type="button"
            onClick={() => handleNav('organizations')}
            className="block w-full text-left px-3 py-2.5 rounded-xl text-sm font-medium text-[#1F2D33] hover:bg-[#F4F8F7] cursor-pointer"
          >
            NGO Portal
          </button>
          <button
            type="button"
            onClick={() => handleNav('impact')}
            className="block w-full text-left px-3 py-2.5 rounded-xl text-sm font-medium text-[#1F2D33] hover:bg-[#F4F8F7] cursor-pointer"
          >
            Impact Dashboard
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onOpenSearch();
            }}
            className="block w-full text-left px-3 py-2.5 rounded-xl text-sm font-medium text-[#1F2D33] hover:bg-[#F4F8F7] cursor-pointer"
          >
            Search platform
          </button>

          <div className="pt-3 mt-2 border-t border-[#CFDDE0] space-y-2">
            {!user ? (
              <>
                <p className="px-3 text-xs font-medium text-[#4D5E65]">Login / Register as</p>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => handleRoleLogin('donor', 'login')}
                    className="px-2 py-2.5 text-xs font-semibold text-[#1F2D33] bg-[#F9B95C] rounded-xl cursor-pointer"
                  >
                    Donor
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRoleLogin('recipient', 'login')}
                    className="px-2 py-2.5 text-xs font-semibold text-white bg-[#3D6E7E] rounded-xl cursor-pointer"
                  >
                    Receiver
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRoleLogin('volunteer', 'login')}
                    className="px-2 py-2.5 text-xs font-semibold text-white bg-[#2E6A56] rounded-xl cursor-pointer"
                  >
                    Volunteer
                  </button>
                </div>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => handleNav('profile')}
                  className="block w-full text-left px-3 py-2.5 rounded-xl text-sm text-[#1F2D33] hover:bg-[#F4F8F7] cursor-pointer"
                >
                  Profile ({user.fullName})
                </button>
                <button
                  type="button"
                  onClick={() => handleNav('notifications')}
                  className="block w-full text-left px-3 py-2.5 rounded-xl text-sm text-[#1F2D33] hover:bg-[#F4F8F7] cursor-pointer"
                >
                  Notifications {unreadNotifications > 0 ? `(${unreadNotifications})` : ''}
                </button>
                {hasRole('admin') && (
                  <button
                    type="button"
                    onClick={() => handleNav('admin')}
                    className="block w-full text-left px-3 py-2.5 rounded-xl text-sm font-semibold text-[#3D6E7E] hover:bg-[#E6F3EE] cursor-pointer"
                  >
                    Admin Dashboard
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    setMobileOpen(false);
                    await logout();
                    onNavigate('home');
                  }}
                  className="block w-full text-left px-3 py-2.5 rounded-xl text-sm text-[#9B2C2C] hover:bg-[#FDECEC] cursor-pointer"
                >
                  Sign out
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
