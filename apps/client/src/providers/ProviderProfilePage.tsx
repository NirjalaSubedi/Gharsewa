import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import {
  fetchProviderProfile,
  ProviderApiError,
  setProviderAvailability
} from './api.js';
import ProviderHeader from './ProviderHeader.js';
import ProviderProfile from './ProviderProfile.js';
import type { ProviderProfile as ProviderProfileData } from './types.js';

export default function ProviderProfilePage() {
  const [token, setToken] = useState('');
  const [profile, setProfile] = useState<ProviderProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [availabilityBusy, setAvailabilityBusy] = useState(false);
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

    async function loadProfile() {
      try {
        const providerProfile = await fetchProviderProfile(validatedToken);
        if (!active) return;
        if (providerProfile.role !== 'provider') {
          window.location.replace(providerProfile.role === 'admin' ? '/admin' : '/');
          return;
        }
        setProfile(providerProfile);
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
        setError(failure instanceof Error ? failure.message : 'Unable to load provider profile.');
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadProfile();
    return () => {
      active = false;
    };
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!token) return;
    const updatedProfile = await fetchProviderProfile(token);
    setProfile(updatedProfile);
  }, [token]);

  async function handleAvailabilityChange(available: boolean) {
    if (!token || !profile) return;
    setAvailabilityBusy(true);
    setError('');
    try {
      const isAvailable = await setProviderAvailability(token, available);
      setProfile((current) => (current ? { ...current, is_available: isAvailable } : current));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to update availability.');
    } finally {
      setAvailabilityBusy(false);
    }
  }

  function signOut() {
    localStorage.removeItem('gharsewaToken');
    window.location.replace('/signin');
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 text-slate-600">
        Loading provider profile...
      </main>
    );
  }

  if (!profile) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16">
        <div className="card p-6 text-center">
          <h1 className="text-xl font-bold text-slate-900">Unable to load profile</h1>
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
      <ProviderHeader
        profile={profile}
        approved={profile.verification_status === 'approved'}
        availabilityBusy={availabilityBusy}
        onAvailabilityChange={(available) => void handleAvailabilityChange(available)}
        onSignOut={signOut}
      />
      <div className="mx-auto max-w-7xl space-y-4 px-4 py-6 sm:px-6 lg:px-8">
        <a
          href="/provider/dashboard"
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-orange-600"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          Back to dashboard
        </a>
        {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <ProviderProfile
          token={token}
          profile={profile}
          onProfileUpdated={setProfile}
          onCitizenshipUpdated={refreshProfile}
        />
      </div>
    </main>
  );
}
