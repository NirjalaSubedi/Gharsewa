import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Camera,
  ChevronDown,
  ClipboardList,
  Heart,
  KeyRound,
  Loader2,
  LogOut,
  MapPin,
  Menu,
  Settings,
  X
} from 'lucide-react';
import { toast, ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import FloatingChatButton from '../../components/FloatingChatButton.js';
import NotificationBell from '../../components/NotificationBell.js';
import { useCurrentLocation } from '../../hooks/useCurrentLocation.js';
import ProviderAvatar from '../../providers/ProviderAvatar.js';
import { resolveImageUrl } from '../../providers/api.js';
import {
  changeTakerPassword,
  fetchTakerProfile,
  TakerApiError,
  updateTakerProfile,
  type TakerProfile
} from '../api.js';
import { getRegistrationCategories, type ProviderCategory } from '../../services/authService.js';

export default function NavigationBar() {
  const [token, setToken] = useState(() => localStorage.getItem('gharsewaToken') ?? '');
  const [profile, setProfile] = useState<TakerProfile | null>(null);
  const [profileError, setProfileError] = useState('');
  const [profileSidebarOpen, setProfileSidebarOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [profileEditing, setProfileEditing] = useState(false);
  const [profileName, setProfileName] = useState('');
  const [profileAddress, setProfileAddress] = useState('');
  const [profilePhoto, setProfilePhoto] = useState<File | null>(null);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileEditError, setProfileEditError] = useState('');
  const [passwordResetOpen, setPasswordResetOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const profileMenuButton = useRef<HTMLButtonElement>(null);
  const profilePhotoInput = useRef<HTMLInputElement>(null);
  const [selectedLocation, setSelectedLocation] = useState(
    () => localStorage.getItem('gharsewaLocation') ?? ''
  );
  const [locationDraft, setLocationDraft] = useState(selectedLocation);
  const [locationOpen, setLocationOpen] = useState(false);
  const [locationError, setLocationError] = useState('');
  const [servicesMenuOpen, setServicesMenuOpen] = useState(false);
  const [servicesCategories, setServicesCategories] = useState<ProviderCategory[]>([]);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const servicesMenuRef = useRef<HTMLDivElement>(null);
  const mobileMenuRef = useRef<HTMLDivElement>(null);
  const [, setHashTick] = useState(0);

  useEffect(() => {
    const onHashChange = () => setHashTick((t) => t + 1);
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);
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

  useEffect(() => {
    if (!profileSidebarOpen) return;

    function handleOutsideClick(event: MouseEvent) {
      if (event.target instanceof Node && !profileMenuRef.current?.contains(event.target)) {
        closeProfileSidebar(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') closeProfileSidebar();
    }

    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [profileSidebarOpen]);

  useEffect(() => {
    const controller = new AbortController();
    getRegistrationCategories(controller.signal)
      .then((results) => {
        if (!controller.signal.aborted) setServicesCategories(results);
      })
      .catch(() => {
        // Dropdown gracefully shows only "All services" when categories cannot load.
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!servicesMenuOpen) return;

    function handleOutsideClick(event: MouseEvent) {
      if (event.target instanceof Node && !servicesMenuRef.current?.contains(event.target)) {
        setServicesMenuOpen(false);
      }
    }

    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [servicesMenuOpen]);

  useEffect(() => {
    if (!mobileMenuOpen) return;

    function handleOutsideClick(event: MouseEvent) {
      if (event.target instanceof Node && !mobileMenuRef.current?.contains(event.target)) {
        setMobileMenuOpen(false);
      }
    }

    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [mobileMenuOpen]);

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

  const NAV_ACTIVE_CLASS =
    'bg-orange-600 text-white shadow-sm';
  const NAV_IDLE_CLASS =
    'text-slate-700 hover:bg-orange-100 hover:text-orange-700';

  function isNavActive(href: string): boolean {
    const { pathname, hash } = window.location;
    const [pathPart, hashPart] = href.split('#');
    if (hashPart) {
      // Anchor links (e.g. /#how-it-works) are only "active" when the page
      // matches AND the matching hash is present in the URL.
      return pathname === (pathPart || '/') && hash === `#${hashPart}`;
    }
    // For path-only links (e.g. Home "/"), do NOT mark active when the
    // current URL carries a section hash that belongs to another nav item.
    const knownSectionHashes = ['how-it-works', 'about'];
    const currentHash = hash.replace('#', '');
    if (knownSectionHashes.includes(currentHash)) return false;
    return pathname === pathPart;
  }

  const servicesActive = isNavActive('/services');

  function startProfileEdit() {
    if (!profile) return;
    setProfileName(profile.name ?? '');
    setProfileAddress(profile.location ?? '');
    setProfilePhoto(null);
    if (profilePhotoInput.current) profilePhotoInput.current.value = '';
    setProfileEditError('');
    setPasswordResetOpen(false);
    setSettingsOpen(false);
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
      setSettingsOpen(true);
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
    setSettingsOpen(true);
    setProfilePhoto(null);
    if (profilePhotoInput.current) profilePhotoInput.current.value = '';
    setProfileEditError('');
  }

  function closeProfileSidebar(restoreFocus = true) {
    setProfileSidebarOpen(false);
    setProfileEditing(false);
    setPasswordResetOpen(false);
    setSettingsOpen(false);
    setPasswordError('');
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    if (restoreFocus) {
      window.setTimeout(() => profileMenuButton.current?.focus(), 0);
    }
  }

  function startPasswordReset() {
    setPasswordError('');
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setProfileEditing(false);
    setPasswordResetOpen(true);
    setSettingsOpen(false);
  }

  async function handlePasswordReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match.');
      return;
    }

    setPasswordSaving(true);
    setPasswordError('');
    try {
      await changeTakerPassword(token, currentPassword, newPassword);
      setPasswordResetOpen(false);
      setSettingsOpen(true);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Password updated.');
    } catch (failure) {
      const message =
        failure instanceof Error ? failure.message : 'Unable to update your password.';
      setPasswordError(message);
      toast.error(message);
    } finally {
      setPasswordSaving(false);
    }
  }

  function renderLocationSelector() {
    const inputId = 'service-location';

    return (
      <div className="relative shrink-0 location-selector-wrapper">
        <div
          role="button"
          tabIndex={0}
          onClick={() => {
            setLocationDraft(selectedLocation || detectedCity || '');
            setLocationError('');
            setLocationOpen(!locationOpen);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setLocationDraft(selectedLocation || detectedCity || '');
              setLocationError('');
              setLocationOpen(!locationOpen);
            }
          }}
          aria-expanded={locationOpen}
          aria-controls={`${inputId}-form`}
          title={detectedLocationError || undefined}
          className="flex max-w-32 cursor-pointer items-center gap-2 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:text-orange-600 focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2 sm:max-w-56 sm:px-4"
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
        </div>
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
      <header className="sticky top-0 z-50 border-b border-slate-200 bg-slate-50">
        <div className="mx-auto flex w-full items-center justify-between gap-2 px-4 py-3 sm:gap-4 lg:px-6">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <a href="/" className="flex shrink-0 items-center gap-2 border-0" aria-label="GharSewa home">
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

          <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
            <a
              href="/"
              className={`hidden lg:inline-block rounded-full px-3.5 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${isNavActive('/')
                ? NAV_ACTIVE_CLASS
                : NAV_IDLE_CLASS
                }`}
            >
              Home
            </a>
            <div className="relative" ref={servicesMenuRef}>
              <button
                type="button"
                aria-expanded={servicesMenuOpen}
                onClick={() => setServicesMenuOpen((open) => !open)}
                className={`flex items-center gap-1 rounded-full px-3.5 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${servicesActive ? NAV_ACTIVE_CLASS : NAV_IDLE_CLASS}`}
              >
                Explore Services
                <ChevronDown
                  size={14}
                  aria-hidden="true"
                  className={`transition-transform ${servicesMenuOpen ? 'rotate-180' : ''}`}
                />
              </button>
              {servicesMenuOpen && (
                <div className="absolute left-0 top-full z-30 mt-1 w-48 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl">
                  <a
                    href="/services"
                    onClick={() => setServicesMenuOpen(false)}
                    className="block px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-orange-50 hover:text-orange-700"
                  >
                    All services
                  </a>
                  {servicesCategories.length > 0 && (
                    <div className="my-1 border-t border-slate-100" />
                  )}
                  {servicesCategories.map((category) => (
                    <a
                      key={category.id}
                      href={`/services?category=${category.id}`}
                      onClick={() => setServicesMenuOpen(false)}
                      className="block px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-orange-50 hover:text-orange-700"
                    >
                      {category.name}
                    </a>
                  ))}
                </div>
              )}
            </div>
            <a
              href="/services"
              className={`rounded-full px-3.5 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${servicesActive ? NAV_ACTIVE_CLASS : NAV_IDLE_CLASS}`}
            >
              Find Professionals
            </a>
            <a
              href="/#how-it-works"
              className={`hidden lg:inline-block rounded-full px-3.5 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${isNavActive('/#how-it-works') ? NAV_ACTIVE_CLASS : NAV_IDLE_CLASS}`}
            >
              How It Works
            </a>
            <a
              href="/#about"
              className={`hidden lg:inline-block rounded-full px-3.5 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${isNavActive('/#about') ? NAV_ACTIVE_CLASS : NAV_IDLE_CLASS}`}
            >
              About
            </a>
          </nav>

          <div className="relative lg:hidden" ref={mobileMenuRef}>
            <button
              type="button"
              aria-label="Open navigation menu"
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-menu"
              onClick={() => setMobileMenuOpen((open) => !open)}
              className="rounded-full border border-slate-200 bg-white p-2 text-slate-700 transition hover:border-orange-500 hover:text-orange-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
            >
              {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
            {mobileMenuOpen && (
              <div
                id="mobile-nav-menu"
                className="absolute right-0 top-full z-30 mt-2 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl"
              >
                <a
                  href="/"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`block px-4 py-2.5 text-sm font-semibold transition hover:bg-orange-50 hover:text-orange-700 ${isNavActive('/') ? 'bg-orange-100 text-orange-700' : 'text-slate-700'}`}
                >
                  Home
                </a>
                <a
                  href="/services"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`block px-4 py-2.5 text-sm font-semibold transition hover:bg-orange-50 hover:text-orange-700 ${servicesActive ? 'bg-orange-100 text-orange-700' : 'text-slate-700'}`}
                >
                  Explore Services
                </a>
                <a
                  href="/services"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`block px-4 py-2.5 text-sm font-semibold transition hover:bg-orange-50 hover:text-orange-700 ${servicesActive ? 'bg-orange-100 text-orange-700' : 'text-slate-700'}`}
                >
                  Find Professionals
                </a>
                <a
                  href="/#how-it-works"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`block px-4 py-2.5 text-sm font-semibold transition hover:bg-orange-50 hover:text-orange-700 ${isNavActive('/#how-it-works') ? 'bg-orange-100 text-orange-700' : 'text-slate-700'}`}
                >
                  How It Works
                </a>
                <a
                  href="/#about"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`block px-4 py-2.5 text-sm font-semibold transition hover:bg-orange-50 hover:text-orange-700 ${isNavActive('/#about') ? 'bg-orange-100 text-orange-700' : 'text-slate-700'}`}
                >
                  About
                </a>
              </div>
            )}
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
                <NotificationBell role="taker" />
                <div
                  ref={profileMenuRef}
                  className="relative shrink-0"
                  onMouseEnter={() => setProfileSidebarOpen(true)}
                >
                  <div className="flex items-center gap-1.5">
                    <button
                      ref={profileMenuButton}
                      type="button"
                      aria-label="Open profile"
                      aria-haspopup="dialog"
                      aria-expanded={profileSidebarOpen}
                      title="Profile"
                      onClick={() => setProfileSidebarOpen(true)}
                      className="rounded-full ring-offset-2 transition hover:ring-2 hover:ring-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500"
                    >
                      <ProviderAvatar
                        name={profile.name}
                        photoUrl={resolveImageUrl(profile.profile_photo_url || profile.profile_pic)}
                        className="h-10 w-10"
                      />
                    </button>
                    <ChevronDown size={16} aria-hidden="true" className="text-slate-500" />
                  </div>
                  {profileSidebarOpen && (
                    <div className="absolute right-0 top-full z-[60] mt-2 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-xl">
                      <section
                        role="dialog"
                        aria-labelledby="profile-sidebar-title"
                        className="flex max-h-[calc(100vh-6rem)] flex-col"
                      >
                        <header className="flex items-center justify-between bg-slate-50/50 px-5 py-4">
                          <div>
                            <h2 id="profile-sidebar-title" className="text-base font-semibold text-slate-900">
                              {profileEditing
                                ? 'Edit profile'
                                : passwordResetOpen
                                  ? 'Reset password'
                                  : 'Account'}
                            </h2>
                            <p className="text-xs text-slate-500">
                              Manage your account settings
                            </p>
                          </div>
                          <button
                            type="button"
                            aria-label="Close profile panel"
                            onClick={() => closeProfileSidebar()}
                            className="rounded-full p-1.5 text-slate-400 transition hover:bg-slate-200 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
                          >
                            <X size={18} aria-hidden="true" />
                          </button>
                        </header>

                        <div className="overflow-y-auto p-4">
                          {profileEditing ? (
                            <form onSubmit={(event) => void handleProfileSave(event)}>
                              <div className="space-y-4">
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
                                    className="mb-1 block text-sm font-semibold text-slate-600"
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
                                  <p className="mt-1 text-xs text-slate-500">
                                    Email address cannot be changed here.
                                  </p>
                                </div>
                                <div>
                                  <label
                                    htmlFor="taker-profile-name"
                                    className="mb-1 block text-sm font-semibold text-slate-600"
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
                                    className="mb-1 block text-sm font-semibold text-slate-600"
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
                                <p role="alert" className="mt-3 text-sm text-red-600">
                                  {profileEditError}
                                </p>
                              )}
                              <div className="mt-6 flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={cancelProfileEdit}
                                  disabled={profileSaving}
                                  className="rounded-lg px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-60"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="submit"
                                  disabled={profileSaving}
                                  className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
                                >
                                  {profileSaving ? 'Saving...' : 'Save changes'}
                                </button>
                              </div>
                            </form>
                          ) : passwordResetOpen ? (
                            <form onSubmit={(event) => void handlePasswordReset(event)}>
                              <div className="space-y-4">
                                <div>
                                  <label
                                    htmlFor="taker-current-password"
                                    className="mb-1 block text-sm font-semibold text-slate-600"
                                  >
                                    Current password
                                  </label>
                                  <input
                                    id="taker-current-password"
                                    type="password"
                                    autoComplete="current-password"
                                    value={currentPassword}
                                    onChange={(event) => setCurrentPassword(event.target.value)}
                                    required
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 outline-none focus:border-orange-600 focus:ring-2 focus:ring-orange-100"
                                  />
                                </div>
                                <div>
                                  <label
                                    htmlFor="taker-new-password"
                                    className="mb-1 block text-sm font-semibold text-slate-600"
                                  >
                                    New password
                                  </label>
                                  <input
                                    id="taker-new-password"
                                    type="password"
                                    autoComplete="new-password"
                                    value={newPassword}
                                    onChange={(event) => setNewPassword(event.target.value)}
                                    minLength={8}
                                    maxLength={72}
                                    required
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 outline-none focus:border-orange-600 focus:ring-2 focus:ring-orange-100"
                                  />
                                  <p className="mt-1 text-xs text-slate-500">
                                    Use 8 to 72 characters.
                                  </p>
                                </div>
                                <div>
                                  <label
                                    htmlFor="taker-confirm-password"
                                    className="mb-1 block text-sm font-semibold text-slate-600"
                                  >
                                    Confirm new password
                                  </label>
                                  <input
                                    id="taker-confirm-password"
                                    type="password"
                                    autoComplete="new-password"
                                    value={confirmPassword}
                                    onChange={(event) => setConfirmPassword(event.target.value)}
                                    minLength={8}
                                    maxLength={72}
                                    required
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 outline-none focus:border-orange-600 focus:ring-2 focus:ring-orange-100"
                                  />
                                </div>
                              </div>
                              {passwordError && (
                                <p role="alert" className="mt-3 text-sm text-red-600">
                                  {passwordError}
                                </p>
                              )}
                              <div className="mt-6 flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPasswordResetOpen(false);
                                    setSettingsOpen(true);
                                    setPasswordError('');
                                  }}
                                  disabled={passwordSaving}
                                  className="rounded-lg px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-60"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="submit"
                                  disabled={passwordSaving}
                                  className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
                                >
                                  {passwordSaving ? 'Updating...' : 'Update password'}
                                </button>
                              </div>
                            </form>
                          ) : (
                            <>
                              <section className="rounded-xl border border-slate-100 bg-slate-50/50 p-4">
                                <dl className="grid grid-cols-1 gap-4 text-sm">
                                  <div>
                                    <dt className="text-xs font-medium text-slate-500 uppercase tracking-wider">Email</dt>
                                    <dd className="mt-1 break-all text-slate-900 font-medium">
                                      {profile.email}
                                    </dd>
                                  </div>
                                  <div>
                                    <dt className="text-xs font-medium text-slate-500 uppercase tracking-wider">Address</dt>
                                    <dd className="mt-1 break-words text-slate-900 font-medium">
                                      {profile.location || 'Not added'}
                                    </dd>
                                  </div>
                                  <div>
                                    <dt className="text-xs font-medium text-slate-500 uppercase tracking-wider">Joined</dt>
                                    <dd className="mt-1 text-slate-900 font-medium">
                                      {new Date(profile.created_at).toLocaleDateString(undefined, {
                                        year: 'numeric',
                                        month: 'long',
                                        day: 'numeric'
                                      })}
                                    </dd>
                                  </div>
                                </dl>
                              </section>

                              <section className="mt-4">
                                <button
                                  type="button"
                                  aria-expanded={settingsOpen}
                                  aria-controls="profile-settings-options"
                                  onClick={() => setSettingsOpen((open) => !open)}
                                  className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-left font-semibold text-slate-800 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
                                >
                                  <span className="flex items-center gap-3">
                                    <Settings size={18} aria-hidden="true" className="text-orange-600" />
                                    Account Settings
                                  </span>
                                  <ChevronDown
                                    size={18}
                                    aria-hidden="true"
                                    className={`transition-transform text-slate-400 ${settingsOpen ? 'rotate-180' : ''}`}
                                  />
                                </button>
                                {settingsOpen && (
                                  <nav id="profile-settings-options" className="mt-2 space-y-1">
                                    <a
                                      href="/taker/bookings"
                                      className="flex items-center gap-3 rounded-lg px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-orange-50 hover:text-orange-700"
                                    >
                                      <ClipboardList size={18} aria-hidden="true" />
                                      Bookings
                                    </a>
                                    <button
                                      type="button"
                                      onClick={startProfileEdit}
                                      className="flex w-full items-center gap-3 rounded-lg px-4 py-3 text-left text-sm font-semibold text-slate-700 transition hover:bg-orange-50 hover:text-orange-700"
                                    >
                                      <Camera size={18} aria-hidden="true" />
                                      Edit profile
                                    </button>
                                    <a
                                      href="/taker/favorites"
                                      className="flex items-center gap-3 rounded-lg px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-orange-50 hover:text-orange-700"
                                    >
                                      <Heart size={18} aria-hidden="true" />
                                      Favorites
                                    </a>
                                    <button
                                      type="button"
                                      onClick={startPasswordReset}
                                      className="flex w-full items-center gap-3 rounded-lg px-4 py-3 text-left text-sm font-semibold text-slate-700 transition hover:bg-orange-50 hover:text-orange-700"
                                    >
                                      <KeyRound size={18} aria-hidden="true" />
                                      Reset password
                                    </button>
                                  </nav>
                                )}
                              </section>
                              <div className="mt-4 border-t border-slate-100 pt-4">
                                <button
                                  type="button"
                                  onClick={signOut}
                                  className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-semibold text-red-600 transition hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                                >
                                  <LogOut size={18} aria-hidden="true" />
                                  Log out
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      </section>
                    </div>
                  )}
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
      {profile && window.location.pathname !== '/messages' && (
        <FloatingChatButton href="/messages" />
      )}
    </>
  );
}
