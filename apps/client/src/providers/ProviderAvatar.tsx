import { useEffect, useState } from 'react';
import { UserRound } from 'lucide-react';
import { resolveImageUrl } from './api.js';
import type { ProviderProfile } from './types.js';

export default function ProviderAvatar({
  profile,
  name,
  photoUrl,
  className,
  isOnline
}: {
  profile?: ProviderProfile;
  name?: string | null;
  photoUrl?: string | null;
  className: string;
  isOnline?: boolean;
}) {
  const imageUrl = resolveImageUrl(
    photoUrl || profile?.profile_photo_url || profile?.profile_pic
  );
  const [imageFailed, setImageFailed] = useState(false);
  const displayName = name?.trim() || profile?.name?.trim() || profile?.email || 'User';

  useEffect(() => setImageFailed(false), [imageUrl]);

  const avatar = imageUrl && !imageFailed ? (
    <img
      src={imageUrl}
      alt=""
      aria-hidden="true"
      onError={() => setImageFailed(true)}
      className={`${className} rounded-full object-cover`}
    />
  ) : (
    <span
      role="img"
      aria-label={`${displayName} profile`}
      className={`${className} flex items-center justify-center rounded-full bg-orange-100 font-bold text-orange-600`}
    >
      {displayName
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part.charAt(0).toUpperCase())
        .join('') || <UserRound aria-hidden="true" />}
    </span>
  );

  return isOnline ? (
    <span className="relative inline-flex shrink-0" title="Online">
      {avatar}
      <span
        aria-hidden="true"
        className="absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full border-2 border-white bg-emerald-500"
      />
    </span>
  ) : avatar;
}
