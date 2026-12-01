import { useEffect, useState } from 'react';
import { UserRound } from 'lucide-react';
import { resolveImageUrl } from './api.js';
import type { ProviderProfile } from './types.js';

export default function ProviderAvatar({
  profile,
  name,
  photoUrl,
  className
}: {
  profile?: ProviderProfile;
  name?: string | null;
  photoUrl?: string | null;
  className: string;
}) {
  const imageUrl = resolveImageUrl(
    photoUrl || profile?.profile_photo_url || profile?.profile_pic
  );
  const [imageFailed, setImageFailed] = useState(false);
  const displayName = name?.trim() || profile?.name?.trim() || profile?.email || 'User';

  useEffect(() => setImageFailed(false), [imageUrl]);

  if (imageUrl && !imageFailed) {
    return (
      <img
        src={imageUrl}
        alt=""
        aria-hidden="true"
        onError={() => setImageFailed(true)}
        className={`${className} rounded-full object-cover`}
      />
    );
  }

  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');

  return (
    <span
      role="img"
      aria-label={`${displayName} profile`}
      className={`${className} flex items-center justify-center rounded-full bg-orange-100 font-bold text-orange-600`}
    >
      {initials || <UserRound aria-hidden="true" />}
    </span>
  );
}
