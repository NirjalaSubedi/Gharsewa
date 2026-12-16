import { useEffect, useState, type FormEvent } from 'react';
import { toast } from 'react-toastify';
import ProviderAvatar from '../../providers/ProviderAvatar.js';
import { resolveImageUrl } from '../../providers/api.js';
import { createTakerBooking, fetchTakerProfile, TakerApiError } from '../api.js';
import { fetchProviderDetails, type PublicProviderDetails } from '../providerSearchApi.js';

function getInitialBookingRequest() {
  const params = new URLSearchParams(window.location.search);
  const isSuggestedRequest = params.get('request') === '1';
  const price = Number(params.get('price'));

  return {
    taskDescription: isSuggestedRequest ? params.get('description')?.slice(0, 2000) ?? '' : '',
    totalPrice:
      isSuggestedRequest && Number.isFinite(price) && price > 0 && price <= 10_000_000
        ? String(price)
        : ''
  };
}

export default function ProviderBookingPage({ providerId }: { providerId: number }) {
  const [initialRequest] = useState(getInitialBookingRequest);
  const [provider, setProvider] = useState<PublicProviderDetails | null>(null);
  const [token, setToken] = useState('');
  const [isTaker, setIsTaker] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [taskDescription, setTaskDescription] = useState(initialRequest.taskDescription);
  const [customerPhone, setCustomerPhone] = useState('');
  const [serviceAddress, setServiceAddress] = useState('');
  const [totalPrice, setTotalPrice] = useState(initialRequest.totalPrice);
  const [scheduledAt, setScheduledAt] = useState('');
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    let active = true;

    async function loadPage() {
      try {
        const details = await fetchProviderDetails(providerId);
        if (!active) return;
        setProvider(details.provider);
        if (details.provider.service_price_npr !== null) {
          setTotalPrice(String(details.provider.service_price_npr));
        }

        const accessToken = localStorage.getItem('gharsewaToken');
        if (!accessToken) return;

        const profile = await fetchTakerProfile(accessToken);
        if (!active || profile.role !== 'taker') return;
        setToken(accessToken);
        setIsTaker(true);
      } catch (failure) {
        if (!active) return;
        if (failure instanceof TakerApiError && failure.status === 401) {
          localStorage.removeItem('gharsewaToken');
        } else {
          setError(failure instanceof Error ? failure.message : 'Unable to load the booking page.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadPage();
    return () => {
      active = false;
    };
  }, [providerId]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!provider || !token || !isTaker) {
      setActionError('Sign in with a customer account to book this provider.');
      return;
    }

    setSubmitting(true);
    setActionError('');
    try {
      await createTakerBooking(token, {
        provider_id: provider.id,
        task_description: taskDescription.trim(),
        customer_phone: customerPhone.trim(),
        service_address: serviceAddress.trim(),
        total_price: Number(totalPrice),
        scheduled_at: new Date(scheduledAt).toISOString()
      });
      setSubmitted(true);
      toast.success('Booking request sent. Chat will be available after the provider accepts.');
    } catch (failure) {
      setActionError(failure instanceof Error ? failure.message : 'Unable to create the booking.');
    } finally {
      setSubmitting(false);
    }
  }

  const returnPath = `${window.location.pathname}${window.location.search}`;

  if (loading) {
    return (
      <main aria-busy="true" className="min-h-[calc(100vh-4.25rem)] bg-slate-50 px-4 py-8 sm:px-6">
        <p role="status" className="mx-auto max-w-3xl text-sm text-slate-500">
          Loading booking form...
        </p>
      </main>
    );
  }

  if (!provider) {
    const unavailable = error.includes('unavailable');
    return (
      <main className="min-h-[calc(100vh-4.25rem)] bg-slate-50 px-4 py-12">
        <section className="mx-auto max-w-xl rounded-2xl bg-white p-6 text-center shadow-sm">
          <h1 className="text-xl font-bold text-slate-900">
            {unavailable ? 'Provider unavailable' : 'Provider not found'}
          </h1>
          <p role="alert" className="mt-3 text-sm text-red-600">
            {error || 'This provider is unavailable.'}
          </p>
          <a href="/" className="mt-5 inline-flex font-semibold text-orange-600">
            Return to search
          </a>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-[calc(100vh-4.25rem)] bg-slate-50 px-4 py-8 sm:px-6">
      <section className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-5">
          <ProviderAvatar
            name={provider.name}
            photoUrl={resolveImageUrl(provider.profile_pic)}
            className="h-12 w-12 shrink-0 text-sm"
          />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-bold text-slate-900">{provider.name}</h1>
            <p className="truncate text-sm text-slate-600">{provider.category_name}</p>
          </div>
          <span className="shrink-0 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
            Booking request
          </span>
        </div>

        {!isTaker ? (
          <div className="mt-6 rounded-xl bg-slate-50 p-4">
            <p className="text-sm text-slate-700">Sign in with a customer account to request a booking.</p>
            <a
              href={`/signin?next=${encodeURIComponent(returnPath)}`}
              className="mt-3 inline-flex rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700"
            >
              Sign in to book
            </a>
            {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
          </div>
        ) : submitted ? (
          <div role="status" className="mt-6 rounded-xl bg-emerald-50 p-5 text-emerald-800">
            <h2 className="font-semibold">Booking request sent</h2>
            <p className="mt-1 text-sm">
              Chat will be available after the provider accepts your request.
            </p>
            <a
              href="/taker/bookings"
              className="mt-4 inline-flex font-semibold text-emerald-800 underline"
            >
              View your bookings
            </a>
          </div>
        ) : (
          <>
            <p className="mt-5 text-sm text-slate-600">
              Add a short description, your offer, and a preferred date and time.
            </p>
            <p className="mt-2 text-sm font-semibold text-slate-800">
              Provider rate:{' '}
              {provider.service_price_npr === null
                ? 'Not set'
                : `Rs ${provider.service_price_npr.toLocaleString('en-IN')} per job`}
            </p>
            <form onSubmit={handleSubmit} className="mt-5 grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label
                  htmlFor="booking-task-description"
                  className="mb-1.5 block text-sm font-semibold text-slate-700"
                >
                  What do you need help with?
                </label>
                <textarea
                  id="booking-task-description"
                  required
                  minLength={2}
                  maxLength={2000}
                  rows={3}
                  value={taskDescription}
                  onChange={(event) => setTaskDescription(event.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800 outline-none focus:border-orange-600 focus:ring-2 focus:ring-orange-100"
                />
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="booking-customer-phone"
                  className="mb-1.5 block text-sm font-semibold text-slate-700"
                >
                  Your phone number
                </label>
                <input
                  id="booking-customer-phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel"
                  required
                  minLength={10}
                  maxLength={10}
                  pattern="^[0-9]{10}$"
                  title="Enter a 10-digit Nepali mobile number (e.g. 98XXXXXXXX)."
                  value={customerPhone}
                  onChange={(event) => setCustomerPhone(event.target.value.replace(/[^\d]/g, '').slice(0, 10))}
                  placeholder="e.g. 98XXXXXXXX"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800 outline-none focus:border-orange-600 focus:ring-2 focus:ring-orange-100"
                />
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="booking-service-address"
                  className="mb-1.5 block text-sm font-semibold text-slate-700"
                >
                  Street and exact location
                </label>
                <textarea
                  id="booking-service-address"
                  autoComplete="street-address"
                  required
                  minLength={5}
                  maxLength={500}
                  rows={2}
                  value={serviceAddress}
                  onChange={(event) => setServiceAddress(event.target.value)}
                  placeholder="Street, ward, house/building, and nearby landmark"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800 outline-none focus:border-orange-600 focus:ring-2 focus:ring-orange-100"
                />
              </div>
              <div>
                <label
                  htmlFor="booking-total-price"
                  className="mb-1.5 block text-sm font-semibold text-slate-700"
                >
                  Your offer (Rs)
                </label>
                <input
                  id="booking-total-price"
                  type="number"
                  required
                  min="1"
                  max="10000000"
                  step="any"
                  value={totalPrice}
                  onChange={(event) => setTotalPrice(event.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800 outline-none focus:border-orange-600 focus:ring-2 focus:ring-orange-100"
                />
              </div>
              <div>
                <label
                  htmlFor="booking-scheduled-at"
                  className="mb-1.5 block text-sm font-semibold text-slate-700"
                >
                  Preferred date and time
                </label>
                <input
                  id="booking-scheduled-at"
                  type="datetime-local"
                  required
                  value={scheduledAt}
                  onChange={(event) => setScheduledAt(event.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800 outline-none focus:border-orange-600 focus:ring-2 focus:ring-orange-100"
                />
              </div>
              {actionError && (
                <p role="alert" className="sm:col-span-2 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                  {actionError}
                </p>
              )}
              <div className="flex justify-end gap-3 sm:col-span-2">
                <a
                  href={`/providers/${provider.id}`}
                  className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </a>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-orange-600 px-5 py-2 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
                >
                  {submitting ? 'Sending...' : 'Send booking request'}
                </button>
              </div>
            </form>
          </>
        )}
      </section>
    </main>
  );
}
