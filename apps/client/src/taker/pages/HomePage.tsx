import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  BadgeCheck,
  Facebook,
  Instagram,
  Mail,
  MapPin,
  MessageCircle,
  Music2,
  Search
} from 'lucide-react';
import StarIcon from '../../components/StarIcon.js';
import ProviderAvatar from '../../providers/ProviderAvatar.js';
import { resolveImageUrl } from '../../providers/api.js';
import { useCurrentLocation } from '../../hooks/useCurrentLocation.js';
import { getRegistrationCategories, type ProviderCategory } from '../../services/authService.js';
import FavoriteProviderButton from '../components/FavoriteProviderButton.js';
import { useFavoriteProviders } from '../useFavoriteProviders.js';
import {
  searchProviders,
  type SearchableProvider
} from '../providerSearchApi.js';
import {
  estimateService,
  type EstimateResponse,
  type MatchedProvider
} from '../taskEstimateApi.js';

const highlights = [
  { title: 'Verified pros', detail: 'Approved local service providers' },
  { title: 'Nearby help', detail: 'Find professionals around your area' },
  { title: 'Price guidance', detail: 'See an indicative range before booking' },
  { title: 'Easy booking', detail: 'Connect with trusted professionals' }
];

const nprFormatter = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

export default function HomePage() {
  const [search, setSearch] = useState('');
  const [estimateDescription, setEstimateDescription] = useState('');
  const [nearMe, setNearMe] = useState(false);
  const [providers, setProviders] = useState<SearchableProvider[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [searching, setSearching] = useState(false);
  const [estimating, setEstimating] = useState(false);
  const [estimate, setEstimate] = useState<EstimateResponse | null>(null);
  const [estimateError, setEstimateError] = useState('');
  const [searchError, setSearchError] = useState('');
  const [categories, setCategories] = useState<ProviderCategory[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState('');
  const [nearbyProviders, setNearbyProviders] = useState<SearchableProvider[]>([]);
  const [nearbyProvidersLoading, setNearbyProvidersLoading] = useState(false);
  const [nearbyProvidersError, setNearbyProvidersError] = useState('');
  const currentLocation = useCurrentLocation();
  const favorites = useFavoriteProviders();

  function renderFavoriteButton(providerId: number, providerName: string) {
    return (
      <FavoriteProviderButton
        providerId={providerId}
        providerName={providerName}
        isFavorite={favorites.favoriteIds.has(providerId)}
        disabled={
          favorites.savingProviderIds.has(providerId) ||
          (Boolean(favorites.token) && favorites.loading)
        }
        onToggle={(id) => void favorites.toggleFavorite(id)}
      />
    );
  }

  useEffect(() => {
    const controller = new AbortController();

    async function loadCategories() {
      try {
        const results = await getRegistrationCategories(controller.signal);
        if (!controller.signal.aborted) setCategories(results);
      } catch (failure) {
        if (!controller.signal.aborted) {
          setCategoriesError(
            failure instanceof Error ? failure.message : 'Unable to load service categories.'
          );
        }
      } finally {
        if (!controller.signal.aborted) setCategoriesLoading(false);
      }
    }

    void loadCategories();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const coordinates = currentLocation.coordinates;
    if (!coordinates) return;

    const controller = new AbortController();
    setNearbyProviders([]);
    setNearbyProvidersLoading(true);
    setNearbyProvidersError('');

    async function loadNearbyProviders() {
      try {
        const results = await searchProviders('', coordinates, {
          sort: 'nearest',
          limit: 3,
          signal: controller.signal
        });
        if (!controller.signal.aborted) setNearbyProviders(results);
      } catch (failure) {
        if (!controller.signal.aborted) {
          setNearbyProvidersError(
            failure instanceof Error ? failure.message : 'Unable to load nearby providers.'
          );
        }
      } finally {
        if (!controller.signal.aborted) setNearbyProvidersLoading(false);
      }
    }

    void loadNearbyProviders();
    return () => controller.abort();
  }, [currentLocation.coordinates]);

  async function runProviderSearch(searchText: string, searchNearMe: boolean) {
    setSearching(true);
    setSearchError('');
    setProviders([]);
    setHasSearched(false);

    try {
      let coordinates = null;
      if (searchNearMe) {
        coordinates =
          currentLocation.coordinates ?? (await currentLocation.refresh()).coordinates;
      }
      const results = await searchProviders(searchText, coordinates);
      setProviders(results);
      setHasSearched(true);
    } catch (failure) {
      setSearchError(
        failure instanceof Error ? failure.message : 'Unable to search for providers.'
      );
    } finally {
      setSearching(false);
    }
  }

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void runProviderSearch(search, nearMe);
  }

  async function handleEstimateRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const description = estimateDescription.trim();
    if (description.length < 5) {
      setEstimateError('Describe the service you need in a little more detail.');
      setEstimate(null);
      return;
    }

    setEstimating(true);
    setEstimateError('');
    setEstimate(null);
    try {
      setEstimate(
        await estimateService({
          query: description,
          latitude: currentLocation.coordinates?.latitude ?? null,
          longitude: currentLocation.coordinates?.longitude ?? null,
          city: currentLocation.city
        })
      );
    } catch (failure) {
      setEstimateError(
        failure instanceof Error ? failure.message : 'Unable to estimate this service.'
      );
    } finally {
      setEstimating(false);
    }
  }

  function renderMatchedProvider(provider: MatchedProvider) {
    return (
      <article
        key={provider.id}
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <ProviderAvatar
              name={provider.name}
              photoUrl={resolveImageUrl(provider.profile_pic)}
              className="h-12 w-12 shrink-0 text-sm"
            />
            <div className="min-w-0">
              <h4 className="truncate font-bold text-slate-900">{provider.name}</h4>
              <p className="mt-0.5 truncate text-sm text-slate-600">
                {provider.location || 'Location not listed'}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {renderFavoriteButton(provider.id, provider.name)}
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700">
              <BadgeCheck size={13} aria-hidden="true" />
              Citizenship verified
            </span>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="inline-flex items-center gap-1 text-slate-700">
            <StarIcon size={14} ariaHidden={true} className="fill-amber-400 text-amber-400" />
            {provider.average_rating.toFixed(1)} ({provider.total_reviews}{' '}
            {provider.total_reviews === 1 ? 'review' : 'reviews'})
          </span>
          <span className="text-slate-600">
            {provider.distance_km === null
              ? 'Distance unavailable'
              : `${provider.distance_km.toFixed(1)} km away`}
          </span>
        </div>
        <p className="mt-3 text-xs font-semibold text-orange-800">{provider.service_zone_label}</p>
        <p className="mt-1 text-lg font-bold text-slate-950">
          {provider.service_price_npr === null
            ? `Estimated: Rs ${nprFormatter.format(provider.adjusted_min_npr)} – Rs ${nprFormatter.format(provider.adjusted_max_npr)}`
            : `Provider rate: Rs ${nprFormatter.format(provider.service_price_npr)} per job`}
        </p>
        {provider.service_price_npr !== null && (
          <p className="mt-1 text-xs text-slate-500">
            Estimated for this task: Rs {nprFormatter.format(provider.adjusted_min_npr)} – Rs{' '}
            {nprFormatter.format(provider.adjusted_max_npr)}
          </p>
        )}
        <div className="mt-4 flex gap-2 border-t border-slate-100 pt-3">
          <a
            href={`/providers/${provider.id}/book`}
            className="inline-flex flex-1 items-center justify-center rounded-lg bg-orange-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-orange-700"
          >
            Book
          </a>
          <a
            href={`/providers/${provider.id}/book?request=1&description=${encodeURIComponent(
              estimateDescription.trim()
            )}&price=${Math.round(
              (provider.adjusted_min_npr + provider.adjusted_max_npr) / 2
            )}`}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-orange-200 px-3 py-2 text-sm font-semibold text-orange-800 transition hover:bg-orange-50"
          >
            <MessageCircle size={15} aria-hidden="true" />
            Message
          </a>
        </div>
      </article>
    );
  }

  function handleNearMeToggle() {
    const nextNearMe = !nearMe;
    setNearMe(nextNearMe);
    if (nextNearMe || hasSearched) {
      void runProviderSearch(search, nextNearMe);
    }
  }

  return (
    <main className="bg-slate-50 text-slate-900">
      <section
        id="services"
        className="relative flex min-h-[calc(100svh-6.125rem)] items-center justify-center overflow-hidden bg-gradient-to-br from-slate-50 via-orange-50 to-amber-50 px-4 py-10 sm:px-6 lg:px-8"
      >
        <div className="relative z-10 mx-auto w-full max-w-6xl text-center">
          <h1 className="mx-auto max-w-4xl text-4xl font-bold leading-[1.08] tracking-tight text-slate-950 sm:text-5xl md:text-6xl">
            Ghar ko kaam,
            <br />
            <span className="text-orange-600">bharosa sahit.</span>
          </h1>
          <p className="mx-auto mt-4 max-w-3xl text-base leading-relaxed text-slate-600 sm:text-lg">
            Nepal&apos;s hyper-local home service marketplace. Find trusted local professionals and
            explore indicative price estimates for home services.
          </p>

          <div
            className="mx-auto mt-7 max-w-5xl rounded-3xl border border-slate-200 bg-white p-2 shadow-xl shadow-slate-200/70 sm:rounded-full"
          >
            <form
              onSubmit={handleSearchSubmit}
              role="search"
              className="flex flex-col gap-2 sm:flex-row sm:items-center"
            >
              <label htmlFor="home-service-search" className="sr-only">
                Describe the home service you need
              </label>
              <div className="flex min-w-0 flex-1 items-center gap-3 rounded-full px-3 sm:px-4">
                <Search size={21} className="shrink-0 text-slate-500" aria-hidden="true" />
                <input
                  id="home-service-search"
                  type="search"
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                  }}
                  maxLength={160}
                  placeholder="Fix leaking kitchen sink in Itahari..."
                  className="min-w-0 flex-1 bg-transparent py-3 text-base text-slate-800 outline-none placeholder:text-slate-500 sm:py-3.5"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
                <button
                  type="button"
                  aria-pressed={nearMe}
                  onClick={handleNearMeToggle}
                  disabled={searching}
                  className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 sm:px-4"
                >
                  <MapPin size={18} aria-hidden="true" />
                  Near Me
                  <span
                    className={`relative h-5 w-9 rounded-full transition ${nearMe ? 'bg-orange-600' : 'bg-slate-300'
                      }`}
                    aria-hidden="true"
                  >
                    <span
                      className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition ${nearMe ? 'left-[18px]' : 'left-0.5'
                        }`}
                    />
                  </span>
                </button>
                <button
                  type="submit"
                  disabled={searching}
                  className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-orange-600 px-5 text-sm font-bold text-white shadow-lg shadow-orange-950/25 transition hover:bg-orange-700 sm:px-6 sm:text-base"
                >
                  {searching && (
                    <span
                      aria-hidden="true"
                      className="h-[18px] w-[18px] animate-spin rounded-full border-2 border-white/40 border-t-white"
                    />
                  )}
                  {searching ? 'Searching...' : 'Find taskers'}
                </button>
              </div>
            </form>
          </div>

          <section
            id="service-categories"
            aria-labelledby="service-categories-title"
            className="mx-auto mt-5 max-w-5xl"
          >
            <h2
              id="service-categories-title"
              className="mb-3 text-sm font-semibold text-slate-600"
            >
              Browse service categories
            </h2>
            {categoriesLoading && (
              <p role="status" className="text-sm text-slate-600">
                Loading categories...
              </p>
            )}
            {categoriesError && (
              <p role="alert" className="text-sm text-red-600">
                {categoriesError}
              </p>
            )}
            {!categoriesLoading && !categoriesError && categories.length === 0 && (
              <p className="text-sm text-slate-600">No service categories available yet.</p>
            )}
            <div className="flex flex-wrap justify-center gap-2">
              {categories.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => {
                    setSearch(category.name);
                  }}
                  className="rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 shadow-sm transition hover:border-orange-300 hover:bg-orange-50 hover:text-orange-800"
                >
                  {category.name}
                </button>
              ))}
            </div>
          </section>

          {(searching || hasSearched || searchError) && (
            <section
              id="provider-results"
              aria-labelledby="provider-results-title"
              className="mx-auto mt-6 max-w-5xl scroll-mt-24 text-left"
            >
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-lg sm:p-6">
                <h2 id="provider-results-title" className="text-xl font-bold text-slate-900">
                  {nearMe ? 'Providers near you' : 'Matching providers'}
                </h2>
                {searching && (
                  <p role="status" className="mt-3 text-sm text-slate-600">
                    Searching verified providers...
                  </p>
                )}
                {searchError && (
                  <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">
                    {searchError}
                  </p>
                )}
                {hasSearched && providers.length === 0 && (
                  <p className="mt-3 text-sm text-slate-600">
                    No matching providers found. Try a broader search.
                  </p>
                )}
                {providers.length > 0 && (
                  <>
                    <p className="mt-2 text-sm text-slate-600">
                      Showing {providers.length} provider{providers.length === 1 ? '' : 's'}
                      {providers.length === 30 ? ' (maximum 30)' : ''}.
                    </p>
                    <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {providers.map((provider) => (
                        <article key={provider.id} className="relative">
                          <a
                            href={`/providers/${provider.id}`}
                            className="block rounded-2xl border border-slate-200 bg-white p-4 pr-14 text-slate-800 shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-400"
                          >
                            <div className="flex items-center gap-3">
                              <ProviderAvatar
                                name={provider.name}
                                photoUrl={resolveImageUrl(provider.profile_pic)}
                                className="h-12 w-12 shrink-0 text-sm"
                              />
                              <div className="min-w-0">
                                <h3 className="truncate font-bold">{provider.name}</h3>
                                <p className="truncate text-sm text-orange-600">
                                  {provider.category_name}
                                </p>
                              </div>
                            </div>
                            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                              <span className="inline-flex items-center gap-1">
                                <StarIcon size={14} ariaHidden={true} className="fill-amber-400 text-amber-400" />
                                {provider.average_rating.toFixed(1)} ({provider.total_reviews}{' '}
                                {provider.total_reviews === 1 ? 'review' : 'reviews'})
                              </span>
                              {nearMe && provider.distance_km !== null && (
                                <span>{provider.distance_km.toFixed(1)} km away</span>
                              )}
                            </div>
                            <p className="mt-2 truncate text-xs text-slate-500">
                              {provider.location || 'Location not listed'}
                            </p>
                            <p className="mt-2 text-sm font-semibold text-slate-800">
                              {provider.service_price_npr === null
                                ? 'Price not set'
                                : `Rs ${nprFormatter.format(provider.service_price_npr)} per job`}
                            </p>
                          </a>
                          <div className="absolute right-3 top-3">
                            {renderFavoriteButton(provider.id, provider.name)}
                          </div>
                        </article>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </section>
          )}

          <div
            id="how-it-works"
            className="mx-auto mt-6 grid max-w-5xl grid-cols-2 gap-3 text-left sm:mt-8 sm:grid-cols-4 sm:gap-4"
          >
            {highlights.map((item) => (
              <div
                key={item.title}
                className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm sm:px-5 sm:py-4"
              >
                <p className="text-base font-bold text-slate-900 sm:text-lg">{item.title}</p>
                <p className="mt-1 text-xs font-medium leading-relaxed text-slate-600 sm:text-sm">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
          <section
            aria-labelledby="nearby-providers-title"
            className="mx-auto mt-10 max-w-5xl text-left"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 id="nearby-providers-title" className="flex items-center gap-2 text-2xl font-extrabold text-slate-900">
                  Meet local people
                  <span className="inline-block h-2 w-2 rounded-full bg-orange-500 animate-pulse" />
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Nearby verified professionals, sorted by distance
                  {currentLocation.city ? ` near ${currentLocation.city}` : ''}.
                </p>
              </div>
              <a
                href="/services"
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-orange-500 to-amber-500 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-orange-200 transition hover:from-orange-600 hover:to-amber-600 hover:shadow-lg hover:shadow-orange-200"
              >
                View all
                <ArrowRight size={16} aria-hidden="true" />
              </a>
            </div>

            {currentLocation.coordinates === null && !currentLocation.error && (
              <p role="status" className="mt-4 text-sm text-slate-600">
                Detecting your location to find nearby professionals...
              </p>
            )}
            {currentLocation.coordinates === null && currentLocation.error && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
                <p>{currentLocation.error} Allow location access to see nearby professionals.</p>
                <button
                  type="button"
                  onClick={() => void currentLocation.refresh().catch(() => undefined)}
                  disabled={currentLocation.loading}
                  className="rounded-full border border-amber-300 bg-white px-4 py-2 font-semibold transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {currentLocation.loading ? 'Detecting...' : 'Try again'}
                </button>
              </div>
            )}
            {nearbyProvidersLoading && (
              <p role="status" className="mt-4 text-sm text-slate-600">
                Finding the nearest professionals...
              </p>
            )}
            {nearbyProvidersError && (
              <p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-700">
                {nearbyProvidersError}
              </p>
            )}
            {!nearbyProvidersLoading &&
              !nearbyProvidersError &&
              currentLocation.coordinates !== null &&
              nearbyProviders.length === 0 && (
                <p className="mt-4 rounded-xl border border-dashed border-slate-300 bg-white p-4 text-sm text-slate-600">
                  No verified professionals were found near your location yet.
                </p>
              )}
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {nearbyProviders.map((provider) => (
                <article key={provider.id} className="relative">
                  <a
                    href={`/providers/${provider.id}`}
                    className="block rounded-2xl border border-slate-200 bg-white p-5 pb-10 shadow-sm transition hover:-translate-y-0.5 hover:border-orange-200 hover:shadow-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-400"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <ProviderAvatar
                          name={provider.name}
                          photoUrl={resolveImageUrl(provider.profile_pic)}
                          className="h-14 w-14 shrink-0 text-base"
                        />
                        <div className="min-w-0">
                          <h3 className="truncate font-bold text-slate-900">
                            {provider.name}
                          </h3>
                          <p className="mt-0.5 truncate text-sm font-medium text-orange-700">
                            {provider.category_name}
                          </p>
                        </div>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                        <BadgeCheck size={14} aria-hidden="true" />
                        Verified
                      </span>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 text-sm">
                      {provider.total_reviews > 0 ? (
                        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                          <StarIcon
                            size={15}
                            ariaHidden={true}
                            className="fill-amber-400 text-amber-500"
                          />
                          {provider.average_rating.toFixed(1)}
                          <span className="font-normal text-slate-500">
                            ({provider.total_reviews}{' '}
                            {provider.total_reviews === 1 ? 'review' : 'reviews'})
                          </span>
                        </span>
                      ) : (
                        <span className="font-medium text-slate-500">
                          New - no reviews yet
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 truncate text-slate-500">
                        <MapPin size={12} aria-hidden="true" className="text-slate-400" />
                        {provider.location || 'Location not listed'}
                      </span>
                    </div>
                  </a>
                  <div className="absolute bottom-3 right-3">
                    {renderFavoriteButton(provider.id, provider.name)}
                  </div>
                </article>
              ))}
            </div>
          </section>
        </div>
      </section>
      <section
        id="ai-estimate"
        aria-labelledby="estimate-title"
        className="bg-slate-50 px-4 py-12 sm:px-6 lg:px-8"
      >
        <div className="mx-auto max-w-4xl rounded-3xl border border-orange-100 bg-white p-6 shadow-sm sm:p-8">
          <div>
            <h2 id="estimate-title" className="text-lg font-bold text-slate-950 sm:text-xl">
              Get an indicative estimate
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 sm:text-sm">
              Describe the home service you need to see an estimated price range.
            </p>
          </div>

          <form
            onSubmit={(event) => void handleEstimateRequest(event)}
            className="mt-6 flex flex-col gap-3 sm:flex-row"
          >
            <label htmlFor="estimate-description" className="sr-only">
              Describe the home service you need an estimate for
            </label>
            <input
              id="estimate-description"
              type="text"
              value={estimateDescription}
              onChange={(event) => {
                setEstimateDescription(event.target.value);
                setEstimate(null);
                setEstimateError('');
              }}
              maxLength={160}
              placeholder="e.g. Fix leaking kitchen sink in Itahari"
              className="min-w-0 flex-1 rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-orange-400 focus:ring-2 focus:ring-orange-100"
            />
            <button
              type="submit"
              disabled={estimating}
              className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-orange-600 px-5 text-sm font-bold text-white transition hover:bg-orange-700 disabled:opacity-60"
            >
              {estimating && (
                <span
                  aria-hidden="true"
                  className="h-[18px] w-[18px] animate-spin rounded-full border-2 border-orange-300 border-t-white"
                />
              )}
              {estimating ? 'Estimating...' : 'Get estimate'}
            </button>
          </form>

          {(estimate || estimateError) && (
            <div className="mt-5 text-left">
              {estimateError ? (
                <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm font-medium text-red-700">
                  {estimateError}
                </p>
              ) : estimate ? (
                <div aria-live="polite" className="space-y-5">
                  <section className="rounded-2xl border border-orange-200 bg-gradient-to-br from-orange-50 to-white p-5 sm:p-6">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-100 px-3 py-1 text-xs font-bold text-orange-800">
                          <BadgeCheck size={14} aria-hidden="true" />
                          {estimate.estimate.category_name}
                        </span>
                        <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                          Estimated service price
                        </p>
                        <p className="mt-1 text-xl font-bold text-slate-950 sm:text-2xl">
                          Rs {nprFormatter.format(estimate.estimate.base_min_npr)} – Rs{' '}
                          {nprFormatter.format(estimate.estimate.base_max_npr)}
                        </p>
                      </div>
                      <span className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 shadow-sm">
                        {estimate.estimate.source === 'keyword_fallback'
                          ? 'Keyword estimate'
                          : 'AI estimate'}{' '}
                        · {estimate.estimate.confidence} confidence
                      </span>
                    </div>
                    <p className="mt-3 text-sm font-medium text-slate-700">
                      Estimated duration: {estimate.estimate.estimated_duration}
                    </p>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600">
                      {estimate.estimate.cost_factors}
                    </p>
                    <p className="mt-3 border-t border-orange-100 pt-3 text-xs leading-relaxed text-slate-600">
                      This is an indicative estimate. Payment is settled directly with your
                      provider after the work is completed.
                    </p>
                  </section>

                  {estimate.available_locations.length > 0 && (
                    <section aria-labelledby="estimate-coverage-title">
                      <h3
                        id="estimate-coverage-title"
                        className="text-sm font-bold text-slate-900"
                      >
                        Service available in
                      </h3>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {estimate.available_locations.map((location) => (
                          <span
                            key={location.city}
                            className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
                          >
                            {location.city} ({location.provider_count})
                            {location.distance_km !== null &&
                              ` · ${location.distance_km.toFixed(1)} km`}
                          </span>
                        ))}
                      </div>
                    </section>
                  )}

                  <section aria-labelledby="estimate-providers-title">
                    <div className="flex flex-wrap items-end justify-between gap-2">
                      <div>
                        <h3
                          id="estimate-providers-title"
                          className="text-base font-bold text-slate-950"
                        >
                          Suggested verified providers
                        </h3>
                        {currentLocation.city && (
                          <p className="mt-1 text-xs text-slate-500">
                            Matching services near {currentLocation.city} and nearby areas
                          </p>
                        )}
                      </div>
                    </div>

                    {estimate.providers.length === 0 ? (
                      <p className="mt-3 rounded-xl border border-dashed border-slate-300 bg-white p-4 text-sm text-slate-600">
                        No verified providers were found for this service nearby. Check the
                        locations above for other areas with available providers.
                      </p>
                    ) : (
                      <div className="mt-4 space-y-5">
                        {estimate.providers.some(
                          (provider) => provider.service_zone === 'local'
                        ) && (
                            <div>
                              <h4 className="text-sm font-bold text-emerald-800">
                                Within 5 km · Best local match
                              </h4>
                              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                                {estimate.providers
                                  .filter((provider) => provider.service_zone === 'local')
                                  .map(renderMatchedProvider)}
                              </div>
                            </div>
                          )}
                        {estimate.providers.some(
                          (provider) => provider.service_zone === 'extended'
                        ) && (
                            <div>
                              <h4 className="text-sm font-bold text-orange-800">
                                Beyond 5 km · Distance-adjusted rate
                              </h4>
                              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                                {estimate.providers
                                  .filter((provider) => provider.service_zone === 'extended')
                                  .map(renderMatchedProvider)}
                              </div>
                            </div>
                          )}
                        {estimate.providers.some(
                          (provider) => provider.service_zone === 'location_match'
                        ) && (
                            <div>
                              <h4 className="text-sm font-bold text-slate-700">
                                Providers in your selected area
                              </h4>
                              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                                {estimate.providers
                                  .filter((provider) => provider.service_zone === 'location_match')
                                  .map(renderMatchedProvider)}
                              </div>
                            </div>
                          )}
                        {estimate.providers.some(
                          (provider) => provider.service_zone === 'unknown'
                        ) && (
                            <div>
                              <h4 className="text-sm font-bold text-slate-700">
                                Providers · distance unavailable
                              </h4>
                              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                                {estimate.providers
                                  .filter((provider) => provider.service_zone === 'unknown')
                                  .map(renderMatchedProvider)}
                              </div>
                            </div>
                          )}
                      </div>
                    )}
                  </section>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </section>
      <footer className="bg-slate-950 px-4 pb-8 pt-12 text-orange-50 sm:px-6 sm:pt-16 lg:px-8">
        <div className="mx-auto grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.25fr_1fr_1fr_1fr] lg:gap-8">
          <div className="max-w-md">
            <a href="/" className="inline-flex items-center gap-3" aria-label="GharSewa home">
              <img
                src="/assets/gharsewalogo.png"
                alt=""
                className="h-12 w-12 rounded-xl bg-white p-2 object-contain"
              />
              <span className="text-2xl font-bold tracking-tight text-white">GharSewa</span>
            </a>
            <p className="mt-4 max-w-md text-base leading-relaxed text-orange-100/90">
              Hyper-local home service marketplace built for Nepali households. Verified taskers,
              transparent pricing, and a dispute desk that actually answers.
            </p>
          </div>

          <nav aria-label="Popular services">
            <h2 className="text-sm font-bold uppercase tracking-[0.12em] text-orange-300">
              Popular services
            </h2>
            <ul className="mt-5 space-y-4 text-base font-medium">
              {['Plumbing', 'Cooking / Chef', 'Home Cleaning', 'Beautician'].map((service) => (
                <li key={service}>
                  <a
                    href="/#service-categories"
                    className="transition hover:text-white"
                  >
                    {service}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-label="For taskers">
            <h2 className="text-sm font-bold uppercase tracking-[0.12em] text-orange-300">
              For taskers
            </h2>
            <ul className="mt-5 space-y-4 text-base font-medium">
              <li><a href="/signin" className="transition hover:text-white">Become a tasker</a></li>
              <li><a href="/provider/dashboard" className="transition hover:text-white">Provider dashboard</a></li>
              <li><a href="/provider/profile" className="transition hover:text-white">Verification &amp; KYC</a></li>
              <li><a href="/provider/dashboard" className="transition hover:text-white">Payout schedule</a></li>
            </ul>
          </nav>

          <nav aria-label="Contact support">
            <h2 className="text-sm font-bold uppercase tracking-[0.12em] text-orange-300">
              Contact support
            </h2>
            <address className="mt-5 space-y-4 not-italic text-base font-medium text-orange-50">
              <p className="flex items-center gap-2">
                <MapPin size={17} className="shrink-0 text-orange-400" aria-hidden="true" />
                Jhumka, Sunsari
              </p>
              <a
                href="mailto:gharsewa24@gmail.com"
                className="flex items-center gap-2 transition hover:text-white"
              >
                <Mail size={17} className="shrink-0 text-orange-400" aria-hidden="true" />
                gharsewa24@gmail.com
              </a>
            </address>
            <div role="group" aria-label="Social media" className="mt-6 flex gap-2.5">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/20 text-white">
                <Facebook size={18} aria-hidden="true" />
                <span className="sr-only">Facebook</span>
              </span>
              <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/20 text-white">
                <Instagram size={18} aria-hidden="true" />
                <span className="sr-only">Instagram</span>
              </span>
              <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/20 text-white">
                <Music2 size={18} aria-hidden="true" />
                <span className="sr-only">TikTok</span>
              </span>
              <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/20 text-white">
                <MessageCircle size={18} aria-hidden="true" />
                <span className="sr-only">WhatsApp</span>
              </span>
            </div>
          </nav>
        </div>

        <div className="mx-auto mt-12 flex flex-col gap-4 border-t border-white/15 pt-6 text-sm sm:mt-14 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} GharSewa Pvt. Ltd. · All rights reserved.</p>
          <nav aria-label="Legal" className="flex flex-wrap gap-x-6 gap-y-2">
            <a href="/privacy" className="transition hover:text-white">Privacy</a>
            <a href="/terms" className="transition hover:text-white">Terms</a>
            <a href="/refund-policy" className="transition hover:text-white">Refund policy</a>
          </nav>
        </div>
      </footer>
    </main>
  );
}
