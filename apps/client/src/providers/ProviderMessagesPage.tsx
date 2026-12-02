import { useEffect, useState } from 'react';
import { MessageCircle } from 'lucide-react';
import ProviderChat from './ProviderChat.js';
import ProviderHeader from './ProviderHeader.js';
import { fetchProviderBookings, fetchProviderProfile, ProviderApiError } from './api.js';
import type { ProviderBooking, ProviderProfile } from './types.js';

export default function ProviderMessagesPage() {
  const [token, setToken] = useState('');
  const [profile, setProfile] = useState<ProviderProfile | null>(null);
  const [bookings, setBookings] = useState<ProviderBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const accessToken = localStorage.getItem('gharsewaToken');
    if (!accessToken) {
      window.location.replace('/signin');
      return;
    }

    const validatedToken = accessToken;
    let active = true;
    setToken(validatedToken);

    async function loadMessagesPage() {
      try {
        const providerProfile = await fetchProviderProfile(validatedToken);
        if (!active) return;
        if (providerProfile.role !== 'provider') {
          window.location.replace(providerProfile.role === 'admin' ? '/admin' : '/');
          return;
        }

        setProfile(providerProfile);
        if (providerProfile.verification_status === 'approved') {
          setBookings(await fetchProviderBookings(validatedToken));
        }
      } catch (failure) {
        if (!active) return;
        if (failure instanceof ProviderApiError && failure.status === 401) {
          localStorage.removeItem('gharsewaToken');
          window.location.replace('/signin');
          return;
        }
        if (failure instanceof ProviderApiError && failure.status === 403) {
          window.location.replace('/');
          return;
        }
        setError(failure instanceof Error ? failure.message : 'Unable to load provider messages.');
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadMessagesPage();
    return () => {
      active = false;
    };
  }, []);

  function signOut() {
    localStorage.removeItem('gharsewaToken');
    window.location.replace('/signin');
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 text-slate-600">
        Loading provider messages...
      </main>
    );
  }

  if (!profile) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16">
        <div className="card p-6 text-center">
          <h1 className="text-xl font-bold text-slate-900">Unable to open messages</h1>
          <p role="alert" className="mt-3 text-sm text-red-600">
            {error || 'Provider profile not found.'}
          </p>
          <button
            type="button"
            onClick={signOut}
            className="mt-5 rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700"
          >
            Back to sign in
          </button>
        </div>
      </main>
    );
  }

  const approved = profile.verification_status === 'approved';

  return (
    <main className="min-h-screen bg-slate-50">
      <ProviderHeader token={token} profile={profile} onSignOut={signOut} />
      <div className="mx-auto max-w-7xl space-y-4 px-4 py-6 sm:px-6 lg:px-8">
        {error && (
          <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
            {error}
          </p>
        )}
        {approved ? (
          <ProviderChat token={token} providerId={profile.id} bookings={bookings} />
        ) : (
          <section className="card p-6">
            <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900">
              <MessageCircle size={20} aria-hidden="true" className="text-orange-600" />
              Customer messages
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Messages will be available after an administrator approves your provider verification.
            </p>
          </section>
        )}
      </div>
    </main>
  );
}
