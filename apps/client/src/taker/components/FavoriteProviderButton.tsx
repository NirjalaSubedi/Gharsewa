import { Heart } from 'lucide-react';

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
      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-rose-600 shadow-sm transition hover:border-rose-300 hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:cursor-not-allowed disabled:opacity-50"
    >
      <Heart size={19} aria-hidden="true" fill={isFavorite ? 'currentColor' : 'none'} />
    </button>
  );
}
