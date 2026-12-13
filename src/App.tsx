import React, { useEffect, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { StoreProvider } from './context/StoreContext';
import { ToastProvider } from './context/ToastContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { LandingPage } from './pages/LandingPage';
import { AuthPage } from './pages/AuthPages';
import { PricingPage } from './pages/PricingPage';
import { RestaurantsPage, SingleRestaurantPage } from './pages/RestaurantsPage';
import { CustomerDashboard } from './pages/CustomerDashboard';
import { BookingFlowPage } from './pages/BookingFlowPage';
import { RestaurantDashboard } from './pages/RestaurantDashboard';
import { AdminPanel } from './pages/AdminPanel';
import { AboutPage, ContactPage } from './pages/InfoPages';

const MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

function getNormalizedHash(): string {
  const raw = window.location.hash;
  if (!raw || raw === '#' || raw === '') return '#/';
  return raw.startsWith('#/') ? raw : `#/${raw.replace(/^#/, '')}`;
}

function RouterView() {
  const [hash, setHash] = useState<string>(getNormalizedHash);

  useEffect(() => {
    const onHashChange = () => {
      setHash(getNormalizedHash());
      window.scrollTo({ top: 0, behavior: 'auto' });
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = (nextHash: string) => {
    const normalized = nextHash.startsWith('#') ? nextHash : `#${nextHash}`;
    if (window.location.hash !== normalized) {
      window.location.hash = normalized;
    } else {
      setHash(normalized);
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  const [pathPart, queryPart] = hash.split('?');
  const params = new URLSearchParams(queryPart || '');

  const renderPage = () => {
    if (pathPart === '#/' || pathPart === '') {
      return <LandingPage navigate={navigate} />;
    }
    if (pathPart === '#/login') {
      return <AuthPage mode="login" navigate={navigate} />;
    }
    if (pathPart === '#/signup') {
      const roleParam = params.get('role');
      return (
        <AuthPage
          mode="signup"
          initialRole={roleParam === 'restaurant' ? 'restaurant' : 'customer'}
          navigate={navigate}
        />
      );
    }
    if (pathPart === '#/pricing') {
      return <PricingPage navigate={navigate} />;
    }
    if (pathPart === '#/restaurants') {
      return <RestaurantsPage navigate={navigate} />;
    }
    if (pathPart.startsWith('#/restaurant/')) {
      const id = pathPart.replace('#/restaurant/', '');
      return <SingleRestaurantPage restaurantId={id} navigate={navigate} />;
    }
    if (pathPart === '#/restaurant') {
      return <RestaurantDashboard navigate={navigate} />;
    }
    if (pathPart === '#/customer') {
      return <CustomerDashboard navigate={navigate} />;
    }
    if (pathPart.startsWith('#/customer/book/')) {
      const restId = pathPart.replace('#/customer/book/', '');
      const bookingId = params.get('bookingId') || undefined;
      return (
        <BookingFlowPage
          restaurantId={restId}
          bookingIdParam={bookingId}
          navigate={navigate}
        />
      );
    }
    if (pathPart === '#/ad-bs') {
      return <AdminPanel navigate={navigate} />;
    }
    if (pathPart === '#/about') {
      return <AboutPage navigate={navigate} />;
    }
    if (pathPart === '#/contact') {
      return <ContactPage />;
    }
    return <LandingPage navigate={navigate} />;
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#1A1A1A]">
      <Navbar currentRoute={pathPart} navigate={navigate} />
      <div className="flex-1">{renderPage()}</div>
      <Footer navigate={navigate} />
    </div>
  );
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-white p-6">
          <div className="max-w-md w-full rounded-2xl border border-[#E5E7EB] p-6 text-center space-y-4">
            <h1 className="font-display font-bold text-xl text-[#1A1A1A]">
              Something went wrong
            </h1>
            <p className="text-sm text-[#6B7280]">
              Please reload the page to continue using WaitZero.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[48px] px-6 rounded-xl bg-[#0B7A45] text-white text-sm font-semibold"
            >
              Reload App
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  return (
    <AppErrorBoundary>
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      <APIProvider
        apiKey={MAPS_API_KEY}
        language="en"
        region="PK"
        libraries={['places', 'marker', 'routes']}
      >
        <ToastProvider>
          <StoreProvider>
            <RouterView />
          </StoreProvider>
        </ToastProvider>
      </APIProvider>
    </AppErrorBoundary>
  );
}
