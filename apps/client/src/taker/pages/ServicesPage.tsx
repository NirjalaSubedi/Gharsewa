import { useEffect, useRef, useState } from 'react';
import { BadgeCheck } from 'lucide-react';
import StarIcon from '../../components/StarIcon.js';
import ProviderAvatar from '../../providers/ProviderAvatar.js';
import { resolveImageUrl } from '../../providers/api.js';
import { getRegistrationCategories, type ProviderCategory } from '../../services/authService.js';
import FavoriteProviderButton from '../components/FavoriteProviderButton.js';
import { searchProviders, type SearchableProvider } from '../providerSearchApi.js';
import { useFavoriteProviders } from '../useFavoriteProviders.js';

const providersPerPage = 30;
const nprFormatter = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

function getInitialCategoryId(): number | null {
  try {
    const param = new URLSearchParams(window.location.search).get('category');
    const parsed = param ? Number(param) : null;
    return parsed && Number.isInteger(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

export default function ServicesPage() {
  const [categories, setCategories] = useState<ProviderCategory[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(getInitialCategoryId);
  const [providers, setProviders] = useState<SearchableProvider[]>([]);
  const [providersLoading, setProvidersLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [providersError, setProvidersError] = useState('');
  const [hasMore, setHasMore] = useState(false);
  const favorites = useFavoriteProviders();
  const selectedCategoryIdRef = useRef(selectedCategoryId);
  selectedCategoryIdRef.current = selectedCategoryId;

  useEffect(() => {
    const controller = new AbortController();

    async function loadCategories() {
      try {
        const results = await getRegistrationCategories(controller.signal);
        if (!controller.signal.aborted) {
          setCategories(results);
        }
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
    const categoryId = selectedCategoryId;

    const controller = new AbortController();
    setProviders([]);
    setProvidersError('');
    setHasMore(false);
    setProvidersLoading(true);
    setLoadingMore(false);

    async function loadProviders(categoryId: number | null) {
      try {
        const results = await searchProviders('', null, {
          limit: providersPerPage,
          signal: controller.signal,
          ...(categoryId === null ? {} : { categoryId })
        });
        if (!controller.signal.aborted) {
          setProviders(results);
          setHasMore(results.length === providersPerPage);
        }
      } catch (failure) {
        if (!controller.signal.aborted) {
          setProvidersError(
            failure instanceof Error ? failure.message : 'Unable to load service providers.'
          );
        }
      } finally {
        if (!controller.signal.aborted) setProvidersLoading(false);
      }
    }

    void loadProviders(categoryId);
    return () => controller.abort();
  }, [selectedCategoryId]);

  async function loadMoreProviders() {
    const categoryId = selectedCategoryId;
    if (loadingMore) return;

    setLoadingMore(true);
    setProvidersError('');
    try {
      const results = await searchProviders('', null, {
        limit: providersPerPage,
        offset: providers.length,
        ...(categoryId === null ? {} : { categoryId })
      });
      if (selectedCategoryIdRef.current === categoryId) {
        setProviders((currentProviders) => [...currentProviders, ...results]);
        setHasMore(results.length === providersPerPage);
      }
    } catch (failure) {
      if (selectedCategoryIdRef.current === categoryId) {
        setProvidersError(
          failure instanceof Error ? failure.message : 'Unable to load more service providers.'
        );
      }
    } finally {
      setLoadingMore(false);
    }
  }

  const selectedCategory = categories.find((category) => category.id === selectedCategoryId);
  const selectedCategoryName = selectedCategory?.name ?? 'All services';

  return (
    <main className="min-h-[calc(100vh-4.25rem)] bg-slate-50 px-4 pb-8 pt-4 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <header className="mt-6">
          <p className="text-sm font-bold uppercase tracking-[0.12em] text-orange-700">
            Find trusted local help
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
            Search all services
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">
            Choose a service to see verified professionals who provide it.
          </p>
        </header>

        <section aria-labelledby="all-services-title" className="mt-8">
          <h2 id="all-services-title" className="text-lg font-bold text-slate-900">
            All services
          </h2>
          {categoriesLoading && (
            <p role="status" className="mt-4 text-sm text-slate-600">
              Loading services...
            </p>
          )}
          {categoriesError && (
            <p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-700">
              {categoriesError}
            </p>
          )}
          {!categoriesLoading && !categoriesError && categories.length === 0 && (
            <p className="mt-4 text-sm text-slate-600">No services are available yet.</p>
          )}
          {categories.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                aria-pressed={selectedCategoryId === null}
                onClick={() => {
                  setSelectedCategoryId(null);
                  history.replaceState(null, '', '/services');
                }}
                className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${selectedCategoryId === null
                  ? 'border-orange-600 bg-orange-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-orange-300 hover:bg-orange-50'
                  }`}
              >
                All services
              </button>
              {categories.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  aria-pressed={selectedCategoryId === category.id}
                  onClick={() => {
                    setSelectedCategoryId(category.id);
                    history.replaceState(null, '', `/services?category=${category.id}`);
                  }}
                  className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${selectedCategoryId === category.id
                    ? 'border-orange-600 bg-orange-600 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-orange-300 hover:bg-orange-50'
                    }`}
                >
                  {category.name}
                </button>
              ))}
            </div>
          )}
        </section>

        {(selectedCategoryId === null || selectedCategory) && (
          <section aria-labelledby="service-providers-title" className="mt-8">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 id="service-providers-title" className="text-xl font-bold text-slate-900">
                  {selectedCategoryName} professionals
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  {selectedCategory
                    ? 'Verified providers available for this service.'
                    : 'Verified providers available across all services.'}
                </p>
              </div>
              {!providersLoading && (
                <p className="text-sm text-slate-500">
                  {providers.length} professional{providers.length === 1 ? '' : 's'}
                </p>
              )}
            </div>

            {providersLoading && (
              <p role="status" className="mt-5 text-sm text-slate-600">
                Loading {selectedCategoryName.toLowerCase()} professionals...
              </p>
            )}
            {providersError && (
              <p role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-700">
                {providersError}
              </p>
            )}
            {!providersLoading && !providersError && providers.length === 0 && (
              <p className="mt-5 rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-600">
                {selectedCategory
                  ? 'No verified professionals are listed for this service yet.'
                  : 'No verified professionals are listed yet.'}
              </p>
            )}

            {providers.length > 0 && (
              <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {providers.map((provider) => (
                  <article key={provider.id} className="relative">
                    <a
                      href={`/providers/${provider.id}`}
                      className="group block rounded-2xl border border-slate-200 bg-white p-5 pr-16 shadow-sm transition hover:-translate-y-1 hover:border-orange-200 hover:shadow-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <ProviderAvatar
                          name={provider.name}
                          photoUrl={resolveImageUrl(provider.profile_pic)}
                          className="h-14 w-14 shrink-0 text-base"
                        />
                        <div className="min-w-0">
                          <h3 className="truncate font-bold text-slate-900">{provider.name}</h3>
                          <p className="truncate text-sm text-slate-600">{provider.category_name}</p>
                          <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700">
                            <BadgeCheck size={14} aria-hidden="true" />
                            Verified
                          </span>
                        </div>
                      </div>
                      <div className="mt-5 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
                        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700">
                          <StarIcon
                            size={15}
                            ariaHidden={true}
                            className="fill-amber-400 text-amber-400"
                          />
                          {provider.average_rating.toFixed(1)}
                          <span className="font-normal text-slate-500">
                            ({provider.total_reviews}{' '}
                            {provider.total_reviews === 1 ? 'review' : 'reviews'})
                          </span>
                        </span>
                        <span className="truncate text-sm text-slate-500">
                          {provider.location || 'Location not listed'}
                        </span>
                      </div>
                      <p className="mt-3 text-sm font-semibold text-slate-800">
                        {provider.service_price_npr === null
                          ? 'Price not set'
                          : `Rs ${nprFormatter.format(provider.service_price_npr)} per job`}
                      </p>
                      <p className="mt-4 text-sm font-semibold text-orange-700 group-hover:text-orange-900">
                        View provider profile
                      </p>
                    </a>
                    <div className="absolute right-4 top-4">
                      <FavoriteProviderButton
                        providerId={provider.id}
                        providerName={provider.name}
                        isFavorite={favorites.favoriteIds.has(provider.id)}
                        disabled={
                          favorites.savingProviderIds.has(provider.id) ||
                          (Boolean(favorites.token) && favorites.loading)
                        }
                        onToggle={(providerId) => void favorites.toggleFavorite(providerId)}
                      />
                    </div>
                  </article>
                ))}
              </div>
            )}

            {hasMore && (
              <button
                type="button"
                onClick={() => void loadMoreProviders()}
                disabled={loadingMore}
                className="mt-6 rounded-full border border-orange-200 bg-white px-5 py-2.5 text-sm font-semibold text-orange-800 transition hover:bg-orange-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loadingMore ? 'Loading...' : 'Load more professionals'}
              </button>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
