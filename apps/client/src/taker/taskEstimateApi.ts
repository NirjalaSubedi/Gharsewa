import { apiBaseUrl } from '../providers/api.js';

export type EstimateRequest = {
  query: string;
  latitude: number | null;
  longitude: number | null;
  city: string | null;
};

export type ServiceEstimate = {
  category_id: number;
  category_name: string;
  base_min_npr: number;
  base_max_npr: number;
  estimated_duration: string;
  cost_factors: string;
  confidence: 'high' | 'medium' | 'low';
  source: 'gemini' | 'keyword_fallback';
};

export type MatchedProvider = {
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
  adjusted_min_npr: number;
  adjusted_max_npr: number;
  travel_adjustment_min_npr: number;
  travel_adjustment_max_npr: number;
  service_zone: 'local' | 'extended' | 'location_match' | 'unknown';
  service_zone_label: string;
  citizenship_verified: true;
};

export type LocationCoverage = {
  city: string;
  provider_count: number;
  distance_km: number | null;
};

export type EstimateResponse = {
  estimate: ServiceEstimate;
  providers: MatchedProvider[];
  available_locations: LocationCoverage[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isNullableString(value: unknown): value is string | null {
  return typeof value === 'string' || value === null;
}

function isNullableFiniteNumber(value: unknown): value is number | null {
  return value === null || (typeof value === 'number' && Number.isFinite(value));
}

function isServiceEstimate(value: unknown): value is ServiceEstimate {
  return (
    isRecord(value) &&
    Number.isInteger(value.category_id) &&
    typeof value.category_name === 'string' &&
    typeof value.base_min_npr === 'number' &&
    Number.isFinite(value.base_min_npr) &&
    typeof value.base_max_npr === 'number' &&
    Number.isFinite(value.base_max_npr) &&
    typeof value.estimated_duration === 'string' &&
    typeof value.cost_factors === 'string' &&
    (value.confidence === 'high' || value.confidence === 'medium' || value.confidence === 'low') &&
    (value.source === 'gemini' || value.source === 'keyword_fallback')
  );
}

function isMatchedProvider(value: unknown): value is MatchedProvider {
  return (
    isRecord(value) &&
    Number.isInteger(value.id) &&
    typeof value.name === 'string' &&
    typeof value.category_name === 'string' &&
    isNullableString(value.location) &&
    isNullableString(value.profile_pic) &&
    typeof value.is_available === 'boolean' &&
    isNullableFiniteNumber(value.service_price_npr) &&
    typeof value.average_rating === 'number' &&
    Number.isFinite(value.average_rating) &&
    Number.isInteger(value.total_reviews) &&
    isNullableFiniteNumber(value.distance_km) &&
    typeof value.adjusted_min_npr === 'number' &&
    Number.isFinite(value.adjusted_min_npr) &&
    typeof value.adjusted_max_npr === 'number' &&
    Number.isFinite(value.adjusted_max_npr) &&
    typeof value.travel_adjustment_min_npr === 'number' &&
    Number.isFinite(value.travel_adjustment_min_npr) &&
    typeof value.travel_adjustment_max_npr === 'number' &&
    Number.isFinite(value.travel_adjustment_max_npr) &&
    (value.service_zone === 'local' ||
      value.service_zone === 'extended' ||
      value.service_zone === 'location_match' ||
      value.service_zone === 'unknown') &&
    typeof value.service_zone_label === 'string' &&
    value.citizenship_verified === true
  );
}

function isLocationCoverage(value: unknown): value is LocationCoverage {
  return (
    isRecord(value) &&
    typeof value.city === 'string' &&
    typeof value.provider_count === 'number' &&
    Number.isInteger(value.provider_count) &&
    value.provider_count >= 0 &&
    isNullableFiniteNumber(value.distance_km)
  );
}

function isEstimateResponse(value: unknown): value is EstimateResponse {
  return (
    isRecord(value) &&
    isServiceEstimate(value.estimate) &&
    Array.isArray(value.providers) &&
    value.providers.every(isMatchedProvider) &&
    Array.isArray(value.available_locations) &&
    value.available_locations.every(isLocationCoverage)
  );
}

export async function estimateService(
  request: EstimateRequest,
  signal?: AbortSignal
): Promise<EstimateResponse> {
  const response = await fetch(`${apiBaseUrl}/api/ai/estimate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
    signal
  });
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error('The server returned an invalid estimate response.');
  }

  if (!response.ok) {
    const error = isRecord(payload) ? payload.error : null;
    const message =
      typeof error === 'string'
        ? error
        : isRecord(error) && typeof error.message === 'string'
          ? error.message
          : `Unable to estimate service cost (HTTP ${response.status}).`;
    throw new Error(message);
  }
  if (!isEstimateResponse(payload)) {
    throw new Error('The server returned an invalid estimate response.');
  }
  return payload;
}
