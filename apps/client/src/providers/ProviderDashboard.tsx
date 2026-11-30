import { useCallback, useEffect, useState } from 'react';
import { Activity, CheckCircle2, ClipboardList, Star } from 'lucide-react';
import {
  fetchProviderBookings,
  fetchProviderProfile,
  fetchProviderReviews,
  ProviderApiError,
  setProviderAvailability
} from './api.js';
import ProviderChat from './ProviderChat.js';
import ProviderHeader from './ProviderHeader.js';
import ProviderProfile from './ProviderProfile.js';
import ProviderReviews from './ProviderReviews.js';
import ProviderTasks from './ProviderTasks.js';
import type {
  ProviderBooking,
  ProviderProfile as ProviderProfileData,
  ProviderReviewSummary
} from './types.js';

const emptyReviews: ProviderReviewSummary = {
  reviews: [],
  average_rating: 0,
  total_reviews: 0
};

function isProviderApproved(profile: ProviderProfileData) {
  return profile.verification_status === 'approved';
}

export default function ProviderDashboard() {
  const [token, setToken] = useState('');
  const [profile, setProfile] = useState<ProviderProfileData | null>(null);
  const [bookings, setBookings] = useState<ProviderBooking[]>([]);
  const [reviews, setReviews] = useState<ProviderReviewSummary>(emptyReviews);
  const [loading, setLoading] = useState(true);
  const [dataLoading, setDataLoading] = useState(false);
  const [availabilityBusy, setAvailabilityBusy] = useState(false);
  const [error, setError] = useState('');

  const refreshProfile = useCallback(async (accessToken: string) => {
    const updatedProfile = await fetchProviderProfile(accessToken);
    if (updatedProfile.role !== 'provider') {
      window.location.replace(updatedProfile.role === 'admin' ? '/admin' : '/');
      return null;
    }
    setProfile(updatedProfile);
    return updatedProfile;
  }, []);

  const refreshDashboardData = useCallback(async (accessToken: string) => {
    setDataLoading(true);
    setError('');
    try {
      const [nextBookings, nextReviews] = await Promise.all([
        fetchProviderBookings(accessToken),
        fetchProviderReviews(accessToken)
      ]);
      setBookings(nextBookings);
      setReviews(nextReviews);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to load provider tasks.');
    } finally {
      setDataLoading(false);
    }
  }, []);

  useEffect(() => {
    const accessToken = localStorage.getItem('gharsewaToken');
    if (!accessToken) {
      window.location.replace('/signin');
      return;
    }
    const validatedToken = accessToken;
    setToken(validatedToken);

    let active = true;
    async function loadProfile() {
      try {
        const providerProfile = await fetchProviderProfile(validatedToken);
        if (!active) return;
        if (providerProfile.role !== 'provider') {
          window.location.replace(providerProfile.role === 'admin' ? '/admin' : '/');
          return;
        }
        setProfile(providerProfile);
        if (isProviderApproved(providerProfile)) {
          await refreshDashboardData(validatedToken);
        }
      } catch (failure) {
        if (failure instanceof ProviderApiError && failure.status === 401) {
          localStorage.removeItem('gharsewaToken');
          window.location.replace('/signin');
          return;
        }
        if (failure instanceof ProviderApiError && failure.status === 403) {
          window.location.replace('/');
          return;
        }
        if (active) {
          setError(failure instanceof Error ? failure.message : 'Unable to load provider profile.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadProfile();
    return () => {
      active = false;
    };
  }, [refreshDashboardData]);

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

  async function handleProfileRefresh() {
    if (!token) return;
    const updatedProfile = await refreshProfile(token);
    if (updatedProfile && isProviderApproved(updatedProfile)) {
      await refreshDashboardData(token);
    }
  }

  function signOut() {
    localStorage.removeItem('gharsewaToken');
    window.location.replace('/signin');
  }

  if (loading) {
    return <main className="flex min-h-screen items-center justify-center bg-slate-50 text-slate-600">Loading provider dashboard...</main>;
  }

  if (!profile) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16">
        <div className="card p-6 text-center">
          <h1 className="text-xl font-bold text-slate-900">Unable to open provider dashboard</h1>
          <p role="alert" className="mt-3 text-sm text-red-600">{error || 'Provider profile not found.'}</p>
          <button type="button" onClick={signOut} className="mt-5 rounded-lg bg-[#2148b5] px-4 py-2 text-sm font-semibold text-white">
            Back to sign in
          </button>
        </div>
      </main>
    );
  }

  const approved = isProviderApproved(profile);
  const pendingCount = bookings.filter((booking) => booking.status === 'pending').length;
  const inProgressCount = bookings.filter(
    (booking) => booking.status === 'accepted' || booking.status === 'in_progress'
  ).length;
  const completedCount = bookings.filter((booking) => booking.status === 'completed').length;

  return (
    <main className="min-h-screen bg-slate-50">
      <ProviderHeader
        profile={profile}
        approved={approved}
        availabilityBusy={availabilityBusy}
        onAvailabilityChange={(available) => void handleAvailabilityChange(available)}
        onSignOut={signOut}
      />
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">

        {profile.verification_status === 'pending' && (
          <section role="status" className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-950">
            <h2 className="text-lg font-bold">Verification Pending</h2>
            <p className="mt-1 text-sm">
              An administrator must review and approve your citizenship documents before you can access tasks or go online.
            </p>
          </section>
        )}
        {profile.verification_status === 'rejected' && (
          <section role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-5 text-red-950">
            <h2 className="text-lg font-bold">Verification Rejected</h2>
            <p className="mt-1 text-sm">
              {profile.rejection_reason || 'Please review your citizenship photos and submit both sides again.'}
            </p>
            <p className="mt-1 text-sm">Re-upload both citizenship photos below to request another review.</p>
          </section>
        )}

        {approved && (
          <>
            <section aria-label="Provider summary statistics" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {[
                { label: 'New Requests', value: pendingCount, icon: ClipboardList, color: 'text-blue-700 bg-blue-50' },
                { label: 'In Progress Tasks', value: inProgressCount, icon: Activity, color: 'text-violet-700 bg-violet-50' },
                { label: 'Completed Tasks', value: completedCount, icon: CheckCircle2, color: 'text-emerald-700 bg-emerald-50' },
                { label: 'Average Rating', value: `${reviews.average_rating.toFixed(1)} / 5`, icon: Star, color: 'text-amber-700 bg-amber-50' }
              ].map(({ label, value, icon: Icon, color }) => (
                <article key={label} className="card flex items-center gap-4 p-4">
                  <span className={`flex h-11 w-11 items-center justify-center rounded-xl ${color}`}>
                    <Icon size={21} aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm text-slate-500">{label}</p>
                    <p className="text-2xl font-bold text-slate-900">{value}</p>
                  </div>
                </article>
              ))}
            </section>
            {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
            {dataLoading && <p role="status" className="text-sm text-slate-500">Refreshing dashboard data...</p>}
            <ProviderTasks token={token} bookings={bookings} onRefresh={() => refreshDashboardData(token)} />
            <div className="grid items-start gap-6 xl:grid-cols-2">
              <ProviderChat token={token} providerId={profile.id} bookings={bookings} />
              <ProviderReviews summary={reviews} />
            </div>
          </>
        )}

        {!approved && (
          <div className="grid gap-4 md:grid-cols-3">
            {[
              ['provider-tasks', 'Tasks'],
              ['provider-messages', 'Messages'],
              ['provider-reviews', 'Reviews']
            ].map(([id, label]) => (
              <section key={id} id={id} className="card scroll-mt-24 p-5">
                <h2 className="font-bold text-slate-900">{label}</h2>
                <p className="mt-2 text-sm text-slate-500">
                  Available after an administrator approves your provider verification.
                </p>
              </section>
            ))}
          </div>
        )}

        <ProviderProfile
          token={token}
          profile={profile}
          onProfileUpdated={(updatedProfile) =>
            setProfile((current) => (current ? { ...current, ...updatedProfile } : current))
          }
          onCitizenshipUpdated={handleProfileRefresh}
        />
      </div>
    </main>
  );
}
