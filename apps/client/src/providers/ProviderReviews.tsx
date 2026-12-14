import StarIcon from '../components/StarIcon.js';
import ProviderAvatar from './ProviderAvatar.js';
import type { ProviderReviewSummary } from './types.js';

export default function ProviderReviews({ summary }: { summary: ProviderReviewSummary }) {
  return (
    <section id="provider-reviews" className="card scroll-mt-24 p-5 sm:p-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Reviews & ratings</h2>
          <p className="mt-1 text-sm text-slate-500">Feedback from your customers</p>
        </div>
        <div className="flex items-center gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-amber-800">
          <StarIcon size={20} fill="currentColor" ariaHidden={true} className="text-amber-400" />
          <span className="text-xl font-bold">{summary.average_rating.toFixed(1)}</span>
          <span className="text-xs">{summary.total_reviews} reviews</span>
        </div>
      </div>
      {summary.reviews.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-500">Reviews will appear here after customers rate completed tasks.</p>
      ) : (
        <ul className="mt-5 divide-y divide-slate-100">
          {summary.reviews.map((review) => (
            <li key={review.id} className="py-4 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-2 font-semibold text-slate-900">
                  <ProviderAvatar
                    name={review.customer_name}
                    photoUrl={review.customer_profile_pic}
                    className="h-8 w-8 text-xs"
                  />
                  {review.customer_name}
                </p>
                <time className="text-xs text-slate-500" dateTime={review.created_at}>
                  {new Date(review.created_at).toLocaleDateString()}
                </time>
              </div>
              <div
                className="mt-1 flex items-center gap-0.5 text-amber-400"
                role="img"
                aria-label={`${review.rating} out of 5 stars`}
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
              </div>
              <p className="mt-1 text-sm text-slate-600">{review.comment || 'No written comment.'}</p>
              <p className="mt-1 text-xs text-slate-400">Task: {review.booking_title}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
