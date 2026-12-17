import { apiBaseUrl } from '../providers/api.js';

export async function getProviderCount(signal?: AbortSignal): Promise<number> {
  const response = await fetch(`${apiBaseUrl}/api/provider/stats/provider-count`, { signal });
  if (!response.ok) throw new Error('Failed to fetch provider count');
  const data = (await response.json()) as { count?: number };
  return typeof data.count === 'number' ? data.count : 0;
}
import type { Coordinates } from '../hooks/useCurrentLocation.js';

export type SearchableProvider = {
  id: number;
  name: string;
  category_name: string;
  location: string | null;
  profile_pic: string | null;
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

export type RecentProviderReview = ProviderPublicReview & {
  provider_id: number;
  provider_name: string;
  provider_category_name: string | null;
  provider_photo: string | null;
  customer_id: number;
};

export type PublicProviderDetails = Omit<SearchableProvider, 'distance_km'> & {
  category_description: string | null;
  verification_status: 'approved';
  completed_work_count: number;
};

export type ProviderSearchOptions = {
  sort?: 'relevance' | 'recent' | 'nearest';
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

export function isSearchableProvider(value: unknown): value is SearchableProvider {
  return (
    isRecord(value) &&
    typeof value.id === 'number' &&
    typeof value.name === 'string' &&
    typeof value.category_name === 'string' &&
    isNullableString(value.location) &&
    isNullableString(value.profile_pic) &&
    isNullableNumber(value.service_price_npr) &&
    typeof value.average_rating === 'number' &&
    typeof value.total_reviews === 'number' &&
    isNullableNumber(value.distance_km)
  );
}

function isRecentProviderReview(value: unknown): value is RecentProviderReview {
  if (!isProviderPublicReview(value)) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.provider_id === 'number' &&
    typeof record.customer_id === 'number' &&
    typeof record.provider_name === 'string' &&
    isNullableString(record.provider_category_name) &&
    isNullableString(record.provider_photo)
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

export async function fetchRecentReviews(
  signal?: AbortSignal
): Promise<RecentProviderReview[]> {
  const response = await fetch(`${apiBaseUrl}/api/provider/reviews/recent`, { signal });
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      isRecord(payload) && 'error' in payload
        ? String(payload.error)
        : `Unable to load recent reviews (HTTP ${response.status}).`;
    throw new Error(message);
  }
  if (
    !isRecord(payload) ||
    !Array.isArray(payload.reviews) ||
    !payload.reviews.every(isRecentProviderReview)
  ) {
    throw new Error('The server returned an invalid reviews response.');
  }
  return payload.reviews;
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
