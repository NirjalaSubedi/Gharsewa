import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Activity, Banknote, CheckCircle2, ClipboardList, ChevronRight, Star, Wallet } from 'lucide-react';
import {
  fetchProviderBookings,
  fetchProviderProfile,
  fetchProviderReviews,
  ProviderApiError,
  updateProviderProfile
} from './api.js';
import ProviderChat from './ProviderChat.js';
import ProviderHeader from './ProviderHeader.js';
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
  const [error, setError] = useState('');
  const [servicePriceNpr, setServicePriceNpr] = useState('');
  const [savingServicePrice, setSavingServicePrice] = useState(false);
  const [servicePriceError, setServicePriceError] = useState('');
  const [servicePriceNotice, setServicePriceNotice] = useState('');

  useEffect(() => {
    setServicePriceNpr(profile?.service_price_npr?.toString() ?? '');
  }, [profile?.service_price_npr]);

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

  async function handleServicePriceSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const price = Number(servicePriceNpr);
    if (!Number.isInteger(price) || price < 1 || price > 10_000_000) {
      setServicePriceError('Enter a whole-number price between NPR 1 and NPR 10,000,000.');
      return;
    }

    setSavingServicePrice(true);
    setServicePriceError('');
    setServicePriceNotice('');
    try {
      const updatedProfile = await updateProviderProfile(token, { servicePriceNpr: price });
      setProfile(updatedProfile);
      setServicePriceNotice('Service price updated.');
    } catch (failure) {
      setServicePriceError(
        failure instanceof Error ? failure.message : 'Unable to update your service price.'
      );
    } finally {
      setSavingServicePrice(false);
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
          <button type="button" onClick={signOut} className="mt-5 rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700">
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
  const completedBookings = bookings.filter((booking) => booking.status === 'completed');
  const completedCount = completedBookings.length;

  return (
    <main className="min-h-screen bg-slate-50">
      <ProviderHeader
        profile={profile}
        onSignOut={signOut}
      />
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">

        {profile.verification_status === 'pending' && (
          <section role="status" className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-950">
            <h2 className="text-lg font-bold">Verification Pending</h2>
            <p className="mt-1 text-sm">
              An administrator must review and approve your citizenship documents before you can access tasks.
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
            <section aria-label="Provider summary statistics" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              {[
                { label: 'New Requests', value: pendingCount, icon: ClipboardList, color: 'text-amber-700 bg-amber-50' },
                { label: 'In Progress Tasks', value: inProgressCount, icon: Activity, color: 'text-orange-700 bg-orange-50' },
                { label: 'Completed Tasks', value: completedCount, icon: CheckCircle2, color: 'text-emerald-700 bg-emerald-50' },
                { label: 'Average Rating', value: reviews.average_rating.toFixed(1), icon: Star, color: 'text-amber-700 bg-amber-50' }
              ].map(({ label, value, icon: Icon, color }) => (
                <article key={label} className="card flex items-center gap-4 p-4">
                  <span className={`flex h-11 w-11 items-center justify-center rounded-xl ${color}`}>
                    <Icon
                      size={21}
                      aria-hidden="true"
                      fill={label === 'Average Rating' ? 'currentColor' : 'none'}
                      className={label === 'Average Rating' ? 'text-amber-400' : undefined}
                    />
                  </span>
                  <div>
                    <p className="text-sm text-slate-500">{label}</p>
                    <p className="text-2xl font-bold text-slate-900">{value}</p>
                  </div>
                </article>
              ))}
              <a
                href="/provider/income"
                className="card flex items-center gap-4 p-4 transition hover:border-orange-300 hover:bg-orange-50/40 focus:outline-none focus:ring-2 focus:ring-orange-500 focus:ring-offset-2"
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                  <Wallet size={21} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-slate-500">View Income</span>
                  <span className="block text-sm text-slate-600">
                    Total and completed booking history
                  </span>
                </span>
                <ChevronRight size={18} aria-hidden="true" className="shrink-0 text-slate-400" />
              </a>
            </section>
            <section className="card flex flex-col gap-5 p-5 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
                  <Banknote size={20} aria-hidden="true" className="text-amber-600" />
                  Your price per job
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Customers see this rate on your profile. They can adjust their booking offer.
                </p>
                <p className="mt-2 text-sm font-semibold text-slate-800">
                  Current rate:{' '}
                  {profile.service_price_npr === null
                    ? 'Not set'
                    : `रू ${profile.service_price_npr.toLocaleString('en-IN')}`}
                </p>
              </div>
              <form onSubmit={handleServicePriceSave} className="flex w-full flex-col gap-2 sm:max-w-md sm:flex-row">
                <label htmlFor="dashboard-service-price" className="sr-only">
                  Fixed price per job in NPR
                </label>
                <input
                  id="dashboard-service-price"
                  type="number"
                  min="1"
                  max="10000000"
                  step="1"
                  required
                  value={servicePriceNpr}
                  onChange={(event) => {
                    setServicePriceNpr(event.target.value);
                    setServicePriceError('');
                    setServicePriceNotice('');
                  }}
                  placeholder="Price per job (NPR)"
                  className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-orange-600"
                />
                <button
                  type="submit"
                  disabled={savingServicePrice}
                  className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
                >
                  {savingServicePrice ? 'Saving...' : 'Save price'}
                </button>
              </form>
              {servicePriceError && (
                <p role="alert" className="text-sm text-red-600 sm:basis-full">
                  {servicePriceError}
                </p>
              )}
              {servicePriceNotice && (
                <p role="status" className="text-sm text-emerald-700 sm:basis-full">
                  {servicePriceNotice}
                </p>
              )}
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
      </div>
    </main>
  );
}
