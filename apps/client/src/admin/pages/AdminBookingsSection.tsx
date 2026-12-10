import { useEffect, useState } from 'react';
import { formatBookingReference, isValidBookingReference } from '../../bookingReference.js';

type BookingStatus =
  | 'pending'
  | 'accepted'
  | 'in_progress'
  | 'completed'
  | 'declined'
  | 'cancelled'
  | 'canceled';
type BookingFilter = 'all' | 'pending' | 'accepted' | 'in_progress' | 'completed' | 'cancelled';

type AdminBooking = {
  id: string;
  booking_reference_number: number;
  title: string;
  description: string;
  total_price: string | number | null;
  location: string | null;
  service_address: string | null;
  customer_phone: string | null;
  status: BookingStatus;
  scheduled_at: string | null;
  created_at: string;
  provider_name: string;
  provider_email: string;
  customer_name: string;
  customer_email: string;
};

type BookingPagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

type Last24HoursCounts = {
  completed: number;
  in_progress: number;
  pending: number;
  cancelled: number;
};

const bookingsPerPage = 4;

const bookingStatuses: BookingStatus[] = [
  'pending',
  'accepted',
  'in_progress',
  'completed',
  'declined',
  'cancelled',
  'canceled'
];

function isBookingStatus(value: unknown): value is BookingStatus {
  return typeof value === 'string' && bookingStatuses.some((status) => status === value);
}

function isBookingFilter(value: unknown): value is BookingFilter {
  return (
    value === 'all' ||
    value === 'pending' ||
    value === 'accepted' ||
    value === 'in_progress' ||
    value === 'completed' ||
    value === 'cancelled'
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isNullableString(value: unknown): value is string | null {
  return typeof value === 'string' || value === null;
}

function isAdminBooking(value: unknown): value is AdminBooking {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    isValidBookingReference(value.booking_reference_number) &&
    typeof value.title === 'string' &&
    typeof value.description === 'string' &&
    (typeof value.total_price === 'string' ||
      typeof value.total_price === 'number' ||
      value.total_price === null) &&
    isNullableString(value.location) &&
    isNullableString(value.service_address) &&
    isNullableString(value.customer_phone) &&
    isBookingStatus(value.status) &&
    isNullableString(value.scheduled_at) &&
    typeof value.created_at === 'string' &&
    typeof value.provider_name === 'string' &&
    typeof value.provider_email === 'string' &&
    typeof value.customer_name === 'string' &&
    typeof value.customer_email === 'string'
  );
}

function isPagination(value: unknown): value is BookingPagination {
  return (
    isRecord(value) &&
    typeof value.page === 'number' &&
    typeof value.limit === 'number' &&
    typeof value.total === 'number' &&
    typeof value.totalPages === 'number'
  );
}

function isLast24HoursCounts(value: unknown): value is Last24HoursCounts {
  return (
    isRecord(value) &&
    typeof value.completed === 'number' &&
    typeof value.in_progress === 'number' &&
    typeof value.pending === 'number' &&
    typeof value.cancelled === 'number'
  );
}

function isAdminBookingsResponse(
  value: unknown
): value is {
  bookings: AdminBooking[];
  pagination: BookingPagination;
  last24Hours: Last24HoursCounts;
} {
  return (
    isRecord(value) &&
    Array.isArray(value.bookings) &&
    value.bookings.every(isAdminBooking) &&
    isPagination(value.pagination) &&
    isLast24HoursCounts(value.last24Hours)
  );
}

function getApiError(value: unknown, fallback: string): string {
  return isRecord(value) && 'error' in value ? String(value.error) : fallback;
}

function formatDate(value: string | null): string {
  if (!value) return 'Not scheduled';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Unavailable' : date.toLocaleString();
}

function formatPrice(value: AdminBooking['total_price']): string {
  if (value === null || value === '') return 'Not provided';
  const price = Number(value);
  return Number.isFinite(price) ? `Rs ${price.toLocaleString()}` : 'Not provided';
}

function statusLabel(status: BookingStatus): string {
  if (status === 'declined' || status === 'cancelled' || status === 'canceled') {
    return 'Cancelled';
  }
  if (status === 'in_progress') return 'In Progress';
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function statusStyle(status: BookingStatus): string {
  if (status === 'completed') return 'bg-emerald-100 text-emerald-800';
  if (status === 'in_progress') return 'bg-blue-100 text-blue-800';
  if (status === 'pending') return 'bg-amber-100 text-amber-800';
  if (status === 'declined' || status === 'cancelled' || status === 'canceled') {
    return 'bg-red-100 text-red-800';
  }
  return 'bg-slate-100 text-slate-700';
}

export default function AdminBookingsSection() {
  const [bookings, setBookings] = useState<AdminBooking[]>([]);
  const [counts, setCounts] = useState<Last24HoursCounts>({
    completed: 0,
    in_progress: 0,
    pending: 0,
    cancelled: 0
  });
  const [pagination, setPagination] = useState<BookingPagination>({
    page: 1,
    limit: bookingsPerPage,
    total: 0,
    totalPages: 0
  });
  const [statusFilter, setStatusFilter] = useState<BookingFilter>('all');
  const [last24HoursOnly, setLast24HoursOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const token = localStorage.getItem('gharsewaToken');
    if (!token) {
      window.location.replace('/signin');
      return;
    }

    const controller = new AbortController();
    const apiBaseUrl = (import.meta.env.VITE_API_URL ?? 'http://localhost:5000').replace(/\/$/, '');

    async function loadBookings() {
      setLoading(true);
      setError('');
      const query = new URLSearchParams({
        page: String(page),
        limit: String(bookingsPerPage),
        status: statusFilter,
        last24Hours: String(last24HoursOnly)
      });

      try {
        const response = await fetch(`${apiBaseUrl}/api/admin/bookings?${query}`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal
        });
        const payload: unknown = await response.json();
        if (!response.ok) {
          if (response.status === 401) {
            localStorage.removeItem('gharsewaToken');
            window.location.replace('/signin');
          }
          throw new Error(getApiError(payload, `Unable to load bookings (HTTP ${response.status})`));
        }
        if (!isAdminBookingsResponse(payload)) {
          throw new Error('Invalid booking response from the server.');
        }
        setBookings(payload.bookings);
        setCounts(payload.last24Hours);
        setPagination(payload.pagination);
      } catch (failure) {
        if (!controller.signal.aborted) {
          setError(failure instanceof Error ? failure.message : 'Unable to load bookings.');
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadBookings();
    return () => controller.abort();
  }, [last24HoursOnly, page, statusFilter]);

  function applyQuickFilter(status: Exclude<BookingFilter, 'all'>) {
    const isCurrentSelection = statusFilter === status && last24HoursOnly;
    setStatusFilter(isCurrentSelection ? 'all' : status);
    setLast24HoursOnly(!isCurrentSelection);
    setPage(1);
  }

  function changeStatus(status: BookingFilter) {
    setStatusFilter(status);
    setPage(1);
  }

  function changeTimeRange(last24Hours: boolean) {
    setLast24HoursOnly(last24Hours);
    setPage(1);
  }

  const summaryCards: Array<{
    label: string;
    status: Exclude<BookingFilter, 'all'>;
    count: number;
    color: string;
  }> = [
    { label: 'Completed', status: 'completed', count: counts.completed, color: 'text-emerald-700' },
    { label: 'In Progress', status: 'in_progress', count: counts.in_progress, color: 'text-blue-700' },
    { label: 'Pending', status: 'pending', count: counts.pending, color: 'text-amber-700' },
    { label: 'Cancelled', status: 'cancelled', count: counts.cancelled, color: 'text-red-700' }
  ];

  return (
    <section className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">All bookings</h1>
        <p className="mt-1 text-sm text-slate-600">
          Review booking details and activity from the last 24 hours.
        </p>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {summaryCards.map((card) => {
          const selected = statusFilter === card.status && last24HoursOnly;
          return (
            <button
              key={card.status}
              type="button"
              aria-pressed={selected}
              onClick={() => applyQuickFilter(card.status)}
              className={`rounded-xl border bg-white p-4 text-left shadow-sm transition hover:border-orange-300 ${
                selected ? 'border-orange-500 ring-2 ring-orange-100' : 'border-slate-200'
              }`}
            >
              <span className="text-sm font-medium text-slate-500">
                {card.label} · Last 24 hours
              </span>
              <span className={`mt-2 block text-2xl font-bold ${card.color}`}>
                {loading ? '—' : card.count}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="block text-sm font-medium text-slate-700">
            Status
            <select
              value={statusFilter}
              onChange={(event) => {
                if (isBookingFilter(event.target.value)) changeStatus(event.target.value);
              }}
              className="mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-2"
            >
              <option value="all">All Status</option>
              <option value="pending">Pending</option>
              <option value="accepted">Accepted</option>
              <option value="in_progress">In Progress</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </label>
          <label className="flex items-center gap-2 pb-2 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={last24HoursOnly}
              onChange={(event) => changeTimeRange(event.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-orange-600 focus:ring-orange-500"
            />
            Last 24 hours only
          </label>
        </div>
        <p className="text-sm text-slate-500">
          {loading ? 'Loading bookings...' : `${pagination.total} booking${pagination.total === 1 ? '' : 's'}`}
        </p>
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-red-100 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </p>
      )}

      {loading ? (
        <p role="status" className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading booking details...
        </p>
      ) : bookings.length === 0 ? (
        <p className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No bookings match these filters.
        </p>
      ) : (
        <div className="space-y-3">
          {bookings.map((booking) => (
            <article key={booking.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold text-slate-900">{booking.title}</h2>
                  <p
                    className="mt-1 text-xs text-slate-500"
                    title={`Full booking ID: ${booking.id}`}
                  >
                    Booking ID: {formatBookingReference(booking.booking_reference_number)}
                  </p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${statusStyle(booking.status)}`}>
                  {statusLabel(booking.status)}
                </span>
              </div>
              <dl className="mt-4 grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2 xl:grid-cols-3">
                <div className="sm:col-span-2 xl:col-span-3">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Service details
                  </dt>
                  <dd className="mt-1 whitespace-pre-wrap text-sm text-slate-800">
                    {booking.description || 'No description provided.'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Customer</dt>
                  <dd className="mt-1 text-sm font-medium text-slate-800">{booking.customer_name}</dd>
                  <dd className="break-all text-sm text-slate-600">{booking.customer_email || '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Provider</dt>
                  <dd className="mt-1 text-sm font-medium text-slate-800">{booking.provider_name}</dd>
                  <dd className="break-all text-sm text-slate-600">{booking.provider_email || '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Price</dt>
                  <dd className="mt-1 text-sm text-slate-800">{formatPrice(booking.total_price)}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Location</dt>
                  <dd className="mt-1 text-sm text-slate-800">{booking.location || '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Service address</dt>
                  <dd className="mt-1 text-sm text-slate-800">{booking.service_address || '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Customer phone</dt>
                  <dd className="mt-1 text-sm text-slate-800">{booking.customer_phone || '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Scheduled for</dt>
                  <dd className="mt-1 text-sm text-slate-800">{formatDate(booking.scheduled_at)}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Requested on</dt>
                  <dd className="mt-1 text-sm text-slate-800">{formatDate(booking.created_at)}</dd>
                </div>
              </dl>
            </article>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          disabled={loading || page <= 1}
          onClick={() => setPage((current) => current - 1)}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          Previous
        </button>
        <p className="text-sm text-slate-600">
          Page {page} of {Math.max(1, pagination.totalPages)}
        </p>
        <button
          type="button"
          disabled={loading || page >= pagination.totalPages}
          onClick={() => setPage((current) => current + 1)}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          Next
        </button>
      </div>
    </section>
  );
}
