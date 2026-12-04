import { useEffect, useState, type FormEvent } from 'react';
import { BadgeCheck, MapPin, MessageCircle } from 'lucide-react';
import { toast } from 'react-toastify';
import ProviderAvatar from '../../providers/ProviderAvatar.js';
import { resolveImageUrl } from '../../providers/api.js';
import {
  createTakerBooking,
  fetchTakerBookings,
  fetchTakerProfile,
  submitTakerBookingReview,
  TakerApiError,
  type TakerConversation
} from '../api.js';
import {
  fetchProviderDetails,
  type ProviderPublicReview,
  type PublicProviderDetails
} from '../providerSearchApi.js';

function getInitialBookingRequest() {
  const params = new URLSearchParams(window.location.search);
  const isSuggestedRequest = params.get('request') === '1';
  const price = Number(params.get('price'));

  return {
    isSuggestedRequest,
    taskDescription: isSuggestedRequest ? params.get('description')?.slice(0, 2000) ?? '' : '',
    totalPrice:
      isSuggestedRequest && Number.isFinite(price) && price > 0 && price <= 10_000_000
        ? String(price)
        : ''
  };
}

export default function ProviderDetailPage({ providerId }: { providerId: number }) {
  const [initialBookingRequest] = useState(getInitialBookingRequest);
  const [provider, setProvider] = useState<PublicProviderDetails | null>(null);
  const [reviews, setReviews] = useState<ProviderPublicReview[]>([]);
  const [bookings, setBookings] = useState<TakerConversation[]>([]);
  const [token, setToken] = useState('');
  const [isTaker, setIsTaker] = useState(false);
  const [loading, setLoading] = useState(true);
  const [bookingOpen, setBookingOpen] = useState(initialBookingRequest.isSuggestedRequest);
  const [bookingSubmitting, setBookingSubmitting] = useState(false);
  const [taskDescription, setTaskDescription] = useState(initialBookingRequest.taskDescription);
  const [customerPhone, setCustomerPhone] = useState('');
  const [totalPrice, setTotalPrice] = useState(initialBookingRequest.totalPrice);
  const [scheduledAt, setScheduledAt] = useState('');
  const [reviewRating, setReviewRating] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    let active = true;

    async function loadProvider() {
      try {
        try {
          const details = await fetchProviderDetails(providerId);
          if (!active) return;
          setProvider(details.provider);
          setReviews(details.reviews);
        } catch (failure) {
          if (active) {
            setError(
              failure instanceof Error ? failure.message : 'Unable to load provider details.'
            );
          }
          return;
        }

        const accessToken = localStorage.getItem('gharsewaToken');
        if (!accessToken) return;

        try {
          const profile = await fetchTakerProfile(accessToken);
          if (!active || profile.role !== 'taker') return;
          setToken(accessToken);
          setIsTaker(true);
          setBookings(await fetchTakerBookings(accessToken));
        } catch (failure) {
          if (!active) return;
          if (failure instanceof TakerApiError && failure.status === 401) {
            localStorage.removeItem('gharsewaToken');
          }
          setActionError(
            failure instanceof Error ? failure.message : 'Unable to load your booking history.'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadProvider();
    return () => {
      active = false;
    };
  }, [providerId]);

  const providerBookings = bookings.filter((booking) => booking.provider_id === providerId);
  const chatBooking = providerBookings.find(
    (booking) =>
      ['accepted', 'in_progress', 'completed'].includes(booking.status) && !booking.chat_expired
  );
  const reviewableBooking = providerBookings.find(
    (booking) => booking.status === 'completed' && !booking.has_review
  );
  async function handleBookingSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!provider || !token) {
      setActionError('Sign in with a customer account to book this provider.');
      return;
    }

    setBookingSubmitting(true);
    setActionError('');
    try {
      await createTakerBooking(token, {
        provider_id: provider.id,
        task_description: taskDescription.trim(),
        customer_phone: customerPhone.trim(),
        total_price: Number(totalPrice),
        scheduled_at: new Date(scheduledAt).toISOString()
      });
      toast.success('Booking request sent. Chat will be available after the provider accepts.');
      setTaskDescription('');
      setCustomerPhone('');
      setTotalPrice('');
      setScheduledAt('');
      setBookingOpen(false);
    } catch (failure) {
      setActionError(failure instanceof Error ? failure.message : 'Unable to create the booking.');
    } finally {
      setBookingSubmitting(false);
    }
  }

  async function handleReviewSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || !reviewableBooking || !reviewRating) {
      setActionError(
        !reviewRating
          ? 'Select a star rating before submitting your review.'
          : 'A completed booking is required before you can review this provider.'
      );
      return;
    }

    setReviewSubmitting(true);
    setActionError('');
    try {
      await submitTakerBookingReview(
        token,
        reviewableBooking.id,
        Number(reviewRating),
        reviewComment.trim()
      );
      toast.success('Your review has been submitted.');
      setReviewRating('');
      setReviewComment('');
      try {
        const [details, updatedBookings] = await Promise.all([
          fetchProviderDetails(providerId),
          fetchTakerBookings(token)
        ]);
        setProvider(details.provider);
        setReviews(details.reviews);
        setBookings(updatedBookings);
      } catch (failure) {
        setActionError(
          failure instanceof Error
            ? `Your review was submitted, but the provider details could not be refreshed: ${failure.message}`
            : 'Your review was submitted, but the provider details could not be refreshed.'
        );
      }
    } catch (failure) {
      setActionError(failure instanceof Error ? failure.message : 'Unable to submit your review.');
    } finally {
      setReviewSubmitting(false);
    }
  }

  async function handleChatClick() {
    if (chatBooking) {
      window.location.href = `/messages?bookingId=${encodeURIComponent(String(chatBooking.id))}`;
      return;
    }

    if (!isTaker || !token) {
      setActionError(
        'Sign in with a customer account and book this provider first. Chat is available after the provider accepts.'
      );
      return;
    }

    setActionError('');
    try {
      const latestBookings = await fetchTakerBookings(token);
      setBookings(latestBookings);
      const latestChatBooking = latestBookings.find(
        (booking) =>
          booking.provider_id === providerId &&
          ['accepted', 'in_progress', 'completed'].includes(booking.status) &&
          !booking.chat_expired
      );
      if (latestChatBooking) {
        window.location.href = `/messages?bookingId=${encodeURIComponent(
          String(latestChatBooking.id)
        )}`;
        return;
      }

      const hasPendingBooking = latestBookings.some(
        (booking) => booking.provider_id === providerId && booking.status === 'pending'
      );
      setActionError(
        hasPendingBooking
          ? 'Chat is available after the provider accepts your booking request.'
          : 'Book this provider first. Chat is available after the provider accepts your request.'
      );
    } catch (failure) {
      setActionError(
        failure instanceof Error
          ? `Unable to check your booking status: ${failure.message}`
          : 'Unable to check your booking status.'
      );
    }
  }

  if (loading) {
    return (
      <main
        aria-busy="true"
        className="min-h-[calc(100vh-4.25rem)] bg-slate-50 px-4 py-6 sm:px-6"
      >
        <div className="mx-auto max-w-5xl">
          <p role="status" className="sr-only">
            Loading provider details...
          </p>
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="bg-gradient-to-r from-orange-700 via-orange-600 to-amber-600 px-6 py-7 sm:px-8">
              <div className="flex animate-pulse flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-center gap-4">
                  <div
                    aria-hidden="true"
                    className="h-20 w-20 shrink-0 rounded-full border-4 border-white/40 bg-white/25"
                  />
                  <div className="space-y-3">
                    <div aria-hidden="true" className="h-6 w-40 rounded bg-white/30" />
                    <div aria-hidden="true" className="h-4 w-32 rounded bg-white/20" />
                    <div aria-hidden="true" className="h-4 w-24 rounded bg-white/20" />
                  </div>
                </div>
                <div className="flex gap-2">
                  <div aria-hidden="true" className="h-10 w-32 rounded-full bg-white/30" />
                  <div aria-hidden="true" className="h-10 w-24 rounded-full bg-white/20" />
                </div>
              </div>
            </div>
            <div className="grid gap-6 p-6 sm:grid-cols-[minmax(0,1fr)_minmax(220px,0.65fr)] sm:p-8">
              <div className="animate-pulse space-y-3">
                <div aria-hidden="true" className="h-5 w-48 rounded bg-slate-200" />
                <div aria-hidden="true" className="h-4 w-full max-w-lg rounded bg-slate-100" />
                <div aria-hidden="true" className="h-4 w-3/4 max-w-md rounded bg-slate-100" />
              </div>
              <div
                aria-hidden="true"
                className="h-28 animate-pulse rounded-2xl bg-orange-50"
              />
            </div>
          </section>
          <section
            aria-hidden="true"
            className="mt-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
          >
            <div className="animate-pulse space-y-5">
              <div className="h-5 w-36 rounded bg-slate-200" />
              <div className="h-4 w-64 rounded bg-slate-100" />
              <div className="border-t border-slate-100 pt-5">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-orange-100" />
                  <div className="space-y-2">
                    <div className="h-4 w-28 rounded bg-slate-200" />
                    <div className="h-3 w-20 rounded bg-slate-100" />
                  </div>
                </div>
                <div className="mt-4 h-4 w-3/4 rounded bg-slate-100" />
              </div>
            </div>
          </section>
        </div>
      </main>
    );
  }

  if (!provider) {
    return (
      <main className="min-h-[calc(100vh-4.25rem)] bg-slate-50 px-4 py-12">
        <section className="mx-auto max-w-xl rounded-2xl bg-white p-6 text-center shadow-sm">
          <h1 className="text-xl font-bold text-slate-900">Provider not found</h1>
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
    <main className="min-h-[calc(100vh-4.25rem)] bg-slate-50 px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-5xl">
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="bg-gradient-to-r from-orange-700 via-orange-600 to-amber-600 px-6 py-7 text-white sm:px-8">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-4">
                <ProviderAvatar
                  name={provider.name}
                  photoUrl={resolveImageUrl(provider.profile_pic)}
                  isOnline={provider.is_available}
                  className="h-20 w-20 shrink-0 border-4 border-white/80 text-xl"
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-2xl font-bold">{provider.name}</h1>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-1 text-xs font-semibold text-emerald-50">
                      <BadgeCheck size={14} aria-hidden="true" />
                      Verified
                    </span>
                  </div>
                  <p className="mt-1 text-orange-100">{provider.category_name}</p>
                  <p className="mt-2 flex items-center gap-1.5 text-sm text-orange-100">
                    <MapPin size={15} aria-hidden="true" />
                    {provider.location || 'Location not listed'}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                {isTaker ? (
                  <button
                    type="button"
                    onClick={() => {
                      setBookingOpen(!bookingOpen);
                      setActionError('');
                    }}
                    className="rounded-full bg-white px-4 py-2.5 text-sm font-bold text-orange-600 transition hover:bg-orange-50 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    Book provider
                  </button>
                ) : (
                  <a
                    href={
                      initialBookingRequest.isSuggestedRequest
                        ? `/signin?next=${encodeURIComponent(
                            `${window.location.pathname}${window.location.search}`
                          )}`
                        : '/signin'
                    }
                    className="rounded-full bg-white px-4 py-2.5 text-sm font-bold text-orange-600 transition hover:bg-orange-50"
                  >
                    Sign in to book
                  </a>
                )}
                {chatBooking ? (
                  <a
                    href={`/messages?bookingId=${encodeURIComponent(String(chatBooking.id))}`}
                    className="inline-flex items-center gap-2 rounded-full border border-white/40 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-white/10"
                  >
                    <MessageCircle size={16} aria-hidden="true" />
                    Chat
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleChatClick()}
                    className="inline-flex items-center gap-2 rounded-full border border-white/40 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-white/10"
                  >
                    <MessageCircle size={16} aria-hidden="true" />
                    Chat
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid gap-6 p-6 sm:grid-cols-[minmax(0,1fr)_minmax(220px,0.65fr)] sm:p-8">
            <div>
              <h2 className="text-lg font-bold text-slate-900">About this provider</h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-600">
                {provider.category_description || `${provider.category_name} services.`}
              </p>
            </div>
            <div className="rounded-2xl bg-orange-50 p-5">
              <p className="text-sm font-semibold text-slate-600">Customer rating</p>
              <p className="mt-1 flex items-center gap-2 text-2xl font-bold text-slate-900">
                <span aria-hidden="true" className="text-2xl leading-none text-amber-400">
                  ★
                </span>
                {provider.average_rating.toFixed(1)}
                <span className="text-sm font-medium text-slate-500">
                  ({provider.total_reviews} reviews)
                </span>
              </p>
            </div>
          </div>
        </section>

        {actionError && (
          <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">
            {actionError}
          </p>
        )}
        {bookingOpen && isTaker && (
          <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <h2 className="text-xl font-bold text-slate-900">Request a booking</h2>
            <p className="mt-1 text-sm text-slate-500">
              {provider.is_available
                ? 'Add a short description, your offer, and a preferred date and time.'
                : 'This provider is offline, but you can still send a booking request. Add a short description, your offer, and a preferred date and time.'}
            </p>
            <form onSubmit={handleBookingSubmit} className="mt-5 grid gap-4 sm:grid-cols-2">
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
                  inputMode="tel"
                  autoComplete="tel"
                  required
                  minLength={7}
                  maxLength={20}
                  pattern="^\+?[0-9][0-9\s()-]{6,18}$"
                  title="Use 7 to 20 digits with optional spaces, parentheses, or hyphens."
                  value={customerPhone}
                  onChange={(event) => setCustomerPhone(event.target.value)}
                  placeholder="e.g. 98XXXXXXXX"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800 outline-none focus:border-orange-600 focus:ring-2 focus:ring-orange-100"
                />
              </div>
              <div>
                <label
                  htmlFor="booking-total-price"
                  className="mb-1.5 block text-sm font-semibold text-slate-700"
                >
                  Your offer (रू)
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
              <div className="flex justify-end gap-3 sm:col-span-2">
                <button
                  type="button"
                  onClick={() => setBookingOpen(false)}
                  className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={bookingSubmitting}
                  className="rounded-xl bg-orange-600 px-5 py-2 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
                >
                  {bookingSubmitting ? 'Sending...' : 'Send booking request'}
                </button>
              </div>
            </form>
          </section>
        )}

        <section id="provider-reviews" className="mt-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                Reviews ({provider.total_reviews})
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Feedback from customers who booked this provider.
              </p>
            </div>
            {reviewableBooking ? (
              <form onSubmit={handleReviewSubmit} className="w-full rounded-xl bg-slate-50 p-4 sm:max-w-sm">
                <fieldset>
                  <legend className="mb-1.5 block text-sm font-semibold text-slate-700">
                    Your rating
                  </legend>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((rating) => (
                      <label key={rating} className="group cursor-pointer">
                        <input
                          type="radio"
                          name="provider-review-rating"
                          value={rating}
                          checked={reviewRating === String(rating)}
                          onChange={(event) => setReviewRating(event.target.value)}
                          aria-label={`${rating} ${rating === 1 ? 'star' : 'stars'}`}
                          required
                          className="peer sr-only"
                        />
                        <span
                          aria-hidden="true"
                          className={`inline-flex rounded p-1 text-[42px] leading-none peer-focus-visible:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-orange-500 ${
                            Number(reviewRating) >= rating
                              ? 'text-amber-400'
                              : 'text-slate-300 group-hover:text-amber-300'
                          }`}
                        >
                          ★
                        </span>
                      </label>
                    ))}
                    <span className="ml-2 text-sm text-slate-500">
                      {reviewRating ? `${reviewRating}/5` : 'Select a rating'}
                    </span>
                  </div>
                </fieldset>
                <label
                  htmlFor="provider-review-comment"
                  className="mb-1.5 mt-3 block text-sm font-semibold text-slate-700"
                >
                  Comment (optional)
                </label>
                <textarea
                  id="provider-review-comment"
                  maxLength={1500}
                  rows={3}
                  value={reviewComment}
                  onChange={(event) => setReviewComment(event.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  disabled={reviewSubmitting}
                  className="mt-3 w-full rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
                >
                  {reviewSubmitting ? 'Submitting...' : 'Submit review'}
                </button>
              </form>
            ) : isTaker &&
              !providerBookings.some((booking) => booking.status === 'completed') ? (
              <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
                You can review this provider after a booking is completed.
              </p>
            ) : null}
          </div>
          {reviews.length === 0 ? (
            <p className="mt-6 text-sm text-slate-500">No reviews yet.</p>
          ) : (
            <div className="mt-6 space-y-4">
              {reviews.map((review) => (
                <article key={review.id} className="border-t border-slate-100 pt-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <ProviderAvatar
                        name={review.customer_name}
                        photoUrl={resolveImageUrl(review.customer_profile_pic)}
                        className="h-9 w-9 shrink-0 text-xs"
                      />
                      <div>
                        <p className="text-sm font-semibold text-slate-800">
                          {review.customer_name}
                        </p>
                        <time
                          dateTime={review.created_at}
                          className="text-xs text-slate-500"
                        >
                          {new Date(review.created_at).toLocaleDateString()}
                        </time>
                      </div>
                    </div>
                    <span
                      role="img"
                      aria-label={`${review.rating} out of 5 stars`}
                      className="inline-flex items-center text-base leading-none tracking-wider text-amber-400"
                    >
                      {'★'.repeat(review.rating)}
                    </span>
                  </div>
                  {review.comment && (
                    <p className="mt-3 whitespace-pre-line text-sm leading-6 text-slate-600">
                      {review.comment}
                    </p>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
