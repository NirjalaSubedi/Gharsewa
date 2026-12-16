import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  BadgeCheck,
  Banknote,
  BriefcaseBusiness,
  CheckCircle2,
  Flag,
  MapPin,
  MessageCircle,
  MoreVertical,
  ShieldCheck,
  Users
} from 'lucide-react';
import { toast } from 'react-toastify';
import StarIcon from '../../components/StarIcon.js';
import ProviderAvatar from '../../providers/ProviderAvatar.js';
import { resolveImageUrl } from '../../providers/api.js';
import {
  fetchTakerBookings,
  fetchTakerProfile,
  submitTakerBookingReview,
  submitTakerProviderReport,
  TakerApiError,
  type TakerConversation
} from '../api.js';
import {
  fetchProviderDetails,
  type ProviderPublicReview,
  type PublicProviderDetails
} from '../providerSearchApi.js';

export default function ProviderDetailPage({ providerId }: { providerId: number }) {
  const [provider, setProvider] = useState<PublicProviderDetails | null>(null);
  const [reviews, setReviews] = useState<ProviderPublicReview[]>([]);
  const [bookings, setBookings] = useState<TakerConversation[]>([]);
  const [token, setToken] = useState('');
  const [isTaker, setIsTaker] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [reviewRating, setReviewRating] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportSubmitted, setReportSubmitted] = useState(false);
  const [reportFormOpen, setReportFormOpen] = useState(false);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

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
          if (!active) return;
          if (profile.role === 'admin') {
            setIsAdmin(true);
            return;
          }
          if (profile.role !== 'taker') return;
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

  async function handleProviderReportSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || !isTaker) return;

    setReportSubmitting(true);
    setActionError('');
    try {
      await submitTakerProviderReport(token, providerId, reportReason.trim());
      setReportSubmitted(true);
      setReportFormOpen(false);
      setReportReason('');
      toast.success('Your report has been sent to the admin team.');
    } catch (failure) {
      setActionError(failure instanceof Error ? failure.message : 'Unable to report this provider.');
    } finally {
      setReportSubmitting(false);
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
          <section className="p-5 text-slate-900 sm:p-7">
            <div className="flex animate-pulse flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-4">
                <div
                  aria-hidden="true"
                  className="h-20 w-20 shrink-0 rounded-full bg-slate-200"
                />
                <div className="space-y-3">
                  <div aria-hidden="true" className="h-6 w-40 rounded bg-slate-200" />
                  <div aria-hidden="true" className="h-4 w-32 rounded bg-slate-200" />
                  <div aria-hidden="true" className="h-4 w-24 rounded bg-slate-200" />
                </div>
              </div>
              <div className="flex gap-2">
                <div aria-hidden="true" className="h-10 w-32 rounded-full bg-slate-200" />
                <div aria-hidden="true" className="h-10 w-24 rounded-full bg-slate-200" />
              </div>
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
    <main className="min-h-[calc(100vh-4.25rem)] px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-6xl space-y-4">
        <section className="p-5 text-slate-900 sm:p-7">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-4 sm:gap-5">
              <ProviderAvatar
                name={provider.name}
                photoUrl={resolveImageUrl(provider.profile_pic)}
                className="h-[76px] w-[76px] shrink-0 text-xl sm:h-20 sm:w-20"
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl font-bold sm:text-3xl">{provider.name}</h1>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50/80 px-2.5 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200/80">
                    <BadgeCheck size={14} aria-hidden="true" />
                    Verified
                  </span>
                </div>
                <p className="mt-1 flex items-center gap-2 text-sm text-slate-700 sm:text-base">
                  <BriefcaseBusiness size={15} aria-hidden="true" />
                  {provider.category_name}
                </p>
                <p className="mt-1.5 flex items-center gap-2 text-sm text-slate-600">
                  <MapPin size={15} aria-hidden="true" />
                  {provider.location || 'Location not listed'}
                </p>
                <p className="mt-1.5 flex items-center gap-2 text-sm font-semibold text-orange-700">
                  <Banknote size={15} aria-hidden="true" />
                  {provider.service_price_npr === null
                    ? 'Price not set'
                    : `Rs ${provider.service_price_npr.toLocaleString('en-IN')} per job`}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2 sm:justify-end">
              {!isAdmin && (
                isTaker ? (
                  <a
                    href={`/providers/${provider.id}/book`}
                    className="rounded-full bg-orange-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm shadow-orange-900/10 transition hover:bg-orange-700"
                  >
                    Book provider
                  </a>
                ) : (
                  <a
                    href={`/signin?next=${encodeURIComponent(`/providers/${provider.id}/book`)}`}
                    className="rounded-full bg-orange-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm shadow-orange-900/10 transition hover:bg-orange-700"
                  >
                    Sign in to book
                  </a>
                )
              )}
              {!isAdmin && (
                chatBooking ? (
                  <a
                    href={`/messages?bookingId=${encodeURIComponent(String(chatBooking.id))}`}
                    className="inline-flex items-center gap-2 rounded-full border border-orange-200/80 bg-white/35 px-5 py-2.5 text-sm font-bold text-orange-800 transition hover:bg-orange-50/80"
                  >
                    <MessageCircle size={16} aria-hidden="true" />
                    Chat
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleChatClick()}
                    className="inline-flex items-center gap-2 rounded-full border border-orange-200/80 bg-white/35 px-5 py-2.5 text-sm font-bold text-orange-800 transition hover:bg-orange-50/80"
                  >
                    <MessageCircle size={16} aria-hidden="true" />
                    Chat
                  </button>
                )
              )}
              {!isAdmin && isTaker && !reportSubmitted && (
                <div className="relative" ref={menuRef}>
                  <button
                    type="button"
                    aria-label="More actions"
                    aria-haspopup="true"
                    aria-expanded={menuOpen}
                    onClick={() => setMenuOpen((o) => !o)}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-orange-200/80 bg-white/35 text-orange-800 transition hover:bg-orange-50/80"
                  >
                    <MoreVertical size={18} aria-hidden="true" />
                  </button>
                  {menuOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 top-full z-20 mt-1 w-48 overflow-hidden rounded-xl border border-red-100 bg-white shadow-lg"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setReportFormOpen(true);
                          setMenuOpen(false);
                        }}
                        className="flex w-full items-center gap-2 px-4 py-2.5 text-sm font-semibold text-red-700 transition hover:bg-red-50"
                      >
                        <Flag size={15} aria-hidden="true" />
                        Report provider
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
          {isTaker && reportFormOpen && !reportSubmitted && (
            <form
              onSubmit={handleProviderReportSubmit}
              className="mt-5 max-w-xl rounded-xl border border-red-100 bg-red-50/60 p-4"
            >
              <label htmlFor="provider-report-reason" className="mb-1.5 block text-sm font-semibold text-slate-800">
                Why are you reporting this provider?
              </label>
              <textarea
                id="provider-report-reason"
                required
                minLength={10}
                maxLength={2000}
                rows={4}
                value={reportReason}
                onChange={(event) => setReportReason(event.target.value)}
                placeholder="Describe the issue (at least 10 characters)."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={reportSubmitting || reportReason.trim().length < 10}
                className="mt-3 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {reportSubmitting ? 'Sending report...' : 'Send report'}
              </button>
            </form>
          )}
        </section>

        <section className="p-5 sm:p-6">
          <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_minmax(240px,0.55fr)] sm:items-center">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                About this provider
              </h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-600">
                {provider.category_description || `${provider.category_name} services.`}
              </p>
            </div>
            <div className="flex items-center justify-between gap-4 rounded-2xl bg-orange-50 px-5 py-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Customer rating
                </p>
                <p className="mt-1 flex items-center gap-2 text-3xl font-bold text-slate-900">
                  {provider.average_rating.toFixed(1)}
                </p>
              </div>
              <div className="border-l border-orange-200 pl-4">
                <p className="text-xs font-medium text-slate-600">Reviews</p>
                <p className="mt-1 text-lg font-bold text-orange-700">
                  {provider.total_reviews.toLocaleString()}
                </p>
                <p className="text-xs text-slate-500">customer ratings</p>
              </div>
            </div>
          </div>
        </section>

        <section aria-label="Provider details" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <article className="flex items-center gap-3 rounded-2xl border border-orange-100 bg-orange-50 p-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-100 text-orange-700">
              <BriefcaseBusiness size={21} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-lg font-bold text-slate-900">Service</p>
              <p className="truncate text-xs text-slate-600">{provider.category_name}</p>
            </div>
          </article>
          <article className="flex items-center gap-3 rounded-2xl border border-orange-100 bg-white p-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-100 text-orange-700">
              <Users size={21} aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg font-bold text-slate-900">
                {provider.total_reviews.toLocaleString()}
              </p>
              <p className="text-xs text-slate-600">Customer reviews</p>
            </div>
          </article>
          <article className="flex items-center gap-3 rounded-2xl border border-blue-100 bg-blue-50 p-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
              <CheckCircle2 size={21} aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg font-bold text-slate-900">
                {provider.completed_work_count.toLocaleString()}
              </p>
              <p className="text-xs text-slate-600">Completed jobs</p>
            </div>
          </article>
          <article className="flex items-center gap-3 rounded-2xl border border-emerald-100 bg-emerald-50 p-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <ShieldCheck size={21} aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg font-bold text-slate-900">Verified</p>
              <p className="text-xs text-slate-600">Identity approved</p>
            </div>
          </article>
        </section>

        {actionError && (
          <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">
            {actionError}
          </p>
        )}
        <section
          id="provider-reviews"
          className="p-5 sm:p-6"
        >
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
              <form onSubmit={handleReviewSubmit} className="w-full rounded-xl bg-orange-50 p-4 sm:max-w-sm">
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
                          className={`inline-flex rounded p-1 text-[42px] leading-none peer-focus-visible:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-orange-500 ${Number(reviewRating) >= rating
                            ? 'text-amber-400'
                            : 'text-amber-200 group-hover:text-amber-300'
                            }`}
                        >
                          <StarIcon
                            size={38}
                            ariaHidden={true}
                            fill="currentColor"
                            className={Number(reviewRating) >= rating ? '' : 'text-amber-200'}
                          />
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
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {reviews.map((review) => (
                <article
                  key={review.id}
                  className="p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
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
                      className="inline-flex items-center gap-0.5 text-amber-400"
                    >
                      {Array.from({ length: 5 }, (_, index) => (
                        <StarIcon
                          key={index}
                          size={16}
                          ariaHidden={true}
                          fill="currentColor"
                          className={index < review.rating ? '' : 'text-amber-200'}
                        />
                      ))}
                    </span>
                  </div>
                  {review.comment && (
                    <p className="mt-3 border-t border-slate-200 pt-3 text-sm leading-6 text-slate-600">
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
