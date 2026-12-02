import { useEffect, useState } from 'react';
import { LogOut, MapPin, MessageCircle } from 'lucide-react';
import { useCurrentLocation } from '../hooks/useCurrentLocation.js';
import { setProviderAvailability } from './api.js';
import ProviderAvatar from './ProviderAvatar.js';
import type { ProviderProfile } from './types.js';

type ProviderHeaderProps = {
  token: string;
  profile: ProviderProfile;
  onSignOut: () => void;
};

export default function ProviderHeader({
  token,
  profile,
  onSignOut
}: ProviderHeaderProps) {
  const [isAvailable, setIsAvailable] = useState(profile.is_available);
  const [availabilityBusy, setAvailabilityBusy] = useState(false);
  const [availabilityError, setAvailabilityError] = useState('');
  const {
    city,
    coordinates,
    loading: locationLoading,
    error: locationError
  } = useCurrentLocation();
  const displayName = profile.name || profile.email;

  useEffect(() => {
    setIsAvailable(profile.is_available);
  }, [profile.is_available]);

  async function handleAvailabilityToggle() {
    if (availabilityBusy || profile.verification_status !== 'approved') return;
    setAvailabilityBusy(true);
    setAvailabilityError('');
    try {
      setIsAvailable(await setProviderAvailability(token, !isAvailable));
    } catch (failure) {
      setAvailabilityError(
        failure instanceof Error ? failure.message : 'Unable to update availability.'
      );
    } finally {
      setAvailabilityBusy(false);
    }
  }

  function renderLocationBadge() {
    return (
      <div
        className="flex min-w-0 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5"
        title={locationError || undefined}
      >
        <MapPin size={17} aria-hidden="true" className="shrink-0 text-orange-600" />
        <span className="min-w-0 text-xs leading-tight">
          <span className="block truncate font-semibold text-slate-800" aria-live="polite">
            {locationLoading ? 'Detecting location...' : city || 'Live location unavailable'}
          </span>
        </span>
        {coordinates && (
          <span className="sr-only">
            Coordinates {coordinates.latitude.toFixed(5)}, {coordinates.longitude.toFixed(5)}
          </span>
        )}
      </div>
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
            <span className="block text-[9px] font-semibold tracking-[0.18em] text-orange-600">
              GHAR KO SEVA
            </span>
          </span>
        </a>

        <div className="hidden min-w-0 xl:block">{renderLocationBadge()}</div>

        <div className="ml-auto flex items-center gap-2">
          <a
            href="/provider/messages"
            className="inline-flex items-center gap-2 rounded-full bg-orange-50 px-3 py-2 text-xs font-bold text-orange-700 transition hover:bg-orange-100 focus:outline-none focus:ring-2 focus:ring-orange-500 focus:ring-offset-2"
          >
            <MessageCircle size={16} aria-hidden="true" />
            Messages
          </a>
          <a
            href="/provider/profile"
            aria-label="View profile details"
            title="View profile details"
            className="rounded-full focus:outline-none focus:ring-2 focus:ring-orange-500 focus:ring-offset-2"
          >
            <ProviderAvatar
              profile={profile}
              isOnline={isAvailable}
              className="h-10 w-10 text-sm"
            />
          </a>
          <span className="max-w-24 min-w-0 sm:max-w-40">
            <span className="block truncate text-[11px] font-semibold text-slate-800 xl:text-sm">
              {displayName}
            </span>
            <span className="hidden truncate text-[11px] text-slate-500 md:block">
              {profile.category_name || 'Service provider'}
              {' · '}
              <span
                className={
                  profile.verification_status === 'approved'
                    ? 'text-emerald-600'
                    : profile.verification_status === 'rejected'
                      ? 'text-red-600'
                      : 'text-amber-700'
                }
              >
                {profile.verification_status === 'approved'
                  ? 'Verified'
                  : profile.verification_status === 'rejected'
                    ? 'Verification rejected'
                    : 'Verification pending'}
              </span>
            </span>
            <button
              type="button"
              onClick={() => void handleAvailabilityToggle()}
              disabled={availabilityBusy || profile.verification_status !== 'approved'}
              aria-pressed={isAvailable}
              title={
                profile.verification_status !== 'approved'
                  ? 'Provider verification approval is required to go online.'
                  : undefined
              }
              className={`mt-1 inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${
                isAvailable
                  ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <span
                aria-hidden="true"
                className={`h-2 w-2 rounded-full ${
                  isAvailable ? 'bg-emerald-500' : 'bg-slate-400'
                }`}
              />
              {availabilityBusy ? 'Updating...' : isAvailable ? 'Online' : 'Go online'}
            </button>
            {availabilityError && (
              <span role="alert" className="block truncate text-[10px] text-red-600">
                {availabilityError}
              </span>
            )}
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
        </div>

        <div className="w-full xl:hidden">{renderLocationBadge()}</div>
      </div>

    </header>
  );
}
