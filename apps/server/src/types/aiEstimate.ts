export interface EstimateRequest {
  query: string;
  latitude: number | null;
  longitude: number | null;
  city: string | null;
}

export interface EstimateSummary {
  category_id: number;
  category_name: string;
  base_min_npr: number;
  base_max_npr: number;
  estimated_duration: string;
  cost_factors: string;
  confidence: 'high' | 'medium' | 'low';
  source: 'gemini' | 'keyword_fallback';
}

export type ProviderServiceZone = 'local' | 'extended' | 'location_match' | 'unknown';

export interface MatchedProvider {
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
  service_zone: ProviderServiceZone;
  service_zone_label: string;
  citizenship_verified: true;
}

export interface LocationCoverage {
  city: string;
  provider_count: number;
  distance_km: number | null;
}

export interface EstimateResponse {
  estimate: EstimateSummary;
  providers: MatchedProvider[];
  available_locations: LocationCoverage[];
}
