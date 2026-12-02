import { useEffect, useState } from 'react';
import { Wallet } from 'lucide-react';
import ProviderHeader from './ProviderHeader.js';
import { fetchProviderBookings, fetchProviderProfile, ProviderApiError } from './api.js';
import { formatIncome, getBookingAmount, getCompletedIncomeTotal } from './income.js';
import type { ProviderBooking, ProviderProfile } from './types.js';

function getCompletionTime(value: string | null): number | null {
  if (!value) return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : time;
}

function formatCompletionDate(value: string | null): string {
  const time = getCompletionTime(value);
  return time === null ? 'Completion date unavailable' : new Date(time).toLocaleString();
}

export default function ProviderIncomePage() {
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

    async function loadIncome() {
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
        setError(failure instanceof Error ? failure.message : 'Unable to load income history.');
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadIncome();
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
        Loading income history...
      </main>
    );
  }

  if (!profile) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16">
        <div className="card p-6 text-center">
          <h1 className="text-xl font-bold text-slate-900">Unable to open income history</h1>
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

  const completedBookings = bookings
    .filter((booking) => booking.status === 'completed')
    .sort((left, right) => {
      const leftTime = getCompletionTime(left.completed_at);
      const rightTime = getCompletionTime(right.completed_at);
      if (leftTime === null) return rightTime === null ? 0 : 1;
      if (rightTime === null) return -1;
      return rightTime - leftTime;
    });
  const approved = profile.verification_status === 'approved';

  return (
    <main className="min-h-screen bg-slate-50">
      <ProviderHeader token={token} profile={profile} onSignOut={signOut} />
      <div className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
        <header>
          <h1 className="text-xl font-bold text-slate-900">Income history</h1>
          <p className="mt-1 text-xs text-slate-600">
            Total and completion dates for your completed bookings.
          </p>
        </header>

        {error && (
          <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
            {error}
          </p>
        )}

        {!approved ? (
          <section className="card p-6">
            <p className="text-xs text-slate-600">
              Income history will be available after an administrator approves your provider verification.
            </p>
          </section>
        ) : !error ? (
          <>
            <section className="card flex items-center gap-4 p-5">
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <Wallet size={22} aria-hidden="true" />
              </span>
              <div>
                <p className="text-xs font-medium text-slate-500">Total income</p>
                <p className="text-2xl font-bold text-slate-900">
                  {formatIncome(getCompletedIncomeTotal(completedBookings))}
                </p>
              </div>
            </section>

            <section className="card p-5 sm:p-6">
              <div className="mb-4">
                <h2 className="text-base font-bold text-slate-900">Completed booking income</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Amounts are based on recorded booking prices; payments are handled directly with customers.
                </p>
              </div>
              {completedBookings.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">
                  No completed bookings yet.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {completedBookings.map((booking) => {
                    const amount = getBookingAmount(booking.budget);
                    return (
                      <li
                        key={booking.id}
                        className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <h3 className="truncate text-sm font-semibold text-slate-900">{booking.title}</h3>
                          <p className="mt-1 text-xs text-slate-500">
                            Completed {formatCompletionDate(booking.completed_at)}
                          </p>
                        </div>
                        <p className="shrink-0 text-sm font-bold text-slate-900">
                          {amount === null ? 'Amount not recorded' : formatIncome(amount)}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </>
        ) : null}
      </div>
    </main>
  );
}
