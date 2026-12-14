import { Heart, MapPin } from 'lucide-react';
import StarIcon from '../../components/StarIcon.js';
import ProviderAvatar from '../../providers/ProviderAvatar.js';
import { resolveImageUrl } from '../../providers/api.js';
import FavoriteProviderButton from '../components/FavoriteProviderButton.js';
import { useFavoriteProviders } from '../useFavoriteProviders.js';

const nprFormatter = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

export default function TakerFavoritesPage() {
  const {
    error,
    favoriteProviders,
    isTaker,
    loading,
    savingProviderIds,
    token,
    toggleFavorite
  } = useFavoriteProviders();

  return (
    <main className="min-h-[calc(100vh-4.25rem)] bg-slate-50 px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <header>
          <p className="inline-flex items-center gap-2 text-sm font-bold uppercase tracking-[0.12em] text-orange-700">
            <Heart size={16} aria-hidden="true" />
            Saved providers
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
            Your favorites
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Keep trusted local professionals close for your next booking.
          </p>
        </header>

        {error && (
          <p role="alert" className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-700">
            {error}
          </p>
        )}
        {loading && (
          <p role="status" className="mt-6 text-sm text-slate-600">
            Loading your favorite providers...
          </p>
        )}
        {!token && (
          <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6">
            <p className="font-semibold text-slate-900">Sign in to view your favorites.</p>
            <a
              href="/signin"
              className="mt-4 inline-flex rounded-full bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700"
            >
              Sign in
            </a>
          </div>
        )}
        {!loading && token && !isTaker && !error && (
          <p className="mt-6 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
            Favorites are available for customer accounts.
          </p>
        )}
        {!loading && token && isTaker && favoriteProviders.length === 0 && !error && (
          <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
            <p className="font-semibold text-slate-800">No favorite providers yet.</p>
            <p className="mt-2 text-sm text-slate-600">
              Tap the heart on a provider to save them here.
            </p>
            <a
              href="/services"
              className="mt-4 inline-flex rounded-full border border-orange-200 px-4 py-2 text-sm font-semibold text-orange-800 hover:bg-orange-50"
            >
              Browse services
            </a>
          </div>
        )}
        {favoriteProviders.length > 0 && (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {favoriteProviders.map((provider) => (
              <article
                key={provider.id}
                className="relative rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="absolute right-4 top-4">
                  <FavoriteProviderButton
                    providerId={provider.id}
                    providerName={provider.name}
                    isFavorite
                    disabled={savingProviderIds.has(provider.id)}
                    onToggle={(providerId) => void toggleFavorite(providerId)}
                  />
                </div>
                <a
                  href={`/providers/${provider.id}`}
                  className="flex items-center gap-3 pr-12"
                >
                  <ProviderAvatar
                    name={provider.name}
                    photoUrl={resolveImageUrl(provider.profile_pic)}
                    className="h-14 w-14 shrink-0 text-base"
                  />
                  <div className="min-w-0">
                    <h2 className="truncate font-bold text-slate-900">{provider.name}</h2>
                    <p className="truncate text-sm text-orange-700">{provider.category_name}</p>
                  </div>
                </a>
                <div className="mt-5 flex items-center justify-between gap-3 border-t border-slate-100 pt-4 text-sm">
                  <span className="inline-flex items-center gap-1 text-slate-700">
                    <StarIcon
                      size={15}
                      ariaHidden={true}
                      className="fill-amber-400 text-amber-400"
                    />
                    {provider.average_rating.toFixed(1)} ({provider.total_reviews})
                  </span>
                  <span className="inline-flex min-w-0 items-center gap-1 truncate text-slate-500">
                    <MapPin size={14} aria-hidden="true" />
                    {provider.location || 'Location not listed'}
                  </span>
                </div>
                <p className="mt-3 text-sm font-semibold text-slate-800">
                  {provider.service_price_npr === null
                    ? 'Price not set'
                    : `Rs ${nprFormatter.format(provider.service_price_npr)} per job`}
                </p>
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
