import { apiBaseUrl } from '../providers/api.js';
import type { Coordinates } from '../hooks/useCurrentLocation.js';

export type SearchableProvider = {
  id: number;
  name: string;
  category_name: string;
  location: string | null;
  profile_pic: string | null;
  average_rating: number;
  total_reviews: number;
  distance_km: number | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isNullableString(value: unknown): value is string | null {
  return typeof value === 'string' || value === null;
}

function isNullableNumber(value: unknown): value is number | null {
  return typeof value === 'number' || value === null;
}

function isSearchableProvider(value: unknown): value is SearchableProvider {
  return (
    isRecord(value) &&
    typeof value.id === 'number' &&
    typeof value.name === 'string' &&
    typeof value.category_name === 'string' &&
    isNullableString(value.location) &&
    isNullableString(value.profile_pic) &&
    typeof value.average_rating === 'number' &&
    typeof value.total_reviews === 'number' &&
    isNullableNumber(value.distance_km)
  );
}

export async function searchProviders(
  search: string,
  coordinates: Coordinates | null
): Promise<SearchableProvider[]> {
  const params = new URLSearchParams();
  if (search.trim()) params.set('search', search.trim());
  if (coordinates) {
    params.set('latitude', String(coordinates.latitude));
    params.set('longitude', String(coordinates.longitude));
  }

  const response = await fetch(`${apiBaseUrl}/api/provider/directory?${params.toString()}`);
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      isRecord(payload) && 'error' in payload
        ? String(payload.error)
        : `Provider search failed (HTTP ${response.status}).`;
    throw new Error(message);
  }
  if (
    !isRecord(payload) ||
    !Array.isArray(payload.providers) ||
    !payload.providers.every(isSearchableProvider)
  ) {
    throw new Error('The server returned an invalid provider search response.');
  }
  return payload.providers;
}
