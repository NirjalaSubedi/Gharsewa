import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Facebook,
  Hammer,
  Headphones,
  Instagram,
  LassoSelect,
  LucideIcon,
  Mail,
  MapPin,
  MessageCircle,
  Music2,
  Paintbrush,
  PhoneCall,
  Pencil,
  Search,
  Brush,
  Sparkles,
  Star,
  Wrench,
  Grid,
  Zap,
  ShieldCheck,
  ThumbsUp
} from 'lucide-react';
import StarIcon from '../../components/StarIcon.js';
import ProviderAvatar from '../../providers/ProviderAvatar.js';
import { resolveImageUrl } from '../../providers/api.js';
import { useCurrentLocation } from '../../hooks/useCurrentLocation.js';
import { getRegistrationCategories, type ProviderCategory } from '../../services/authService.js';
import FavoriteProviderButton from '../components/FavoriteProviderButton.js';
import { useFavoriteProviders } from '../useFavoriteProviders.js';
import {
  fetchRecentReviews,
  getProviderCount,
  searchProviders,
  type RecentProviderReview,
  type SearchableProvider
} from '../providerSearchApi.js';
import {
  estimateService,
  type EstimateResponse,
  type MatchedProvider
} from '../taskEstimateApi.js';

const nprFormatter = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

function formatDistanceKm(distanceKm: number | null): string | null {
  if (distanceKm === null) return null;
  if (distanceKm < 1) return `${Math.round(distanceKm * 1000)} m away`;
  return `${distanceKm.toFixed(1)} km away`;
}

// Icon mapper for service categories
const CATEGORY_ICONS: Record<string, LucideIcon> = {
  plumbing: Wrench,
  electrical: Zap,
  carpentry: Hammer,
  cleaning: Sparkles,
  painting: Paintbrush,
  gardening: LassoSelect,
  beauty: Sparkles,
  appliance: Wrench
};

export default function HomePage() {
  const [search, setSearch] = useState('');
  const [locationInput, setLocationInput] = useState('Itahari');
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
  const [totalProviders, setTotalProviders] = useState<number | null>(null);
  const [recentReviews, setRecentReviews] = useState<RecentProviderReview[]>([]);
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

    async function loadStats() {
      try {
        const count = await getProviderCount(controller.signal);
        if (!controller.signal.aborted) setTotalProviders(count);
      } catch (err) {
        console.error('Failed to load provider count:', err);
      }
    }

    void loadCategories();
    void loadStats();

    async function loadRecentReviews() {
      try {
        const reviews = await fetchRecentReviews(controller.signal);
        if (!controller.signal.aborted) setRecentReviews(reviews);
      } catch (failure) {
        if (!controller.signal.aborted) {
          console.error('Failed to load recent reviews:', failure);
        }
      }
    }

    void loadRecentReviews();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const coordinates = currentLocation.coordinates;
    const controller = new AbortController();
    setNearbyProviders([]);
    setNearbyProvidersLoading(true);
    setNearbyProvidersError('');

    async function loadNearbyProviders() {
      try {
        const results = await searchProviders('', coordinates, {
          sort: 'nearest',
          limit: 4,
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

  function scrollToResults() {
    document
      .getElementById('provider-results')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  useEffect(() => {
    if (searching) {
      window.requestAnimationFrame(() => {
        document
          .getElementById('provider-results')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }, [searching]);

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
              Verified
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

  const dynamicCategoryCards = categories.slice(0, 6).map((cat) => {
    const key = cat.name.toLowerCase();
    const IconComp = CATEGORY_ICONS[key] || Wrench;
    return {
      name: cat.name,
      icon: IconComp
    };
  });

  const categoryCards = [
    ...dynamicCategoryCards,
    { name: 'More Services', icon: Grid }
  ];

  const cityDisplay = currentLocation.city || locationInput || 'Itahari';

  return (
    <main className="bg-white text-slate-900 min-h-screen">
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-white">
        <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
          <div className="relative bg-white text-center">
            <h1 className="text-4xl font-extrabold tracking-tight text-slate-950 sm:text-5xl md:text-6xl leading-[1.1]">
              Ghar ko kaam,<br />
              <span className="text-orange-600">bharosa sahit.</span>
            </h1>
            <p className="mt-6 text-base leading-relaxed text-slate-600 sm:text-lg max-w-xl">
              Find trusted local professionals and get your home services done easily in {cityDisplay}.
            </p>

            {/* Search Box Card */}
            <div className="mt-8 w-full max-w-4xl">
              <form
                onSubmit={handleSearchSubmit}
                role="search"
                className="flex flex-col gap-2 rounded-2xl border-2 border-orange-500 bg-white p-2 sm:flex-row sm:items-center sm:gap-0 sm:rounded-2xl transition"
              >
                {/* Search Input */}
                <div className="relative flex min-w-0 flex-1 items-center gap-2.5 px-4 py-2.5">
                  <Search size={20} className="text-slate-400 shrink-0" aria-hidden="true" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search for services "
                    className="w-full bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400"
                  />
                </div>



                {/* Location chip */}
                <button
                  type="button"
                  className="flex items-center justify-between gap-2.5 rounded-full px-4 py-2.5 transition hover:bg-orange-50 sm:shrink-0 sm:justify-start"
                >
                  <span className="flex items-center gap-1.5">
                    <MapPin size={18} className="text-orange-600 shrink-0" aria-hidden="true" />
                    <span className="font-semibold text-slate-800 whitespace-nowrap text-sm">{cityDisplay}</span>
                  </span>
                </button>

                {/* CTA Button */}
                <button
                  type="submit"
                  disabled={searching}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-orange-500 to-orange-600 px-5 py-3 text-sm font-bold text-white transition hover:-translate-y-0.5 focus:outline-none focus:ring-2 focus:ring-orange-400 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-70 disabled:hover:translate-y-0 sm:shrink-0"
                >
                  {searching ? (
                    <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                  ) : null}
                  <span className="whitespace-nowrap">Find Professionals</span>
                </button>
              </form>
            </div>

            {/* Trust Badges */}
            <div className="mt-5 flex flex-wrap items-center justify-center gap-x-3 gap-y-2.5">
              <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-emerald-600">
                <CheckCircle2 size={16} className="text-emerald-500" />
                Verified Professionals
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-red-600">
                <Star size={16} className="fill-amber-400 text-amber-400" />
                Trusted by {totalProviders !== null ? `${totalProviders.toLocaleString('en-IN')}+` : '10K+'} Customers
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Category Icons Row */}
      <section className="bg-white py-6 border-b border-slate-100 px-4 sm:px-6 lg:px-12">
        <div className="mx-auto max-w-7xl">
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-7">
            {categoryCards.map((cat) => {
              return (
                <button
                  key={cat.name}
                  type="button"
                  onClick={() => {
                    if (cat.name === 'More Services') {
                      window.location.href = '/services';
                    } else {
                      setSearch(cat.name);
                      void runProviderSearch(cat.name, nearMe);
                    }
                  }}
                  className="flex items-center justify-center gap-1.5 rounded-2xl bg-orange-50/50 px-4 py-3 text-center transition hover:-translate-y-0.5 hover:bg-orange-100/60 hover:shadow-sm"
                >
                  {cat.name === 'More Services' && <Grid size={16} aria-hidden="true" className="text-orange-600" />}
                  <span className="text-sm font-bold leading-tight text-orange-700">{cat.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Search Results Drawer / Overlay if Search Triggered */}
      {(searching || hasSearched || searchError) && (
        <section
          id="provider-results"
          aria-labelledby="provider-results-title"
          className="mx-auto my-8 max-w-7xl px-4 sm:px-6 lg:px-12"
        >
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-lg sm:p-6">
            <h2 id="provider-results-title" className="text-xl font-bold text-slate-900">
              {nearMe ? 'Providers near you' : `Matching search results for "${search}"`}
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
                No matching providers found. Try searching another category or broad term.
              </p>
            )}
            {providers.length > 0 && (
              <>
                <p className="mt-2 text-sm text-slate-600">
                  Showing {providers.length} provider{providers.length === 1 ? '' : 's'}.
                </p>
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
                  {providers.map((provider) => (
                    <article
                      key={provider.id}
                      className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white p-3 shadow-sm transition hover:-translate-y-1 hover:shadow-md"
                    >
                      <div>
                        <div className="relative h-44 w-full overflow-hidden rounded-xl bg-slate-100 flex items-center justify-center">
                          <a href={`/providers/${provider.id}`} className="block h-full w-full" aria-label={`View ${provider.name}'s profile`}>
                            {provider.profile_pic ? (
                              <img
                                src={resolveImageUrl(provider.profile_pic) || ''}
                                alt={provider.name}
                                className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center">
                                <ProviderAvatar
                                  name={provider.name}
                                  photoUrl={null}
                                  className="h-20 w-20 text-2xl"
                                />
                              </div>
                            )}
                          </a>
                          <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white shadow">
                            <BadgeCheck size={12} />
                            Verified
                          </span>
                        </div>

                        <div className="mt-3">
                          <h3 className="truncate font-bold text-slate-900 text-base">{provider.name}</h3>
                          <p className="text-xs font-semibold text-slate-500 mt-0.5">{provider.category_name}</p>

                          <div className="mt-2 flex items-center gap-1 text-xs font-bold text-slate-800">
                            <StarIcon size={14} ariaHidden={true} className="fill-amber-400 text-amber-400" />
                            <span>{provider.average_rating.toFixed(1)}</span>
                            <span className="font-normal text-slate-500">
                              ({provider.total_reviews} {provider.total_reviews === 1 ? 'review' : 'reviews'})
                            </span>
                          </div>

                          <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                            <MapPin size={12} className="text-slate-400 shrink-0" />
                            <span className="truncate">{provider.location || cityDisplay}</span>
                            {provider.distance_km !== null && (
                              <span>, {provider.distance_km.toFixed(1)} km</span>
                            )}
                          </p>

                          <div className="mt-2 flex items-center justify-between gap-2">
                            <p className="text-sm font-bold text-slate-900">
                              From Rs. {provider.service_price_npr ? nprFormatter.format(provider.service_price_npr) : '500'}
                            </p>
                            {renderFavoriteButton(provider.id, provider.name)}
                          </div>
                        </div>
                      </div>

                      <div className="mt-3 pt-2">
                        <a
                          href={`/providers/${provider.id}`}
                          className="inline-flex w-full items-center justify-center gap-1 rounded-xl border border-orange-200 px-3 py-1.5 text-xs font-bold text-orange-600 transition hover:bg-orange-600 hover:text-white"
                        >
                          View Profile
                          <ArrowRight size={13} />
                        </a>
                      </div>
                    </article>
                  ))}
                </div>
              </>
            )}
          </div>
        </section>
      )}

      {/* Popular Professionals in City Section */}
      <section className="py-10 px-4 sm:px-6 lg:px-12">
        <div className="mx-auto max-w-7xl">
          <div className="flex items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="text-2xl font-extrabold text-slate-900">
                Popular Professionals in {cityDisplay}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-500">
                Trusted experts, ready to help you.
              </p>
            </div>
            <a
              href="/services"
              className="inline-flex items-center gap-1 text-sm font-bold text-orange-600 transition hover:text-orange-700"
            >
              View All Professionals
              <ArrowRight size={16} />
            </a>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
            {/* Show Nearby / Top Professionals */}
            {nearbyProviders.slice(0, 4).map((provider) => (
              <article
                key={provider.id}
                className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white p-3 shadow-sm transition hover:-translate-y-1 hover:shadow-md"
              >
                <div>
                  <div className="relative h-44 w-full overflow-hidden rounded-xl bg-slate-100 flex items-center justify-center">
                    <a href={`/providers/${provider.id}`} className="block h-full w-full" aria-label={`View ${provider.name}'s profile`}>
                      {provider.profile_pic ? (
                        <img
                          src={resolveImageUrl(provider.profile_pic) || ''}
                          alt={provider.name}
                          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center">
                          <ProviderAvatar
                            name={provider.name}
                            photoUrl={null}
                            className="h-20 w-20 text-2xl"
                          />
                        </div>
                      )}
                    </a>
                    <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white shadow">
                      <BadgeCheck size={12} />
                      Verified
                    </span>
                  </div>

                  <div className="mt-3">
                    <h3 className="truncate font-bold text-slate-900 text-base">{provider.name}</h3>
                    <p className="text-xs font-semibold text-slate-500 mt-0.5">{provider.category_name}</p>

                    <div className="mt-2 flex items-center gap-1 text-xs font-bold text-slate-800">
                      <StarIcon size={14} ariaHidden={true} className="fill-amber-400 text-amber-400" />
                      <span>{provider.average_rating.toFixed(1)}</span>
                      <span className="font-normal text-slate-500">
                        ({provider.total_reviews} {provider.total_reviews === 1 ? 'review' : 'reviews'})
                      </span>
                    </div>

                    <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                      <MapPin size={12} className="text-slate-400 shrink-0" />
                      <span className="truncate">{provider.location || cityDisplay}</span>
                      {provider.distance_km !== null && (
                        <span>, {provider.distance_km.toFixed(1)} km</span>
                      )}
                    </p>

                    <div className="mt-2 flex items-center justify-between gap-2">
                      <p className="text-sm font-bold text-slate-900">
                        From Rs. {provider.service_price_npr ? nprFormatter.format(provider.service_price_npr) : '500'}
                      </p>
                      {renderFavoriteButton(provider.id, provider.name)}
                    </div>
                  </div>
                </div>

                <div className="mt-3 pt-2">
                  <a
                    href={`/providers/${provider.id}`}
                    className="inline-flex w-full items-center justify-center gap-1 rounded-xl border border-orange-200 px-3 py-1.5 text-xs font-bold text-orange-600 transition hover:bg-orange-600 hover:text-white"
                  >
                    View Profile
                    <ArrowRight size={13} />
                  </a>
                </div>
              </article>
            ))}

            {/* Default mock/fallback cards if less than 4 live providers */}
            {nearbyProviders.length < 4 &&
              [
                { id: 101, name: 'Rajan Rai', category: 'Plumber', rating: 4.8, reviews: 120, location: 'Itahari, 2 km', price: 'Estimated Price Rs. 500' },
                { id: 102, name: 'Sujan Karki', category: 'Electrician', rating: 4.7, reviews: 98, location: 'Itahari, 1.5 km', price: 'Estimated Price Rs. 400' },
                { id: 103, name: 'Dipesh Lama', category: 'Carpenter', rating: 4.9, reviews: 76, location: 'Itahari, 3 km', price: 'Estimated Price Rs. 600' },
                { id: 104, name: 'Maya Gurung', category: 'Cleaner', rating: 4.8, reviews: 65, location: 'Itahari, 1 km', price: 'Estimated Price Rs. 300' }
              ].slice(0, 4 - nearbyProviders.length).map((fallback) => (
                <article
                  key={fallback.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-3 shadow-sm"
                >
                  <div>
                    <div className="relative h-44 w-full rounded-xl bg-slate-100 flex items-center justify-center overflow-hidden">
                      <ProviderAvatar name={fallback.name} photoUrl={null} className="h-20 w-20 text-2xl" />
                      <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                        <BadgeCheck size={12} />
                        Verified
                      </span>
                    </div>
                    <div className="mt-3">
                      <div className="flex items-center justify-between gap-1">
                        <h3 className="truncate font-bold text-slate-900 text-base">{fallback.name}</h3>
                        <FavoriteProviderButton
                          providerId={fallback.id}
                          providerName={fallback.name}
                          isFavorite={false}
                          disabled
                          onToggle={() => { }}
                        />
                      </div>
                      <p className="text-xs font-semibold text-slate-500 mt-0.5">{fallback.category}</p>
                      <div className="mt-2 flex items-center gap-1 text-xs font-bold text-slate-800">
                        <StarIcon size={14} ariaHidden={true} className="fill-amber-400 text-amber-400" />
                        <span>{fallback.rating}</span>
                        <span className="font-normal text-slate-500">({fallback.reviews} reviews)</span>
                      </div>
                      <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                        <MapPin size={12} className="text-slate-400 shrink-0" />
                        <span className="truncate">{fallback.location}</span>
                      </p>
                      <p className="mt-2 text-sm font-bold text-slate-900">{fallback.price}</p>
                    </div>
                  </div>
                  <div className="mt-3 pt-2">
                    <a
                      href="/services"
                      className="inline-flex w-full items-center justify-center gap-1 rounded-xl border border-orange-200 px-3 py-1.5 text-xs font-bold text-orange-600 transition hover:bg-orange-600 hover:text-white"
                    >
                      View Profile
                      <ArrowRight size={13} />
                    </a>
                  </div>
                </article>
              ))}

            {/* Need Help Card (5th column) */}
            <article className="relative flex flex-col items-center rounded-2xl p-5 text-center shadow-sm overflow-hidden" style={{ backgroundImage: 'url(/assets/contactimage.webp)', backgroundSize: 'cover', backgroundPosition: 'center', backgroundRepeat: 'no-repeat' }}>
              <div className="relative z-10 flex flex-1 flex-col items-center justify-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-100 text-orange-600 mb-3">
                  <Mail size={24} />
                </div>
                <h3 className="text-lg font-bold text-slate-900">Need Help?</h3>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                  Email us for quick support
                </p>
                <p className="mt-3 text-base font-extrabold text-slate-900">
                  gharsewa24@gmail.com
                </p>
              </div>

              <div className="relative z-10 mt-3">
                <a
                  href="mailto:gharsewa24@gmail.com"
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-orange-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-orange-700 shadow-md shadow-orange-600/20"
                >
                  Email Us
                  <ArrowRight size={14} />
                </a>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* AI Price Estimate Section */}
      <section id="ai-estimate" className="bg-white py-12 px-4 sm:px-6 lg:px-12 border-t border-slate-100">
        <div className="mx-auto max-w-4xl rounded-3xl border border-orange-100 bg-transparent p-6 shadow-sm sm:p-8">
          <div>
            <h2 id="estimate-title" className="text-xl font-bold text-slate-950 sm:text-2xl">
              Get an indicative estimate
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 sm:text-sm">
              Describe the home service you need to see an estimated price range before booking.
            </p>
          </div>

          <form
            onSubmit={(event) => void handleEstimateRequest(event)}
            className="mt-6 flex flex-col gap-3 sm:flex-row"
          >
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
              className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-orange-400 focus:ring-2 focus:ring-orange-100"
            />
            <button
              type="submit"
              disabled={estimating}
              className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-orange-600 px-6 text-sm font-bold text-white transition hover:bg-orange-700 disabled:opacity-60 shadow-md shadow-orange-600/20"
            >
              {estimating && (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-orange-300 border-t-white" />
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
                  <section className="rounded-2xl border border-orange-200 bg-white p-5 sm:p-6 shadow-sm">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-100 px-3 py-1 text-xs font-bold text-orange-800">
                          <BadgeCheck size={14} aria-hidden="true" />
                          {estimate.estimate.category_name}
                        </span>
                        <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                          Estimated service price
                        </p>
                        <p className="mt-1 text-2xl font-extrabold text-slate-950 sm:text-3xl">
                          Rs {nprFormatter.format(estimate.estimate.base_min_npr)} – Rs{' '}
                          {nprFormatter.format(estimate.estimate.base_max_npr)}
                        </p>
                      </div>
                      <span className="rounded-full bg-orange-50 px-3 py-1.5 text-xs font-semibold text-orange-700 border border-orange-100">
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
                  </section>

                  {estimate.providers.length > 0 && (
                    <section>
                      <h3 className="text-base font-bold text-slate-950 mb-3">
                        Suggested verified providers
                      </h3>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {estimate.providers.map(renderMatchedProvider)}
                      </div>
                    </section>
                  )}
                </div>
              ) : null}
            </div>
          )}
        </div>
      </section>

      {/* Recent Reviews Section */}
      {recentReviews.length > 0 && (
        <section className="bg-white py-12 px-4 sm:px-6 lg:px-12">
          <div className="mx-auto max-w-5xl">
            <h2 className="text-center text-2xl font-extrabold text-slate-900">
              Latest Reviews
            </h2>
            <p className="mt-1 text-center text-sm text-slate-500">
              What our customers say about our providers
            </p>
            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              {recentReviews.slice(0, 3).map((review) => (
                <article
                  key={review.id}
                  className="flex flex-col rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100"
                >
                  {/* Top row: stars + verified badge */}
                  <div className="flex items-center justify-between">
                    <div className="flex gap-0.5">
                      {Array.from({ length: 5 }, (_, i) => (
                        <StarIcon
                          key={i}
                          size={15}
                          ariaHidden={true}
                          className={i < review.rating ? 'fill-amber-400 text-amber-400' : 'fill-slate-100 text-slate-100'}
                        />
                      ))}
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600">
                      <BadgeCheck size={13} aria-hidden="true" />
                      Verified booking
                    </span>
                  </div>

                  {/* Comment */}
                  <p className="mt-3 flex-1 text-sm leading-relaxed text-slate-700">
                    {review.comment}
                  </p>

                  {/* Bottom: provider profile + category */}
                  <div className="mt-4 flex items-center gap-2.5 border-t border-slate-100 pt-3">
                    <a
                      href={`/providers/${review.provider_id}`}
                      className="inline-flex h-8 w-8 shrink-0 rounded-full"
                      title={`View ${review.provider_name}'s profile`}
                    >
                      <ProviderAvatar
                        name={review.provider_name}
                        photoUrl={resolveImageUrl(review.provider_photo)}
                        className="h-8 w-8 shrink-0 text-[10px]"
                      />
                    </a>
                    <div className="min-w-0">
                      <a
                        href={`/providers/${review.provider_id}`}
                        className="block truncate text-sm font-bold text-slate-900 transition hover:text-orange-600 hover:underline"
                        title={`View ${review.provider_name}'s profile`}
                      >
                        {review.provider_name}
                      </a>
                      <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                        {review.provider_category_name && (
                          <span className="font-medium text-orange-600">
                            {review.provider_category_name}
                          </span>
                        )}
                        <span className="text-slate-400">·</span>
                        <span className="truncate">reviewed by {review.customer_name}</span>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* How It Works Section */}
      <section id="how-it-works" className="scroll-mt-20 bg-slate-50 py-12 px-4 sm:px-6 lg:px-12">
        <div className="mx-auto max-w-7xl">
          <h2 className="text-center text-2xl font-extrabold text-slate-900">
            How It Works
          </h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            <article className="rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-sm">
              <div className="flex justify-center">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-100 text-orange-600">
                  <Search size={20} />
                </span>
              </div>
              <h3 className="mt-3 text-base font-bold text-slate-900">Search</h3>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">
                Explore services or search for the professionals you need near you.
              </p>
            </article>
            <article className="rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-sm">
              <div className="flex justify-center">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-100 text-orange-600">
                  <BadgeCheck size={20} />
                </span>
              </div>
              <h3 className="mt-3 text-base font-bold text-slate-900">Compare & Book</h3>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">
                Check ratings, prices, and availability, then book a verified professional in a few clicks.
              </p>
            </article>
            <article className="rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-sm">
              <div className="flex justify-center">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-100 text-orange-600">
                  <ThumbsUp size={20} />
                </span>
              </div>
              <h3 className="mt-3 text-base font-bold text-slate-900">Done</h3>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">
                Track your bookings, chat with your professional, and rate the service after the work is complete.
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer id="about" className="scroll-mt-20 bg-slate-950 px-4 pb-8 pt-12 text-orange-50 sm:px-6 sm:pt-16 lg:px-12">
        <div className="mx-auto max-w-7xl grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.25fr_1fr_1fr_1fr] lg:gap-8">
          <div className="max-w-md">
            <a href="/" className="inline-flex items-center gap-3" aria-label="GharSewa home">
              <img
                src="/assets/gharsewalogo.png"
                alt="GharSewa"
                className="h-10 w-10 rounded-xl bg-white p-1 object-contain"
              />
              <span className="text-2xl font-bold tracking-tight text-white">GharSewa</span>
            </a>
            <p className="mt-4 text-sm leading-relaxed text-slate-400">
              Hyper-local home service marketplace built for Nepali households. Verified taskers,
              transparent pricing, and quality work guaranteed.
            </p>
          </div>

          <nav aria-label="Popular services">
            <h2 className="text-xs font-bold uppercase tracking-wider text-orange-400">
              Popular services
            </h2>
            <ul className="mt-4 space-y-3 text-sm font-medium text-slate-300">
              {['Plumbing', 'Electrical', 'Home Cleaning', 'Carpentry', 'Painting'].map((service) => (
                <li key={service}>
                  <a href="/services" className="transition hover:text-white">
                    {service}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-label="For taskers">
            <h2 className="text-xs font-bold uppercase tracking-wider text-orange-400">
              For taskers
            </h2>
            <ul className="mt-4 space-y-3 text-sm font-medium text-slate-300">
              <li><a href="/signin" className="transition hover:text-white">Become a tasker</a></li>
              <li><a href="/provider/dashboard" className="transition hover:text-white">Provider dashboard</a></li>
              <li><a href="/provider/profile" className="transition hover:text-white">Verification & KYC</a></li>
            </ul>
          </nav>

          <nav aria-label="Contact support">
            <h2 className="text-xs font-bold uppercase tracking-wider text-orange-400">
              Contact support
            </h2>
            <address className="mt-4 space-y-3 not-italic text-sm font-medium text-slate-300">
              <p className="flex items-center gap-2">
                <MapPin size={16} className="shrink-0 text-orange-400" />
                Itahari / Sunsari, Nepal
              </p>
              <a href="mailto:gharsewa24@gmail.com" className="flex items-center gap-2 transition hover:text-white">
                <Mail size={16} className="shrink-0 text-orange-400" />
                gharsewa24@gmail.com
              </a>
            </address>
          </nav>
        </div>

        <div className="mx-auto max-w-7xl mt-12 flex flex-col gap-4 border-t border-slate-800 pt-6 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} GharSewa Pvt. Ltd. · All rights reserved.</p>
          <div className="flex gap-6">
            <a href="/privacy" className="hover:text-white">Privacy</a>
            <a href="/terms" className="hover:text-white">Terms</a>
          </div>
        </div>
      </footer>
    </main>
  );
}
