import { useEffect, useSyncExternalStore } from 'react';

export type Coordinates = { latitude: number; longitude: number };

type CurrentLocationState = {
  city: string | null;
  coordinates: Coordinates | null;
  loading: boolean;
  error: string | null;
};

type LocationResult = { coordinates: Coordinates; city: string | null };

const initialState: CurrentLocationState = {
  city: null,
  coordinates: null,
  loading: false,
  error: null
};

let state = initialState;
let request: Promise<LocationResult> | null = null;
let hasAttemptedLocation = false;
const listeners = new Set<() => void>();

function updateState(nextState: Partial<CurrentLocationState>) {
  state = { ...state, ...nextState };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  return state;
}

function getCurrentCoordinates(): Promise<Coordinates> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Geolocation is not supported by this browser.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude }),
      (geolocationError) => {
        const message =
          geolocationError.code === geolocationError.PERMISSION_DENIED
            ? 'Location permission was denied.'
            : geolocationError.code === geolocationError.POSITION_UNAVAILABLE
              ? 'Your current location is unavailable.'
              : geolocationError.code === geolocationError.TIMEOUT
                ? 'Location request timed out.'
                : 'Unable to get your location.';
        reject(new Error(message));
      },
      { enableHighAccuracy: true }
    );
  });
}

function getPlaceName(value: unknown): string | null {
  if (typeof value !== 'object' || value === null || !('address' in value)) return null;
  const address = value.address;
  if (typeof address !== 'object' || address === null) return null;

  const fields = ['city', 'town', 'municipality', 'suburb', 'village'] as const;
  for (const field of fields) {
    const placeName = Reflect.get(address, field);
    if (typeof placeName === 'string' && placeName.trim()) return placeName.trim();
  }
  return null;
}

function refreshCurrentLocation(): Promise<LocationResult> {
  if (request) return request;

  hasAttemptedLocation = true;
  updateState({ loading: true, error: null });
  request = (async () => {
    try {
      let coordinates: Coordinates;
      try {
        coordinates = await getCurrentCoordinates();
      } catch (failure) {
        const error =
          failure instanceof Error ? failure : new Error('Unable to detect your location.');
        updateState({ error: error.message });
        throw error;
      }
      updateState({ coordinates });

      try {
        const response = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=json&lat=${coordinates.latitude}&lon=${coordinates.longitude}&accept-language=en`,
          { headers: { Accept: 'application/json' } }
        );
        if (!response.ok) {
          throw new Error(`Location lookup failed (HTTP ${response.status})`);
        }

        const city = getPlaceName(await response.json());
        if (!city) {
          throw new Error('Could not determine a city or municipality for your location.');
        }

        updateState({ city });
        return { coordinates, city };
      } catch (failure) {
        const error =
          failure instanceof Error ? failure : new Error('Unable to detect your location.');
        updateState({ error: error.message });
        return { coordinates, city: null };
      }
    } finally {
      request = null;
      updateState({ loading: false });
    }
  })();

  return request;
}

export function useCurrentLocation() {
  const currentLocation = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  useEffect(() => {
    if (!hasAttemptedLocation) {
      void refreshCurrentLocation().catch(() => undefined);
    }
  }, []);

  return {
    ...currentLocation,
    refresh: refreshCurrentLocation
  };
}
