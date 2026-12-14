import { useState } from 'react';
import { Check, ChevronRight, Clock3, MapPin, X } from 'lucide-react';
import StarIcon from '../components/StarIcon.js';
import { formatBookingReference } from '../bookingReference.js';
import { updateBooking } from './api.js';
import ProviderAvatar from './ProviderAvatar.js';
import type { ProviderBooking } from './types.js';

type TaskTab = 'pending' | 'in-progress' | 'completed' | 'cancelled';

type ProviderTasksProps = {
  token: string;
  bookings: ProviderBooking[];
  onRefresh: () => Promise<void>;
  recentOnly?: boolean;
  showViewAll?: boolean;
  title?: string;
};

function formatDate(value: string | null) {
  if (!value) return 'Time not specified';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Time not specified' : date.toLocaleString();
}

function formatBudget(value: string | null) {
  if (value === null) return null;
  const amount = Number(value);
  return Number.isFinite(amount)
    ? `Rs ${amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
    : null;
}

export default function ProviderTasks({
  token,
  bookings,
  onRefresh,
  recentOnly = false,
  showViewAll = false,
  title = 'Work management'
}: ProviderTasksProps) {
  const [activeTab, setActiveTab] = useState<TaskTab>('pending');
  const [busyBookingId, setBusyBookingId] = useState<number | string | null>(null);
  const [error, setError] = useState('');
  const recentBookings = recentOnly
    ? bookings.filter((booking) => {
      const createdAt = Date.parse(booking.created_at);
      return Number.isFinite(createdAt) && createdAt >= Date.now() - 24 * 60 * 60 * 1000;
    })
    : bookings;
  const tabs: { id: TaskTab; label: string }[] = [
    { id: 'pending', label: `New Requests (${recentBookings.filter((booking) => booking.status === 'pending').length})` },
    { id: 'in-progress', label: 'In Progress' },
    { id: 'completed', label: 'Completed' },
    { id: 'cancelled', label: 'Cancelled' }
  ];
  const visibleBookings = recentBookings.filter((booking) => {
    if (activeTab === 'pending') return booking.status === 'pending';
    if (activeTab === 'in-progress') {
      return booking.status === 'accepted' || booking.status === 'in_progress';
    }
    if (activeTab === 'completed') return booking.status === 'completed';
    return booking.status === 'declined' || booking.status === 'cancelled';
  });

  async function handleAction(id: number | string, action: 'accept' | 'decline' | 'complete') {
    setBusyBookingId(id);
    setError('');
    try {
      await updateBooking(token, id, action);
      await onRefresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to update this task.');
    } finally {
      setBusyBookingId(null);
    }
  }

  return (
    <section id="provider-tasks" className="card scroll-mt-24 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">{title}</h2>
          <p className="mt-1 text-sm text-slate-500">
            Payment is handled directly between you and the customer after work is completed.
          </p>
        </div>
        {showViewAll && (
          <a
            href="/provider/work"
            className="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-sm font-semibold text-orange-700 transition hover:bg-orange-50 hover:text-orange-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
          >
            View all
            <ChevronRight size={16} aria-hidden="true" />
          </a>
        )}
      </div>
      <div role="tablist" aria-label="Task status" className="mt-5 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition ${activeTab === tab.id
                ? 'bg-orange-600 text-white hover:bg-orange-700'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="mt-4 text-sm text-red-600">{error}</p>}
      {visibleBookings.length === 0 ? (
        <p className="py-10 text-center text-sm text-slate-500">No tasks in this section yet.</p>
      ) : (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          {visibleBookings.map((booking) => (
            <article key={booking.id} className="rounded-2xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-bold text-slate-900">{booking.title}</h3>
                  <p className="mt-1 text-xs text-slate-400">
                    Booking {formatBookingReference(booking.booking_reference_number)}
                  </p>
                  <p className="mt-1 text-sm text-slate-600">{booking.description || 'No description provided.'}</p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  {formatBudget(booking.budget) && (
                    <span className="font-semibold text-slate-900">
                      {formatBudget(booking.budget)}
                    </span>
                  )}
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${booking.status === 'completed'
                        ? 'bg-emerald-50 text-emerald-700'
                        : booking.status === 'declined' || booking.status === 'cancelled'
                          ? 'bg-red-50 text-red-700'
                          : booking.status === 'pending'
                            ? 'bg-amber-50 text-amber-800'
                            : 'bg-orange-50 text-orange-800'
                      }`}
                  >
                    {booking.status === 'declined'
                      ? 'Cancelled'
                      : booking.status.replace('_', ' ')}
                  </span>
                </div>
              </div>
              <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">Customer</dt>
                  <dd className="flex items-center gap-2 font-medium text-slate-800">
                    <ProviderAvatar
                      name={booking.customer_name}
                      photoUrl={booking.customer_profile_pic}
                      className="h-7 w-7 text-xs"
                    />
                    {booking.customer_name}
                  </dd>
                  {booking.customer_location && (
                    <dd className="mt-1 text-xs text-slate-500">{booking.customer_location}</dd>
                  )}
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">Scheduled</dt>
                  <dd className="flex items-center gap-1 text-slate-700">
                    <Clock3 size={14} aria-hidden="true" /> {formatDate(booking.scheduled_at)}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">
                    {activeTab === 'pending' ? 'Area' : 'Exact address'}
                  </dt>
                  <dd className="flex items-center gap-1 text-slate-700">
                    <MapPin size={14} aria-hidden="true" />
                    {activeTab === 'pending' ? booking.location : booking.service_address || booking.location}
                  </dd>
                </div>
                {activeTab !== 'pending' && (
                  <>
                    <div>
                      <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">Phone</dt>
                      <dd className="text-slate-700">{booking.customer_phone || 'Not provided'}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">Email</dt>
                      <dd className="break-all text-slate-700">{booking.customer_email}</dd>
                    </div>
                  </>
                )}
              </dl>
              {activeTab === 'completed' && (
                <div className="mt-3 rounded-xl bg-slate-50 p-3 text-sm">
                  <p className="font-medium text-slate-700">
                    Completed {formatDate(booking.completed_at)}
                  </p>
                  {booking.rating ? (
                    <p className="mt-1 flex items-center gap-0.5">
                      <span
                        role="img"
                        aria-label={`${booking.rating} out of 5 stars`}
                        className="inline-flex items-center gap-0.5 text-amber-400"
                      >
                        {Array.from({ length: 5 }, (_, index) => (
                          <StarIcon
                            key={index}
                            size={15}
                            ariaHidden={true}
                            fill="currentColor"
                            className={index < (booking.rating ?? 0) ? '' : 'text-amber-200'}
                          />
                        ))}
                      </span>
                      <span className="text-amber-700">
                        {booking.review_comment ? ` · ${booking.review_comment}` : ' · No written review'}
                      </span>
                    </p>
                  ) : (
                    <p className="mt-1 text-slate-500">No review received.</p>
                  )}
                </div>
              )}
              <div className="mt-4 flex flex-wrap gap-2">
                {activeTab === 'pending' && (
                  <>
                    <button
                      type="button"
                      disabled={busyBookingId === booking.id}
                      onClick={() => void handleAction(booking.id, 'accept')}
                      className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      <Check size={16} aria-hidden="true" /> Accept
                    </button>
                    <button
                      type="button"
                      disabled={busyBookingId === booking.id}
                      onClick={() => void handleAction(booking.id, 'decline')}
                      className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                    >
                      <X size={16} aria-hidden="true" /> Decline
                    </button>
                  </>
                )}
                {activeTab === 'in-progress' && (
                  <button
                    type="button"
                    disabled={busyBookingId === booking.id}
                    onClick={() => void handleAction(booking.id, 'complete')}
                    className="rounded-lg bg-orange-600 px-3 py-2 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
                  >
                    {busyBookingId === booking.id ? 'Updating...' : 'Mark as Completed'}
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
