import { useEffect, useState, type FormEvent } from 'react';
import { Loader2, MapPin, MessageCircle } from 'lucide-react';
import { useCurrentLocation } from '../../hooks/useCurrentLocation.js';
import ProviderAvatar from '../../providers/ProviderAvatar.js';
import { resolveImageUrl } from '../../providers/api.js';
import { fetchTakerProfile, TakerApiError, type TakerProfile } from '../api.js';

export default function NavigationBar() {
  const [token, setToken] = useState(() => localStorage.getItem('gharsewaToken') ?? '');
  const [profile, setProfile] = useState<TakerProfile | null>(null);
  const [profileError, setProfileError] = useState('');
  const [selectedLocation, setSelectedLocation] = useState(
    () => localStorage.getItem('gharsewaLocation') ?? ''
  );
  const [locationDraft, setLocationDraft] = useState(selectedLocation);
  const [locationOpen, setLocationOpen] = useState(false);
  const [locationError, setLocationError] = useState('');
  const {
    city: detectedCity,
    loading: locationLoading,
    error: detectedLocationError
  } = useCurrentLocation();

  useEffect(() => {
    if (!token) return;
    let active = true;

    async function loadProfile() {
      try {
        const user = await fetchTakerProfile(token);
        if (!active) return;
        if (user.role === 'taker') setProfile(user);
      } catch (failure) {
        if (!active) return;
        if (failure instanceof TakerApiError && failure.status === 401) {
          localStorage.removeItem('gharsewaToken');
          setToken('');
          window.location.replace('/signin');
        }
        setProfileError(failure instanceof Error ? failure.message : 'Unable to load profile.');
      }
    }

    void loadProfile();
    return () => {
      active = false;
    };
  }, [token]);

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

  function renderLocationSelector() {
    const inputId = 'service-location';

    return (
      <div className="relative shrink-0">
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
          className="flex max-w-32 items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition hover:border-[#2148b5] hover:text-[#2148b5] sm:max-w-56 sm:px-4"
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
        {locationOpen && (
          <form
            id={`${inputId}-form`}
            onSubmit={handleLocationSubmit}
            className="absolute right-0 top-full z-30 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-3 text-sm shadow-xl"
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

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200 bg-[#f4f8fc]/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-2 px-4 py-3 sm:gap-4 lg:px-6">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <a href="/" className="flex shrink-0 items-center gap-2" aria-label="GharSewa home">
            <img
              src="/assets/gharsewalogo.png"
              alt=""
              className="h-11 w-11 rounded-lg object-contain"
            />
            <span className="leading-tight">
              <span className="block text-lg font-bold tracking-tight text-slate-900">
                GharSewa
              </span>
              <span className="block text-[9px] font-semibold tracking-[0.18em] text-blue-600">
                GHAR KO SEVA
              </span>
            </span>
          </a>
          {renderLocationSelector()}
        </div>
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          {profile && (
            <>
              <a
                href="/messages"
                aria-label="Messages"
                className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 transition hover:border-[#2148b5] hover:text-[#2148b5]"
              >
                <MessageCircle size={18} aria-hidden="true" />
                <span className="hidden sm:inline">Messages</span>
              </a>
              <a
                href="/taker/profile"
                aria-label="View profile"
                title="View profile"
                className="shrink-0 rounded-full ring-offset-2 transition hover:ring-2 hover:ring-[#2148b5]"
              >
                <ProviderAvatar
                  name={profile.name}
                  photoUrl={resolveImageUrl(profile.profile_photo_url || profile.profile_pic)}
                  className="h-10 w-10"
                />
              </a>
            </>
          )}
          {profileError && (
            <span
              role="alert"
              title={profileError}
              className="max-w-24 truncate text-[10px] font-medium text-red-600 sm:max-w-40 sm:text-xs"
            >
              Profile unavailable
            </span>
          )}
        </div>
      </div>
    </header>
  );
}
