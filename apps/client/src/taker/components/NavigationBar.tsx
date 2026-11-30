import { useEffect, useState, type FormEvent } from 'react';
import { Loader2, MapPin, Menu, MessageSquare, RefreshCw, UserRound, X } from 'lucide-react';
import { useCurrentLocation } from '../../hooks/useCurrentLocation.js';

interface UserProfile {
  id: number;
  email: string;
  location?: string | null;
  role: 'taker' | 'provider' | 'admin';
  is_email_verified?: boolean;
  verification_status?: string | null;
  created_at?: string | null;
}

function isUserProfile(value: unknown): value is UserProfile {
  if (typeof value !== 'object' || value === null) return false;
  const profile = value as Record<string, unknown>;
  return (
    typeof profile.id === 'number' &&
    typeof profile.email === 'string' &&
    (profile.role === 'taker' || profile.role === 'provider' || profile.role === 'admin')
  );
}

const links = [
  { label: 'Services', href: '#services' },
  { label: 'AI Estimate', href: '#ai-estimate' },
  { label: 'Providers', href: '#providers' },
  { label: 'How it works', href: '#how-it-works' }
];

export default function NavigationBar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [authToken, setAuthToken] = useState(() => localStorage.getItem('gharsewaToken'));
  const [selectedLocation, setSelectedLocation] = useState(
    () => localStorage.getItem('gharsewaLocation') ?? ''
  );
  const [locationDraft, setLocationDraft] = useState(selectedLocation);
  const [locationOpen, setLocationOpen] = useState(false);
  const [locationError, setLocationError] = useState('');
  const {
    city: detectedCity,
    loading: locationLoading,
    error: detectedLocationError,
    refresh: refreshLocation
  } = useCurrentLocation();
  const [profileOpen, setProfileOpen] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState('');

  useEffect(() => {
    if (!profileOpen || !authToken) return;

    const controller = new AbortController();
    const apiBaseUrl = (import.meta.env.VITE_API_URL ?? 'http://localhost:5000').replace(/\/$/, '');
    setProfileLoading(true);
    setProfileError('');

    async function loadProfile() {
      try {
        const response = await fetch(`${apiBaseUrl}/api/auth/me`, {
          headers: { Authorization: `Bearer ${authToken}` },
          signal: controller.signal
        });
        const payload: unknown = await response.json();

        if (!response.ok) {
          const message =
            typeof payload === 'object' && payload !== null && 'error' in payload
              ? String(payload.error)
              : `Unable to load profile (HTTP ${response.status})`;
          throw new Error(message);
        }

        if (!isUserProfile(payload)) {
          throw new Error('Invalid profile response from the server');
        }

        setProfile(payload);
      } catch (error) {
        if (!controller.signal.aborted) {
          setProfileError(error instanceof Error ? error.message : 'Unable to load profile');
        }
      } finally {
        if (!controller.signal.aborted) setProfileLoading(false);
      }
    }

    void loadProfile();
    return () => controller.abort();
  }, [authToken, profileOpen]);

  function handleSignOut() {
    localStorage.removeItem('gharsewaToken');
    setAuthToken(null);
    setProfile(null);
    setProfileOpen(false);
  }

  function handleLocationSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const location = locationDraft.trim();
    if (!location) {
      setLocationError('Enter a city or municipality.');
      return;
    }

    try {
      localStorage.setItem('gharsewaLocation', location);
      setSelectedLocation(location);
      setLocationOpen(false);
      setLocationError('');
    } catch {
      setLocationError('Unable to save your location in this browser.');
    }
  }

  function handleLocationRefresh() {
    setLocationError('');
    void refreshLocation()
      .then(({ city }) => {
        if (!city) return;
        setSelectedLocation('');
        try {
          localStorage.removeItem('gharsewaLocation');
        } catch {
          setLocationError('Unable to update your saved location in this browser.');
        }
      })
      .catch(() => undefined);
  }

  function renderLocationSelector(mobile = false) {
    const inputId = mobile ? 'mobile-service-location' : 'service-location';

    return (
      <div className={`relative ${mobile ? 'w-full' : 'shrink-0'}`}>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setLocationDraft(selectedLocation || detectedCity || '');
              setLocationError('');
              setLocationOpen(!locationOpen);
            }}
            aria-expanded={locationOpen}
            aria-controls={`${inputId}-form`}
            title={detectedLocationError || undefined}
            className={`flex min-w-0 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition hover:border-[#2148b5] hover:text-[#2148b5] ${
              mobile ? 'flex-1 justify-start' : 'max-w-44'
            }`}
          >
            <MapPin size={18} aria-hidden="true" className="shrink-0" />
            {locationLoading && (
              <Loader2 size={14} aria-hidden="true" className="shrink-0 animate-spin" />
            )}
            <span className="truncate" aria-live="polite">
              {selectedLocation ||
                detectedCity ||
                (locationLoading ? 'Detecting location...' : detectedLocationError ? 'Location unavailable' : 'Set location')}
            </span>
          </button>
          <button
            type="button"
            onClick={handleLocationRefresh}
            disabled={locationLoading}
            aria-label="Refresh current location"
            title={detectedLocationError || 'Refresh current location'}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-[#2148b5] hover:text-[#2148b5] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {locationLoading ? (
              <Loader2 size={16} aria-hidden="true" className="animate-spin" />
            ) : (
              <RefreshCw size={16} aria-hidden="true" />
            )}
          </button>
        </div>
        {locationOpen && (
          <form
            id={`${inputId}-form`}
            onSubmit={handleLocationSubmit}
            className={`z-30 rounded-xl border border-slate-200 bg-white p-3 text-sm shadow-xl ${
              mobile ? 'mt-2 w-full' : 'absolute left-0 top-full mt-2 w-72'
            }`}
          >
            <label htmlFor={inputId} className="mb-1 block font-semibold text-slate-800">
              Service location
            </label>
            <input
              id={inputId}
              type="text"
              required
              value={locationDraft}
              onChange={(event) => setLocationDraft(event.target.value)}
              placeholder="City or municipality"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-800 outline-none focus:border-[#2148b5] focus:ring-2 focus:ring-blue-100"
            />
            {(locationError || detectedLocationError) && (
              <p role="alert" className="mt-2 text-xs text-red-600">
                {locationError || detectedLocationError}
              </p>
            )}
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLocationOpen(false)}
                className="rounded-lg px-3 py-2 font-semibold text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#2148b5] px-3 py-2 font-semibold text-white hover:bg-blue-800"
              >
                Save
              </button>
            </div>
          </form>
        )}
      </div>
    );
  }

  function renderProfileDropdown() {
    if (!profileOpen) return null;

    return (
      <div className="absolute right-0 top-full z-20 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-4 text-sm font-normal text-slate-700 shadow-xl">
        <h2 className="mb-3 text-base font-semibold text-slate-900">Profile</h2>
        {profileLoading ? (
          <p role="status" className="py-2 text-slate-500">Loading profile...</p>
        ) : profileError ? (
          <p role="alert" className="py-2 text-red-600">{profileError}</p>
        ) : profile ? (
          <div className="space-y-2">
            <p className="break-all font-medium text-slate-900">{profile.email}</p>
            <p><span className="text-slate-500">Account type:</span> {profile.role}</p>
            {profile.location && (
              <p><span className="text-slate-500">Location:</span> {profile.location}</p>
            )}
            {typeof profile.is_email_verified === 'boolean' && (
              <p>
                <span className="text-slate-500">Email:</span>{' '}
                {profile.is_email_verified ? 'Verified' : 'Not verified'}
              </p>
            )}
            {profile.role === 'provider' && profile.verification_status && (
              <p>
                <span className="text-slate-500">Provider status:</span> {profile.verification_status}
              </p>
            )}
            {profile.created_at && (
              <p>
                <span className="text-slate-500">Member since:</span>{' '}
                {new Date(profile.created_at).toLocaleDateString()}
              </p>
            )}
          </div>
        ) : null}
        <button
          type="button"
          onClick={handleSignOut}
          className="mt-4 w-full rounded-lg border-t border-slate-100 pt-3 text-left font-semibold text-slate-700 hover:text-[#2148b5]"
        >
          Sign out
        </button>
      </div>
    );
  }

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200 bg-[#f4f8fc]/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-4 px-4 py-2 lg:px-6">
        <a href="/" className="flex shrink-0 items-center gap-3" aria-label="GharSewa home">
          <img
            src="/assets/gharsewalogo.png"
            alt=""
            className="h-20 w-20 rounded-xl object-contain"
          />
          <span className="leading-tight">
            <span className="block text-2xl font-bold tracking-tight text-slate-900">GharSewa</span>
            <span className="block text-xs font-semibold tracking-[0.2em] text-blue-600">
              GHAR KO SEVA
            </span>
          </span>
        </a>

        <nav className="hidden items-center gap-6 text-base font-semibold text-slate-700 lg:flex">
          {renderLocationSelector()}
          {links.map((link) => (
            <a key={link.label} href={link.href} className="transition hover:text-[#2148b5]">
              {link.label}
            </a>
          ))}
          {authToken ? (
            <>
              <a
                id="messages"
                href="#messages"
                className="flex items-center gap-2 rounded-xl bg-[#2148b5] px-4 py-2 text-white transition hover:bg-blue-800"
              >
                <MessageSquare size={18} />
                <span>Messages</span>
                <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-blue-500 px-1 text-sm">
                  2
                </span>
              </a>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setProfileOpen(!profileOpen)}
                  aria-label={profileOpen ? 'Close profile menu' : 'Open profile menu'}
                  aria-expanded={profileOpen}
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 transition hover:border-[#2148b5] hover:text-[#2148b5]"
                >
                  <UserRound size={21} />
                </button>
                {renderProfileDropdown()}
              </div>
            </>
          ) : (
            <a
              href="/signin"
              className="rounded-xl bg-[#2148b5] px-4 py-2 text-white transition hover:bg-blue-800"
            >
              Sign in
            </a>
          )}
        </nav>

        <button
          type="button"
          className="rounded-lg p-2 text-slate-700 lg:hidden"
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(!menuOpen)}
        >
          {menuOpen ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>

      {menuOpen && (
        <nav className="border-t border-slate-200 px-4 py-2 lg:hidden">
          <div className="mx-auto flex max-w-[1600px] flex-col gap-1">
            {renderLocationSelector(true)}
            {links.map((link) => (
              <a
                key={link.label}
                href={link.href}
                className="rounded-lg px-3 py-2 font-semibold text-slate-700 hover:bg-blue-50 hover:text-[#2148b5]"
                onClick={() => setMenuOpen(false)}
              >
                {link.label}
              </a>
            ))}
            {authToken ? (
              <>
                <a
                  id="messages"
                  href="#messages"
                  className="mt-1 flex items-center gap-2 rounded-lg bg-[#2148b5] px-3 py-2 font-semibold text-white"
                  onClick={() => setMenuOpen(false)}
                >
                  <MessageSquare size={18} />
                  Messages
                  <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-blue-500 px-1 text-sm">
                    2
                  </span>
                </a>
                <div className="relative mt-1">
                  <button
                    type="button"
                    onClick={() => setProfileOpen(!profileOpen)}
                    aria-label={profileOpen ? 'Close profile menu' : 'Open profile menu'}
                    aria-expanded={profileOpen}
                    className="flex items-center gap-2 rounded-lg px-3 py-2 font-semibold text-slate-700 hover:bg-blue-50"
                  >
                    <UserRound size={19} />
                    Profile
                  </button>
                  {renderProfileDropdown()}
                </div>
              </>
            ) : (
              <a
                href="/signin"
                className="mt-1 rounded-lg bg-[#2148b5] px-3 py-2 text-left font-semibold text-white"
              >
                Sign in
              </a>
            )}
          </div>
        </nav>
      )}
    </header>
  );
}
