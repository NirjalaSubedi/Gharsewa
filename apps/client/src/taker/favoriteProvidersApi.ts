import { apiBaseUrl } from '../providers/api.js';
import { isSearchableProvider, type SearchableProvider } from './providerSearchApi.js';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function getErrorMessage(payload: unknown, fallback: string): string {
  return isRecord(payload) && 'error' in payload ? String(payload.error) : fallback;
}

export async function fetchFavoriteProviders(
  token: string,
  signal?: AbortSignal
): Promise<SearchableProvider[]> {
  const response = await fetch(`${apiBaseUrl}/api/provider/favorites`, {
    headers: { Authorization: `Bearer ${token}` },
    signal
  });
  const payload: unknown = await response.json();
  if (!response.ok) {
    throw new Error(getErrorMessage(payload, `Unable to load favorites (HTTP ${response.status}).`));
  }
  if (
    !isRecord(payload) ||
    !Array.isArray(payload.providers) ||
    !payload.providers.every(isSearchableProvider)
  ) {
    throw new Error('The server returned an invalid favorites response.');
  }
  return payload.providers;
}

async function updateFavorite(
  token: string,
  providerId: number,
  method: 'POST' | 'DELETE'
): Promise<void> {
  const response = await fetch(`${apiBaseUrl}/api/provider/favorites/${providerId}`, {
    method,
    headers: { Authorization: `Bearer ${token}` }
  });
  if (!response.ok) {
    const payload: unknown = await response.json();
    throw new Error(
      getErrorMessage(payload, `Unable to update favorites (HTTP ${response.status}).`)
    );
  }
}

export function addFavoriteProvider(token: string, providerId: number): Promise<void> {
  return updateFavorite(token, providerId, 'POST');
}

export function removeFavoriteProvider(token: string, providerId: number): Promise<void> {
  return updateFavorite(token, providerId, 'DELETE');
}
