import { Bookmark } from 'lucide-react';

type FavoriteProviderButtonProps = {
  providerId: number;
  providerName: string;
  isFavorite: boolean;
  disabled?: boolean;
  onToggle: (providerId: number) => void;
};

export default function FavoriteProviderButton({
  providerId,
  providerName,
  isFavorite,
  disabled = false,
  onToggle
}: FavoriteProviderButtonProps) {
  const label = isFavorite
    ? `Remove ${providerName} from favorites`
    : `Add ${providerName} to favorites`;

  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={isFavorite}
      title={label}
      disabled={disabled}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onToggle(providerId);
      }}
      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-orange-600 transition hover:text-orange-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 disabled:cursor-not-allowed disabled:opacity-50"
    >
      <Bookmark size={16} aria-hidden="true" fill={isFavorite ? 'currentColor' : 'none'} />
    </button>
  );
}
