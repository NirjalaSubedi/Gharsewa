import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Camera, ClipboardList, Heart, Loader2, LogOut, MapPin, MessageCircle } from 'lucide-react';
import { toast, ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { useCurrentLocation } from '../../hooks/useCurrentLocation.js';
import ProviderAvatar from '../../providers/ProviderAvatar.js';
import { resolveImageUrl } from '../../providers/api.js';
import {
  fetchTakerProfile,
  TakerApiError,
  updateTakerProfile,
  type TakerProfile
} from '../api.js';

export default function NavigationBar() {
  const [token, setToken] = useState(() => localStorage.getItem('gharsewaToken') ?? '');
  const [profile, setProfile] = useState<TakerProfile | null>(null);
  const [profileError, setProfileError] = useState('');
  const [profileEditing, setProfileEditing] = useState(false);
  const [profileName, setProfileName] = useState('');
  const [profileAddress, setProfileAddress] = useState('');
  const [profilePhoto, setProfilePhoto] = useState<File | null>(null);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileEditError, setProfileEditError] = useState('');
  const profilePhotoInput = useRef<HTMLInputElement>(null);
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

  function signOut() {
    localStorage.removeItem('gharsewaToken');
    window.location.replace('/signin');
  }

  function startProfileEdit() {
    if (!profile) return;
    setProfileName(profile.name ?? '');
    setProfileAddress(profile.location ?? '');
    setProfilePhoto(null);
    if (profilePhotoInput.current) profilePhotoInput.current.value = '';
    setProfileEditError('');
    setProfileEditing(true);
  }

  async function handleProfileSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileSaving(true);
    setProfileEditError('');
    try {
      const updatedProfile = await updateTakerProfile(token, {
        name: profileName,
        location: profileAddress,
        ...(profilePhoto ? { profilePhoto } : {})
      });
      setProfile(updatedProfile);
      setProfileEditing(false);
      setProfilePhoto(null);
      if (profilePhotoInput.current) profilePhotoInput.current.value = '';
      toast.success('Profile updated.');
    } catch (failure) {
      const message =
        failure instanceof Error ? failure.message : 'Unable to update your profile.';
      setProfileEditError(message);
      toast.error(message);
    } finally {
      setProfileSaving(false);
    }
  }

  function cancelProfileEdit() {
    setProfileEditing(false);
    setProfilePhoto(null);
    if (profilePhotoInput.current) profilePhotoInput.current.value = '';
    setProfileEditError('');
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
          className="flex max-w-32 items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition hover:border-orange-600 hover:text-orange-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2 sm:max-w-56 sm:px-4"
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
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-800 outline-none focus:border-orange-600 focus:ring-2 focus:ring-orange-100"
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
                className="rounded-lg bg-orange-600 px-3 py-2 font-semibold text-white hover:bg-orange-700"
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
    <>
      <header className="sticky top-0 z-50 border-b border-slate-200 bg-slate-50/95 backdrop-blur">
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
              <span className="block text-[9px] font-semibold tracking-[0.18em] text-orange-600">
                GHAR KO SEVA
              </span>
            </span>
          </a>
          {renderLocationSelector()}
        </div>
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          {!token && (
            <a
              href="/signin"
              className="inline-flex h-10 shrink-0 items-center justify-center rounded-full bg-orange-600 px-4 text-sm font-semibold text-white transition hover:bg-orange-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2"
            >
              Sign in
            </a>
          )}
          {profile && (
            <>
              <a
                href="/messages"
                aria-label="Messages"
                className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full border border-orange-600 bg-white px-3 text-sm font-semibold text-orange-600 transition hover:border-orange-700 hover:bg-orange-50 hover:text-orange-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2"
              >
                <MessageCircle size={18} aria-hidden="true" />
                <span className="hidden sm:inline">Messages</span>
              </a>
              <div className="group relative shrink-0">
                <button
                  type="button"
                  aria-label="Open profile menu"
                  aria-haspopup="true"
                  title="Profile"
                  className="rounded-full ring-offset-2 transition hover:ring-2 hover:ring-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500"
                >
                  <ProviderAvatar
                    name={profile.name}
                    photoUrl={resolveImageUrl(profile.profile_photo_url || profile.profile_pic)}
                    className="h-10 w-10"
                  />
                </button>
                <div className="invisible absolute right-0 top-full z-[60] w-80 max-w-[calc(100vw-2rem)] pt-2 opacity-0 transition duration-150 group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100">
                  <section className="overflow-hidden rounded-xl border border-slate-200 bg-white text-left shadow-xl">
                    {profileEditing ? (
                      <form onSubmit={(event) => void handleProfileSave(event)} className="p-4">
                        <h2 className="text-sm font-bold text-slate-900">Edit profile</h2>
                        <div className="mt-3 space-y-3">
                          <div>
                            <label
                              htmlFor="taker-profile-photo"
                              className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              <Camera size={16} aria-hidden="true" />
                              Change profile photo
                            </label>
                            <input
                              ref={profilePhotoInput}
                              id="taker-profile-photo"
                              type="file"
                              accept="image/*"
                              onChange={(event) =>
                                setProfilePhoto(event.target.files?.[0] ?? null)
                              }
                              className="sr-only"
                            />
                            <p className="mt-1 truncate text-xs text-slate-500">
                              {profilePhoto?.name || 'Image file up to 5 MB'}
                            </p>
                          </div>
                          <div>
                            <label
                              htmlFor="taker-profile-email"
                              className="mb-1 block text-xs font-semibold text-slate-600"
                            >
                              Email
                            </label>
                            <input
                              id="taker-profile-email"
                              type="email"
                              value={profile.email}
                              readOnly
                              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
                            />
                            <p className="mt-1 text-[11px] text-slate-500">
                              Email address cannot be changed here.
                            </p>
                          </div>
                          <div>
                            <label
                              htmlFor="taker-profile-name"
                              className="mb-1 block text-xs font-semibold text-slate-600"
                            >
                              Name
                            </label>
                            <input
                              id="taker-profile-name"
                              type="text"
                              value={profileName}
                              onChange={(event) => setProfileName(event.target.value)}
                              minLength={2}
                              maxLength={100}
                              required
                              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 outline-none focus:border-orange-600 focus:ring-2 focus:ring-orange-100"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="taker-profile-address"
                              className="mb-1 block text-xs font-semibold text-slate-600"
                            >
                              Address
                            </label>
                            <input
                              id="taker-profile-address"
                              type="text"
                              value={profileAddress}
                              onChange={(event) => setProfileAddress(event.target.value)}
                              maxLength={255}
                              placeholder="Enter your address"
                              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 outline-none focus:border-orange-600 focus:ring-2 focus:ring-orange-100"
                            />
                          </div>
                        </div>
                        {profileEditError && (
                          <p role="alert" className="mt-3 text-xs text-red-600">
                            {profileEditError}
                          </p>
                        )}
                        <div className="mt-4 flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={cancelProfileEdit}
                            disabled={profileSaving}
                            className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-60"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={profileSaving}
                            className="rounded-lg bg-orange-600 px-3 py-2 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
                          >
                            {profileSaving ? 'Saving...' : 'Save'}
                          </button>
                        </div>
                      </form>
                    ) : (
                      <>
                        <div className="border-b border-slate-100 px-4 py-3">
                          <h2 className="text-sm font-bold text-slate-900">Profile details</h2>
                          <dl className="mt-3 space-y-2 text-xs">
                            <div>
                              <dt className="font-semibold text-slate-500">Name</dt>
                              <dd className="mt-0.5 break-words text-slate-800">
                                {profile.name || 'Not added'}
                              </dd>
                            </div>
                            <div>
                              <dt className="font-semibold text-slate-500">Email</dt>
                              <dd className="mt-0.5 break-all text-slate-800">{profile.email}</dd>
                            </div>
                            <div>
                              <dt className="font-semibold text-slate-500">Address</dt>
                              <dd className="mt-0.5 break-words text-slate-800">
                                {profile.location || 'Not added'}
                              </dd>
                            </div>
                          </dl>
                        </div>
                        <div className="p-2">
                          <button
                            type="button"
                            onClick={startProfileEdit}
                            className="block w-full rounded-lg px-3 py-2 text-left text-sm font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-orange-600"
                          >
                            Edit profile
                          </button>
                          <a
                            href="/taker/bookings"
                            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-orange-600"
                          >
                            <ClipboardList size={16} aria-hidden="true" />
                            Bookings
                          </a>
                          <a
                            href="/taker/favorites"
                            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-orange-600"
                          >
                            <Heart size={16} aria-hidden="true" />
                            Favorites
                          </a>
                          <button
                            type="button"
                            onClick={signOut}
                            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-semibold text-red-600 transition hover:bg-red-50"
                          >
                            <LogOut size={16} aria-hidden="true" />
                            Log out
                          </button>
                        </div>
                      </>
                    )}
                  </section>
                </div>
              </div>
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
      <ToastContainer
        position="bottom-right"
        autoClose={3500}
        closeOnClick={false}
        pauseOnHover
        theme="light"
      />
    </>
  );
}
