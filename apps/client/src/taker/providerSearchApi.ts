import { apiBaseUrl } from '../providers/api.js';
import type { Coordinates } from '../hooks/useCurrentLocation.js';

export type SearchableProvider = {
  id: number;
  name: string;
  category_name: string;
  location: string | null;
  profile_pic: string | null;
  is_available: boolean;
  service_price_npr: number | null;
  average_rating: number;
  total_reviews: number;
  distance_km: number | null;
};

export type ProviderPublicReview = {
  id: number;
  rating: number;
  comment: string;
  created_at: string;
  customer_name: string;
  customer_profile_pic: string | null;
};

export type PublicProviderDetails = Omit<SearchableProvider, 'distance_km'> & {
  category_description: string | null;
  is_available: boolean;
  verification_status: 'approved';
  completed_work_count: number;
};

export type ProviderSearchOptions = {
  sort?: 'relevance' | 'recent' | 'nearest';
  availability?: 'all' | 'online' | 'offline';
  limit?: number;
  offset?: number;
  categoryId?: number;
  signal?: AbortSignal;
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
    typeof value.is_available === 'boolean' &&
    isNullableNumber(value.service_price_npr) &&
    typeof value.average_rating === 'number' &&
    typeof value.total_reviews === 'number' &&
    isNullableNumber(value.distance_km)
  );
}

function isProviderPublicReview(value: unknown): value is ProviderPublicReview {
  return (
    isRecord(value) &&
    typeof value.id === 'number' &&
    typeof value.rating === 'number' &&
    typeof value.comment === 'string' &&
    typeof value.created_at === 'string' &&
    typeof value.customer_name === 'string' &&
    isNullableString(value.customer_profile_pic)
  );
}

function isPublicProviderDetails(value: unknown): value is PublicProviderDetails {
  return (
    isRecord(value) &&
    typeof value.id === 'number' &&
    typeof value.name === 'string' &&
    typeof value.category_name === 'string' &&
    isNullableString(value.category_description) &&
    isNullableString(value.location) &&
    isNullableString(value.profile_pic) &&
    typeof value.is_available === 'boolean' &&
    isNullableNumber(value.service_price_npr) &&
    value.verification_status === 'approved' &&
    typeof value.average_rating === 'number' &&
    typeof value.total_reviews === 'number' &&
    typeof value.completed_work_count === 'number' &&
    Number.isInteger(value.completed_work_count) &&
    value.completed_work_count >= 0
  );
}

export async function searchProviders(
  search: string,
  coordinates: Coordinates | null,
  options: ProviderSearchOptions = {}
): Promise<SearchableProvider[]> {
  const params = new URLSearchParams();
  if (search.trim()) params.set('search', search.trim());
  params.set('sort', options.sort ?? 'relevance');
  params.set('availability', options.availability ?? 'all');
  if (options.limit !== undefined) params.set('limit', String(options.limit));
  if (options.offset !== undefined) params.set('offset', String(options.offset));
  if (options.categoryId !== undefined) params.set('category_id', String(options.categoryId));
  if (coordinates) {
    params.set('latitude', String(coordinates.latitude));
    params.set('longitude', String(coordinates.longitude));
  }

  const response = await fetch(`${apiBaseUrl}/api/provider/directory?${params.toString()}`, {
    signal: options.signal
  });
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

export function fetchOnlineProviders(
  coordinates: Coordinates | null,
  limit = 3,
  signal?: AbortSignal
): Promise<SearchableProvider[]> {
  return searchProviders('', coordinates, { sort: 'nearest', availability: 'online', limit, signal });
}

export function fetchOfflineProviders(
  coordinates: Coordinates | null,
  limit = 30,
  signal?: AbortSignal
): Promise<SearchableProvider[]> {
  return searchProviders('', coordinates, { sort: 'nearest', availability: 'offline', limit, signal });
}

export async function fetchProviderDetails(
  id: number
): Promise<{ provider: PublicProviderDetails; reviews: ProviderPublicReview[] }> {
  const response = await fetch(`${apiBaseUrl}/api/provider/directory/${id}`);
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      isRecord(payload) && 'error' in payload
        ? String(payload.error)
        : `Unable to load provider details (HTTP ${response.status}).`;
    throw new Error(message);
  }
  if (
    !isRecord(payload) ||
    !isPublicProviderDetails(payload.provider) ||
    !Array.isArray(payload.reviews) ||
    !payload.reviews.every(isProviderPublicReview)
  ) {
    throw new Error('The server returned an invalid provider detail response.');
  }
  return { provider: payload.provider, reviews: payload.reviews };
}
