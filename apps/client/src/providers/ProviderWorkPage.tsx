import { useEffect, useState } from 'react';
import ProviderHeader from './ProviderHeader.js';
import ProviderTasks from './ProviderTasks.js';
import { fetchProviderBookings, fetchProviderProfile, ProviderApiError } from './api.js';
import type { ProviderBooking, ProviderProfile } from './types.js';

export default function ProviderWorkPage() {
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

    async function loadWork() {
      try {
        const providerProfile = await fetchProviderProfile(validatedToken);
        if (!active) return;
        if (providerProfile.role !== 'provider') {
          window.location.replace(providerProfile.role === 'admin' ? '/admin' : '/');
          return;
        }

        setToken(validatedToken);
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
        setError(failure instanceof Error ? failure.message : 'Unable to load your work.');
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadWork();
    return () => {
      active = false;
    };
  }, []);

  async function refreshBookings() {
    setBookings(await fetchProviderBookings(token));
  }

  function signOut() {
    localStorage.removeItem('gharsewaToken');
    window.location.replace('/signin');
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 text-slate-600">
        Loading your work...
      </main>
    );
  }

  if (!profile) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16">
        <div className="card p-6 text-center">
          <h1 className="text-xl font-bold text-slate-900">Unable to open your work</h1>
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

  return (
    <main className="min-h-screen bg-slate-50">
      <ProviderHeader profile={profile} onSignOut={signOut} />
      <div className="mx-auto max-w-7xl space-y-4 px-4 py-6 sm:px-6 lg:px-8">
        {error && (
          <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
            {error}
          </p>
        )}
        {profile.verification_status === 'approved' ? (
          <ProviderTasks
            token={token}
            bookings={bookings}
            onRefresh={refreshBookings}
            title="All work"
          />
        ) : (
          <section className="card p-6">
            <h1 className="font-bold text-slate-900">All work</h1>
            <p className="mt-2 text-sm text-slate-600">
              Work history will be available after an administrator approves your provider verification.
            </p>
          </section>
        )}
      </div>
    </main>
  );
}
