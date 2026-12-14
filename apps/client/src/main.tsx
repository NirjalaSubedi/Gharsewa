import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import NavigationBar from './taker/components/NavigationBar.js';
import HomePage from './taker/pages/HomePage.js';
import SignInPage from './pages/SignInPage.js';
import AdminDashboard from './admin/pages/AdminDashboard.js';
import ProviderDashboard from './providers/ProviderDashboard.js';
import ProviderMessagesPage from './providers/ProviderMessagesPage.js';
import ProviderProfilePage from './providers/ProviderProfilePage.js';
import ProviderIncomePage from './providers/ProviderIncomePage.js';
import ProviderWorkPage from './providers/ProviderWorkPage.js';
import TakerMessagesPage from './taker/pages/TakerMessagesPage.js';
import TakerBookingsPage from './taker/pages/TakerBookingsPage.js';
import TakerFavoritesPage from './taker/pages/TakerFavoritesPage.js';
import TakerProfilePage from './taker/pages/TakerProfilePage.js';
import ProviderBookingPage from './taker/pages/ProviderBookingPage.js';
import ProviderDetailPage from './taker/pages/ProviderDetailPage.js';
import ServicesPage from './taker/pages/ServicesPage.js';

function getStoredRole(): string | null {
  const token = localStorage.getItem('gharsewaToken');
  const payload = token?.split('.')[1];
  if (!payload) return null;

  try {
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const decoded: unknown = JSON.parse(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')));
    if (typeof decoded === 'object' && decoded !== null && 'role' in decoded) {
      return typeof decoded.role === 'string' ? decoded.role : null;
    }
  } catch {
    return null;
  }
  return null;
}

if (window.location.pathname === '/' && getStoredRole() === 'provider') {
  window.history.replaceState(null, '', '/provider/dashboard');
}

function App() {
  if (window.location.pathname === '/signin') {
    return <SignInPage />;
  }

  if (window.location.pathname === '/admin') {
    return <AdminDashboard />;
  }

  if (window.location.pathname === '/provider/profile') {
    return <ProviderProfilePage />;
  }

  if (window.location.pathname === '/provider/messages') {
    return <ProviderMessagesPage />;
  }

  if (window.location.pathname === '/provider/income') {
    return <ProviderIncomePage />;
  }

  if (window.location.pathname === '/provider/work') {
    return <ProviderWorkPage />;
  }

  if (window.location.pathname === '/taker/profile') {
    return (
      <div className="min-h-screen">
        <NavigationBar />
        <TakerProfilePage />
      </div>
    );
  }

  if (window.location.pathname === '/messages') {
    return (
      <div className="min-h-screen">
        <NavigationBar />
        <TakerMessagesPage />
      </div>
    );
  }

  if (window.location.pathname === '/taker/bookings') {
    return (
      <div className="min-h-screen">
        <NavigationBar />
        <TakerBookingsPage />
      </div>
    );
  }

  if (window.location.pathname === '/taker/favorites') {
    return (
      <div className="min-h-screen">
        <NavigationBar />
        <TakerFavoritesPage />
      </div>
    );
  }

  if (window.location.pathname === '/services') {
    return (
      <div className="min-h-screen">
        <NavigationBar />
        <ServicesPage />
      </div>
    );
  }

  const providerDetailMatch = window.location.pathname.match(/^\/providers\/([1-9]\d*)$/);
  const providerBookingMatch = window.location.pathname.match(/^\/providers\/([1-9]\d*)\/book$/);
  if (providerBookingMatch) {
    return (
      <div className="min-h-screen">
        <NavigationBar />
        <ProviderBookingPage providerId={Number(providerBookingMatch[1])} />
      </div>
    );
  }

  if (providerDetailMatch) {
    const isAdmin = getStoredRole() === 'admin';
    return (
      <div className="min-h-screen">
        {isAdmin ? (
          <a
            href="/admin"
            className="block border-b border-slate-200 bg-white px-4 py-4 text-sm font-semibold text-orange-700 hover:text-orange-800"
          >
            Back to admin dashboard
          </a>
        ) : (
          <NavigationBar />
        )}
        <ProviderDetailPage providerId={Number(providerDetailMatch[1])} />
      </div>
    );
  }

  if (window.location.pathname.startsWith('/provider')) {
    return <ProviderDashboard />;
  }

  return (
    <div className="min-h-screen">
      <NavigationBar />
      <HomePage />
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
