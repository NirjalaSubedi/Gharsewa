import { useState } from 'react';
import { Loader2, LogOut, MapPin, Menu, RefreshCw, X } from 'lucide-react';
import { useCurrentLocation } from '../hooks/useCurrentLocation.js';
import ProviderAvatar from './ProviderAvatar.js';
import type { ProviderProfile } from './types.js';

type ProviderHeaderProps = {
  profile: ProviderProfile;
  approved: boolean;
  availabilityBusy: boolean;
  onAvailabilityChange: (available: boolean) => void;
  onSignOut: () => void;
};

const navigationLinks = [
  { label: 'Tasks', href: '#provider-tasks' },
  { label: 'Messages', href: '#provider-messages' },
  { label: 'Reviews', href: '#provider-reviews' },
  { label: 'Profile', href: '#provider-profile' }
];

export default function ProviderHeader({
  profile,
  approved,
  availabilityBusy,
  onAvailabilityChange,
  onSignOut
}: ProviderHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [refreshError, setRefreshError] = useState('');
  const {
    city,
    coordinates,
    loading: locationLoading,
    error: locationError,
    refresh
  } = useCurrentLocation();
  const displayName = profile.name || profile.email;
  const locationMessage = refreshError || locationError;

  async function refreshLocation() {
    setRefreshError('');
    try {
      await refresh();
    } catch (failure) {
      setRefreshError(failure instanceof Error ? failure.message : 'Unable to detect location.');
    }
  }

  function renderLocationBadge() {
    return (
      <div
        className="flex min-w-0 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5"
        title={locationMessage || undefined}
      >
        <MapPin size={17} aria-hidden="true" className="shrink-0 text-[#2148b5]" />
        <span className="min-w-0 text-xs leading-tight">
          <span className="block truncate font-semibold text-slate-800" aria-live="polite">
            {locationLoading ? 'Detecting location...' : city || 'Live location unavailable'}
          </span>
          <span className="block truncate text-slate-500">
            Saved: {profile.location || 'Not set'}
          </span>
        </span>
        <button
          type="button"
          onClick={() => void refreshLocation()}
          disabled={locationLoading}
          aria-label="Refresh current location"
          title={locationMessage || 'Refresh current location'}
          className="rounded-lg p-1.5 text-slate-500 transition hover:bg-white hover:text-[#2148b5] disabled:opacity-50"
        >
          {locationLoading ? (
            <Loader2 size={16} aria-hidden="true" className="animate-spin" />
          ) : (
            <RefreshCw size={15} aria-hidden="true" />
          )}
        </button>
        {coordinates && (
          <span className="sr-only">
            Coordinates {coordinates.latitude.toFixed(5)}, {coordinates.longitude.toFixed(5)}
          </span>
        )}
      </div>
    );
  }

  function renderNavigation(onNavigate?: () => void) {
    return navigationLinks.map(({ label, href }) => (
      <a
        key={href}
        href={href}
        onClick={onNavigate}
        className="rounded-lg px-2 py-2 text-sm font-semibold text-slate-600 transition hover:bg-blue-50 hover:text-[#2148b5]"
      >
        {label}
      </a>
    ));
  }

  function renderAvailabilityToggle() {
    return (
      <button
        type="button"
        disabled={!approved || availabilityBusy}
        onClick={() => onAvailabilityChange(!profile.is_available)}
        aria-pressed={profile.is_available}
        title={!approved ? 'Provider verification approval is required to go online.' : undefined}
        className={`rounded-full px-3 py-2 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-60 ${
          profile.is_available
            ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
        }`}
      >
        {availabilityBusy ? 'Updating...' : profile.is_available ? 'Online' : 'Offline'}
      </button>
    );
  }

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200 bg-white/95 shadow-sm backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <a href="/" className="flex shrink-0 items-center gap-2" aria-label="GharSewa home">
          <img
            src="/assets/gharsewalogo.png"
            alt=""
            className="h-10 w-10 rounded-lg object-contain"
          />
          <span className="leading-tight">
            <span className="block text-lg font-bold tracking-tight text-slate-900">GharSewa</span>
            <span className="block text-[9px] font-semibold tracking-[0.18em] text-blue-600">
              GHAR KO SEVA
            </span>
          </span>
        </a>

        <div className="hidden min-w-0 xl:block">{renderLocationBadge()}</div>

        <nav aria-label="Provider dashboard" className="hidden items-center lg:flex">
          {renderNavigation()}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          {renderAvailabilityToggle()}
          <ProviderAvatar
            profile={profile}
            className="h-10 w-10 text-sm"
          />
          <span className="max-w-24 min-w-0 sm:max-w-40">
            <span className="block truncate text-[11px] font-semibold text-slate-800 xl:text-sm">
              {displayName}
            </span>
            <span className="hidden truncate text-[11px] text-slate-500 md:block">
              {profile.category_name || 'Service provider'}
              {' · '}
              {profile.verification_status === 'approved'
                ? 'Verified'
                : profile.verification_status === 'rejected'
                  ? 'Verification rejected'
                  : 'Verification pending'}
            </span>
          </span>
          <button
            type="button"
            onClick={onSignOut}
            aria-label="Log out"
            title="Log out"
            className="rounded-lg p-2 text-slate-600 transition hover:bg-red-50 hover:text-red-700"
          >
            <LogOut size={19} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-label={menuOpen ? 'Close dashboard navigation' : 'Open dashboard navigation'}
            aria-expanded={menuOpen}
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
          >
            {menuOpen ? <X size={21} /> : <Menu size={21} />}
          </button>
        </div>

        <div className="w-full xl:hidden">{renderLocationBadge()}</div>
      </div>

      {menuOpen && (
        <nav aria-label="Provider dashboard" className="border-t border-slate-100 px-4 py-2 lg:hidden">
          <div className="mx-auto flex max-w-7xl flex-col sm:flex-row sm:flex-wrap">
            {renderNavigation(() => setMenuOpen(false))}
          </div>
        </nav>
      )}
    </header>
  );
}
