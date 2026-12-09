import { useEffect, useState } from 'react';
import { CalendarDays, ClipboardList, MapPin, MessageCircle } from 'lucide-react';
import { formatBookingReference } from '../../bookingReference.js';
import ProviderAvatar from '../../providers/ProviderAvatar.js';
import { resolveImageUrl } from '../../providers/api.js';
import {
  fetchTakerBookings,
  fetchTakerProfile,
  TakerApiError,
  type TakerConversation
} from '../api.js';

const bookingStatusLabels: Record<TakerConversation['status'], string> = {
  pending: 'Awaiting provider',
  accepted: 'Accepted',
  in_progress: 'In progress',
  completed: 'Completed',
  declined: 'Declined'
};

type BookingFilter = 'all' | 'pending' | 'cancelled' | 'completed';

const bookingFilters: Array<{ value: BookingFilter; label: string }> = [
  { value: 'all', label: 'All bookings' },
  { value: 'pending', label: 'Pending' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'completed', label: 'Completed' }
];

function formatDate(value: string | null): string {
  if (!value) return 'Not scheduled';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Unavailable' : date.toLocaleString();
}

function formatPrice(value: TakerConversation['total_price']): string {
  if (value === null || value === '') return 'Not provided';
  const price = Number(value);
  return Number.isFinite(price) ? `Rs ${price.toLocaleString()}` : 'Not provided';
}

export default function TakerBookingsPage() {
  const [bookings, setBookings] = useState<TakerConversation[]>([]);
  const [activeFilter, setActiveFilter] = useState<BookingFilter>('all');
  const [last24HoursOnly, setLast24HoursOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const token = localStorage.getItem('gharsewaToken');
    if (!token) {
      window.location.replace('/signin');
      return;
    }
    const validatedToken = token;

    let active = true;
    async function loadBookings() {
      try {
        const [profile, userBookings] = await Promise.all([
          fetchTakerProfile(validatedToken),
          fetchTakerBookings(validatedToken)
        ]);
        if (!active) return;
        if (profile.role !== 'taker') {
          window.location.replace(profile.role === 'provider' ? '/provider/dashboard' : '/admin');
          return;
        }
        setBookings(userBookings);
      } catch (failure) {
        if (!active) return;
        if (failure instanceof TakerApiError && failure.status === 401) {
          localStorage.removeItem('gharsewaToken');
          window.location.replace('/signin');
          return;
        }
        setError(failure instanceof Error ? failure.message : 'Unable to load your bookings.');
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadBookings();
    return () => {
      active = false;
    };
  }, []);

  const filteredBookings = bookings.filter((booking) => {
    if (last24HoursOnly) {
      const createdAt = new Date(booking.created_at).getTime();
      const age = Date.now() - createdAt;
      if (age < 0 || age > 24 * 60 * 60 * 1000) return false;
    }
    if (activeFilter === 'pending') return booking.status === 'pending';
    if (activeFilter === 'cancelled') return booking.status === 'declined';
    if (activeFilter === 'completed') return booking.status === 'completed';
    return true;
  });

  return (
    <main className="min-h-[calc(100vh-4.25rem)] bg-slate-50 px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-5xl">
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-5 py-4 sm:px-6">
            <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900">
              <ClipboardList size={21} aria-hidden="true" className="text-orange-600" />
              My bookings
            </h1>
          </div>
          <div className="border-b border-slate-100 px-5 py-3 sm:px-6">
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700">
              <input
                type="checkbox"
                checked={last24HoursOnly}
                onChange={(event) => setLast24HoursOnly(event.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-orange-600 focus:ring-orange-500"
              />
              Last 24 hours only
            </label>
          </div>
          <div
            role="group"
            aria-label="Filter bookings"
            className="flex flex-wrap gap-2 border-b border-slate-100 px-5 py-4 sm:px-6"
          >
            {bookingFilters.map((filter) => (
              <button
                key={filter.value}
                type="button"
                aria-pressed={activeFilter === filter.value}
                onClick={() => setActiveFilter(filter.value)}
                className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${
                  activeFilter === filter.value
                    ? 'border-orange-600 bg-orange-600 text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-orange-300 hover:text-orange-700'
                }`}
              >
                {filter.label}
              </button>
            ))}
          </div>
          {error && (
            <p role="alert" className="border-b border-red-100 bg-red-50 px-5 py-3 text-sm text-red-700">
              {error}
            </p>
          )}
          {loading ? (
            <p role="status" className="p-8 text-center text-sm text-slate-500">
              Loading your bookings...
            </p>
          ) : bookings.length === 0 && activeFilter === 'all' && !last24HoursOnly ? (
            <div className="p-8 text-center">
              <p className="font-semibold text-slate-800">No bookings yet</p>
              <p className="mt-2 text-sm text-slate-500">
                Your booking requests and their details will appear here.
              </p>
              <a
                href="/#services"
                className="mt-4 inline-flex rounded-full bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700"
              >
                Find a service
              </a>
            </div>
          ) : filteredBookings.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">
              No bookings match this filter.
            </p>
          ) : (
            <div className="grid gap-4 p-4 sm:p-6">
              {filteredBookings.map((booking) => (
                <article
                  key={booking.id}
                  className="rounded-xl border border-slate-200 p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <a
                      href={`/providers/${booking.provider_id}`}
                      className="group flex min-w-0 items-center gap-3 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
                    >
                      <ProviderAvatar
                        name={booking.provider_name}
                        photoUrl={resolveImageUrl(booking.provider_profile_pic)}
                        className="h-11 w-11 shrink-0"
                      />
                      <div className="min-w-0">
                        <h2 className="truncate font-semibold text-slate-900 group-hover:text-orange-600">
                          {booking.provider_name}
                        </h2>
                        {booking.provider_location && (
                          <p className="mt-0.5 flex items-center gap-1 truncate text-sm text-slate-500">
                            <MapPin size={14} aria-hidden="true" />
                            {booking.provider_location}
                          </p>
                        )}
                      </div>
                    </a>
                    <span className="rounded-full bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-800">
                      {bookingStatusLabels[booking.status]}
                    </span>
                  </div>

                  <dl className="mt-4 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Service requested
                      </dt>
                      <dd className="mt-1 text-sm font-medium text-slate-800">
                        {booking.task_description || booking.title}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Estimated price
                      </dt>
                      <dd className="mt-1 text-sm font-medium text-slate-800">
                        {formatPrice(booking.total_price)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Scheduled for
                      </dt>
                      <dd className="mt-1 flex items-center gap-1 text-sm font-medium text-slate-800">
                        <CalendarDays size={14} aria-hidden="true" />
                        {formatDate(booking.scheduled_at)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Booking ID
                      </dt>
                      <dd
                        title={`Full booking ID: ${booking.id}`}
                        className="mt-1 text-sm font-medium text-slate-800"
                      >
                        {formatBookingReference(booking.booking_reference_number)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Requested on
                      </dt>
                      <dd className="mt-1 text-sm font-medium text-slate-800">
                        {formatDate(booking.created_at)}
                      </dd>
                    </div>
                  </dl>
                  <div className="mt-4 flex justify-end border-t border-slate-100 pt-4">
                    {booking.chat_expired ? (
                      <button
                        type="button"
                        disabled
                        title="Chats are permanently deleted 24 hours after task completion."
                        className="inline-flex cursor-not-allowed items-center gap-2 rounded-full bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-400"
                      >
                        <MessageCircle size={16} aria-hidden="true" />
                        Chat expired
                      </button>
                    ) : booking.status === 'accepted' ||
                    booking.status === 'in_progress' ||
                    booking.status === 'completed' ? (
                      <a
                        href={`/messages?bookingId=${encodeURIComponent(String(booking.id))}`}
                        className="inline-flex items-center gap-2 rounded-full bg-orange-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-orange-700"
                      >
                        <MessageCircle size={16} aria-hidden="true" />
                        Chat
                      </a>
                    ) : (
                      <button
                        type="button"
                        disabled
                        title={
                          booking.status === 'pending'
                            ? 'Chat is available after the provider accepts the request.'
                            : 'Chat is unavailable for declined bookings.'
                        }
                        className="inline-flex cursor-not-allowed items-center gap-2 rounded-full bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-400"
                      >
                        <MessageCircle size={16} aria-hidden="true" />
                        Chat
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
