import { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { fetchTakerProfile, TakerApiError } from './api.js';
import {
  addFavoriteProvider,
  fetchFavoriteProviders,
  removeFavoriteProvider
} from './favoriteProvidersApi.js';
import type { SearchableProvider } from './providerSearchApi.js';

export function useFavoriteProviders() {
  const [token] = useState(() => localStorage.getItem('gharsewaToken') ?? '');
  const [favoriteProviders, setFavoriteProviders] = useState<SearchableProvider[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<Set<number>>(() => new Set());
  const [savingProviderIds, setSavingProviderIds] = useState<Set<number>>(() => new Set());
  const [isTaker, setIsTaker] = useState(false);
  const [loading, setLoading] = useState(Boolean(token));
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();

    async function loadFavorites() {
      try {
        const profile = await fetchTakerProfile(token);
        if (controller.signal.aborted || profile.role !== 'taker') return;
        setIsTaker(true);
        const providers = await fetchFavoriteProviders(token, controller.signal);
        setFavoriteProviders(providers);
        setFavoriteIds(new Set(providers.map((provider) => provider.id)));
      } catch (failure) {
        if (!controller.signal.aborted) {
          const message =
            failure instanceof TakerApiError && failure.status === 401
              ? 'Your session expired. Sign in again to manage favorites.'
              : failure instanceof Error
                ? failure.message
                : 'Unable to load your favorites.';
          setError(message);
          toast.error(message);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadFavorites();
    return () => controller.abort();
  }, [token]);

  async function toggleFavorite(providerId: number) {
    if (!token) {
      window.location.assign('/signin');
      return;
    }
    if (!isTaker) {
      toast.error('Only customer accounts can save favorite providers.');
      return;
    }
    if (savingProviderIds.has(providerId)) return;

    const currentlyFavorite = favoriteIds.has(providerId);
    setSavingProviderIds((currentIds) => new Set(currentIds).add(providerId));
    setError('');
    try {
      if (currentlyFavorite) {
        await removeFavoriteProvider(token, providerId);
        setFavoriteProviders((currentProviders) =>
          currentProviders.filter((provider) => provider.id !== providerId)
        );
        setFavoriteIds((currentIds) => {
          const nextIds = new Set(currentIds);
          nextIds.delete(providerId);
          return nextIds;
        });
        toast.success('Removed from favorites.');
      } else {
        await addFavoriteProvider(token, providerId);
        setFavoriteIds((currentIds) => new Set(currentIds).add(providerId));
        toast.success('Added to favorites.');
      }
    } catch (failure) {
      const message =
        failure instanceof Error ? failure.message : 'Unable to update your favorites.';
      setError(message);
      toast.error(message);
    } finally {
      setSavingProviderIds((currentIds) => {
        const nextIds = new Set(currentIds);
        nextIds.delete(providerId);
        return nextIds;
      });
    }
  }

  return {
    error,
    favoriteIds,
    favoriteProviders,
    isTaker,
    loading,
    savingProviderIds,
    token,
    toggleFavorite
  };
}
