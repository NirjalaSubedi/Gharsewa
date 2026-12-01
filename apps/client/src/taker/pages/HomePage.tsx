import { useEffect, useState, type FormEvent } from 'react';
import {
  Facebook,
  Instagram,
  MapPin,
  MessageCircle,
  Music2,
  Phone,
  Search,
  Star,
  Zap
} from 'lucide-react';
import ProviderAvatar from '../../providers/ProviderAvatar.js';
import { resolveImageUrl } from '../../providers/api.js';
import { useCurrentLocation } from '../../hooks/useCurrentLocation.js';
import { getRegistrationCategories, type ProviderCategory } from '../../services/authService.js';
import { searchProviders, type SearchableProvider } from '../providerSearchApi.js';

const highlights = [
  { title: 'Verified', detail: 'local service providers' },
  { title: 'Itahari + Dharan', detail: 'home help close to you' },
  { title: 'AI estimates', detail: 'understand costs before booking' },
  { title: 'Simple booking', detail: 'trusted help, made easier' }
];

export default function HomePage() {
  const [search, setSearch] = useState('');
  const [nearMe, setNearMe] = useState(false);
  const [providers, setProviders] = useState<SearchableProvider[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [categories, setCategories] = useState<ProviderCategory[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState('');
  const currentLocation = useCurrentLocation();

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

  function handleNearMeToggle() {
    const nextNearMe = !nearMe;
    setNearMe(nextNearMe);
    if (nextNearMe || hasSearched) {
      void runProviderSearch(search, nextNearMe);
    }
  }

  return (
    <main className="bg-slate-950 text-white">
      <section
        id="services"
        className="relative flex min-h-[calc(100svh-6.125rem)] items-center justify-center overflow-hidden bg-slate-950 px-4 py-2 sm:px-6 lg:px-8"
      >
        <div
          aria-hidden="true"
          className="absolute inset-0 z-0 bg-cover bg-center"
          style={{
            backgroundImage:
              "linear-gradient(180deg, rgba(2, 8, 23, 0.24), rgba(2, 8, 23, 0.42)), url('/assets/bgImage.png')"
          }}
        />

        <div className="relative z-10 mx-auto w-full max-w-6xl text-center">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-sm font-medium text-blue-50 shadow-lg backdrop-blur-md">
            <span className="h-2.5 w-2.5 rounded-full bg-blue-400 shadow-[0_0_12px_rgba(96,165,250,0.9)]" />
            Trusted home services near you
          </div>

          <h1 className="mx-auto max-w-4xl text-4xl font-bold leading-[1.08] tracking-tight text-white sm:text-5xl md:text-6xl">
            Ghar ko kaam,
            <br />
            bharosa sahit.
          </h1>
          <p className="mx-auto mt-2 max-w-3xl text-base leading-relaxed text-blue-100/90 sm:text-lg">
            Nepal&apos;s hyper-local home service marketplace. Describe the job in Nepali or English,
            get an AI price estimate, and find trusted local professionals.
          </p>

          <div
            id="ai-estimate"
            className="mx-auto mt-5 max-w-4xl rounded-[1.6rem] bg-white p-2 shadow-2xl shadow-black/30 sm:rounded-full"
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
                  onChange={(event) => setSearch(event.target.value)}
                  maxLength={160}
                  placeholder="Fix leaking kitchen sink in Itahari..."
                  className="min-w-0 flex-1 bg-transparent py-3 text-base text-slate-800 outline-none placeholder:text-slate-500 sm:py-3.5"
                />
              </div>

              <div className="flex items-center justify-between gap-2 sm:justify-end">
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
                    className={`relative h-5 w-9 rounded-full transition ${
                      nearMe ? 'bg-[#2148b5]' : 'bg-slate-300'
                    }`}
                    aria-hidden="true"
                  >
                    <span
                      className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition ${
                        nearMe ? 'left-[18px]' : 'left-0.5'
                      }`}
                    />
                  </span>
                </button>
                <button
                  type="submit"
                  disabled={searching}
                  className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-[#2148b5] px-5 text-sm font-bold text-white shadow-lg shadow-blue-950/25 transition hover:bg-blue-800 sm:px-6 sm:text-base"
                >
                  {searching ? (
                    <span
                      aria-hidden="true"
                      className="h-[18px] w-[18px] animate-spin rounded-full border-2 border-white/40 border-t-white"
                    />
                  ) : (
                    <Zap size={18} fill="currentColor" aria-hidden="true" />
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
              className="mb-2 text-sm font-semibold text-blue-100"
            >
              Browse service categories
            </h2>
            {categoriesLoading && (
              <p role="status" className="text-sm text-blue-100">
                Loading categories...
              </p>
            )}
            {categoriesError && (
              <p role="alert" className="text-sm text-red-200">
                {categoriesError}
              </p>
            )}
            {!categoriesLoading && !categoriesError && categories.length === 0 && (
              <p className="text-sm text-blue-100">No service categories available yet.</p>
            )}
            {categories.length > 0 && (
              <div className="flex flex-wrap justify-center gap-2">
                {categories.map((category) => (
                  <button
                    key={category.id}
                    type="button"
                    onClick={() => setSearch(category.name)}
                    className="rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-sm font-medium text-blue-50 backdrop-blur transition hover:border-blue-300/60 hover:bg-blue-400/20"
                  >
                    {category.name}
                  </button>
                ))}
              </div>
            )}
          </section>

          {(searching || hasSearched || searchError) && (
            <section
              id="provider-results"
              aria-labelledby="provider-results-title"
              className="mx-auto mt-6 max-w-5xl scroll-mt-24 text-left"
            >
              <div className="rounded-2xl border border-white/20 bg-slate-950/55 p-4 shadow-xl backdrop-blur-md sm:p-6">
                <h2 id="provider-results-title" className="text-xl font-bold text-white">
                  {nearMe ? 'Providers near you' : 'Matching providers'}
                </h2>
                {searching && (
                  <p role="status" className="mt-3 text-sm text-blue-100">
                    Searching verified providers...
                  </p>
                )}
                {searchError && (
                  <p role="alert" className="mt-3 rounded-xl bg-red-950/60 p-3 text-sm text-red-100">
                    {searchError}
                  </p>
                )}
                {hasSearched && providers.length === 0 && (
                  <p className="mt-3 text-sm text-blue-100">
                    No matching providers found. Try a broader search.
                  </p>
                )}
                {providers.length > 0 && (
                  <>
                    <p className="mt-2 text-sm text-blue-100">
                      Showing {providers.length} provider{providers.length === 1 ? '' : 's'}
                      {providers.length === 30 ? ' (maximum 30)' : ''}.
                    </p>
                    <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {providers.map((provider) => (
                        <a
                          key={provider.id}
                          href={`/providers/${provider.id}`}
                          className="rounded-2xl border border-white/15 bg-white p-4 text-slate-800 shadow-lg transition hover:-translate-y-0.5 hover:shadow-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-400"
                        >
                          <div className="flex items-center gap-3">
                            <ProviderAvatar
                              name={provider.name}
                              photoUrl={resolveImageUrl(provider.profile_pic)}
                              className="h-12 w-12 shrink-0 text-sm"
                            />
                            <div className="min-w-0">
                              <h3 className="truncate font-bold">{provider.name}</h3>
                              <p className="truncate text-sm text-[#2148b5]">
                                {provider.category_name}
                              </p>
                            </div>
                          </div>
                          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                            <span className="inline-flex items-center gap-1">
                              <Star size={14} aria-hidden="true" className="fill-amber-400 text-amber-500" />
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
                        </a>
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
                className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3 shadow-lg backdrop-blur-md sm:px-5 sm:py-4"
              >
                <p className="text-base font-bold text-white sm:text-lg">{item.title}</p>
                <p className="mt-1 text-xs font-medium leading-relaxed text-blue-100/80 sm:text-sm">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>
      <footer className="bg-[#020a2b] px-4 pb-8 pt-12 text-blue-50 sm:px-6 sm:pt-16 lg:px-8">
        <div className="mx-auto grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.25fr_1fr_1fr_1fr] lg:gap-8">
          <div className="max-w-md">
            <a href="/" className="inline-flex items-center gap-3" aria-label="GharSewa home">
              <img
                src="/assets/gharsewalogo.png"
                alt=""
                className="h-12 w-12 rounded-xl bg-blue-500 p-2 object-contain"
              />
              <span className="text-2xl font-bold tracking-tight text-white">GharSewa</span>
            </a>
            <p className="mt-4 max-w-md text-base leading-relaxed text-blue-100/90">
              Hyper-local home service marketplace built for Nepali households. Verified taskers,
              transparent pricing, and a dispute desk that actually answers.
            </p>
            <address className="mt-5 space-y-2 not-italic text-sm font-medium text-blue-50">
              <p className="flex items-center gap-2">
                <MapPin size={17} className="shrink-0 text-blue-400" aria-hidden="true" />
                Main Road, Itahari, Sunsari
              </p>
              <a
                href="tel:+9779800000000"
                className="flex items-center gap-2 transition hover:text-white"
              >
                <Phone size={16} className="shrink-0 text-blue-400" aria-hidden="true" />
                +977 9800 000 000
              </a>
            </address>
            <div className="mt-6 flex gap-2.5" aria-label="Social media">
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
          </div>

          <nav aria-label="Popular services">
            <h2 className="text-sm font-bold uppercase tracking-[0.12em] text-blue-300">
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
            <h2 className="text-sm font-bold uppercase tracking-[0.12em] text-blue-300">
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
            <h2 className="text-sm font-bold uppercase tracking-[0.12em] text-blue-300">
              Contact support
            </h2>
            <ul className="mt-5 space-y-4 text-base font-medium">
              <li><a href="/#how-it-works" className="transition hover:text-white">How it works</a></li>
              <li><a href="/#how-it-works" className="transition hover:text-white">Trust &amp; safety</a></li>
              <li><a href="/admin" className="transition hover:text-white">Admin console</a></li>
              <li><a href="tel:+9779800000000" className="transition hover:text-white">Contact support</a></li>
            </ul>
          </nav>
        </div>

        <div className="mx-auto mt-12 flex flex-col gap-4 border-t border-white/15 pt-6 text-sm sm:mt-14 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} GharSewa Pvt. Ltd. · All rights reserved.</p>
          <nav aria-label="Legal" className="flex flex-wrap gap-x-6 gap-y-2">
            <a href="/privacy" className="transition hover:text-white">Privacy</a>
            <a href="/terms" className="transition hover:text-white">Terms</a>
            <a href="/refund-policy" className="transition hover:text-white">Refund policy</a>
            <a href="/sitemap" className="transition hover:text-white">Sitemap</a>
          </nav>
        </div>
      </footer>
    </main>
  );
}
