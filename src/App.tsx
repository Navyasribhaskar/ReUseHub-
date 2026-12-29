import { useCallback, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import type { AppView, UserRole } from '../shared/types.ts';
import { AuthProvider } from './context/AuthContext.tsx';
import { Navbar } from './components/layout/Navbar.tsx';
import { Footer } from './components/layout/Footer.tsx';
import { ToastHost, type ToastItem } from './components/ui/Primitives.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { MarketplacePage } from './pages/MarketplacePage.tsx';
import { FoodRescuePage } from './pages/FoodRescuePage.tsx';
import { DeliveryPage } from './pages/DeliveryPage.tsx';
import { OrganizationPortalPage } from './pages/OrganizationPortalPage.tsx';
import { ImpactPage } from './pages/ImpactPage.tsx';
import { AboutPage } from './pages/AboutPage.tsx';
import { AuthPage } from './pages/AuthPage.tsx';
import { ProfilePage } from './pages/ProfilePage.tsx';
import { NotificationsPage } from './pages/NotificationsPage.tsx';
import { AdminDashboardPage } from './pages/AdminDashboardPage.tsx';
import { SearchModal } from './pages/SearchModal.tsx';

function AppShell() {
  const [view, setView] = useState<AppView>('home');
  const [intent, setIntent] = useState<string | undefined>(undefined);
  const [authPreset, setAuthPreset] = useState<{
    role?: Exclude<UserRole, 'admin'>;
    mode?: 'login' | 'register';
  }>({});
  const [searchOpen, setSearchOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = useCallback((message: string, tone: 'success' | 'error' | 'info' = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const navigate = useCallback((next: AppView) => {
    setView(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const quickAction = useCallback((next: AppView, actionIntent?: string) => {
    setIntent(actionIntent);
    setView(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const openAuth = useCallback(
    (role?: Exclude<UserRole, 'admin'>, mode: 'login' | 'register' = 'login') => {
      setAuthPreset({ role, mode });
      setView('auth');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [],
  );

  const goContact = useCallback(() => {
    const scrollToContact = () => {
      const el = document.getElementById('contact');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    if (view !== 'home') {
      setView('home');
      setTimeout(scrollToContact, 120);
    } else {
      scrollToContact();
    }
  }, [view]);

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F8F7] text-[#1F2D33]">
      <Navbar
        view={view}
        onNavigate={navigate}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenAuth={openAuth}
        onGoContact={goContact}
      />

      <main className="flex-1">
        <AnimatePresence mode="wait">
          <motion.div
            key={view}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          >
            {view === 'home' && (
              <HomePage
                onNavigate={navigate}
                onQuickAction={quickAction}
                onOpenAuth={openAuth}
                onToast={pushToast}
              />
            )}
            {view === 'marketplace' && (
              <MarketplacePage
                onNavigate={navigate}
                onToast={pushToast}
                initialIntent={intent}
                onClearIntent={() => setIntent(undefined)}
              />
            )}
            {view === 'food-rescue' && (
              <FoodRescuePage
                onNavigate={navigate}
                onToast={pushToast}
                initialIntent={intent}
                onClearIntent={() => setIntent(undefined)}
              />
            )}
            {view === 'deliveries' && <DeliveryPage onNavigate={navigate} onToast={pushToast} />}
            {view === 'organizations' && (
              <OrganizationPortalPage onNavigate={navigate} onToast={pushToast} />
            )}
            {view === 'impact' && <ImpactPage onNavigate={navigate} />}
            {view === 'about' && <AboutPage onNavigate={navigate} />}
            {view === 'auth' && (
              <AuthPage
                onNavigate={navigate}
                onToast={pushToast}
                initialRole={authPreset.role}
                initialMode={authPreset.mode}
              />
            )}
            {view === 'profile' && <ProfilePage onNavigate={navigate} onToast={pushToast} />}
            {view === 'notifications' && (
              <NotificationsPage onNavigate={navigate} onToast={pushToast} />
            )}
            {view === 'admin' && <AdminDashboardPage onNavigate={navigate} onToast={pushToast} />}
          </motion.div>
        </AnimatePresence>
      </main>

      <Footer
        onNavigate={navigate}
        onOpenSearch={() => setSearchOpen(true)}
        onGoContact={goContact}
      />

      <SearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onNavigate={navigate}
      />

      <ToastHost
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <AppShell />
      </AuthProvider>
    </MotionConfig>
  );
}
