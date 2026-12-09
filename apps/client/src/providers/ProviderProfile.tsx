import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Camera, FileCheck2, Loader2, MapPin } from 'lucide-react';
import { useCurrentLocation } from '../hooks/useCurrentLocation.js';
import {
  fetchCitizenshipPhoto,
  reuploadCitizenship,
  updateProviderProfile
} from './api.js';
import ProviderAvatar from './ProviderAvatar.js';
import type { ProviderProfile as ProviderProfileData } from './types.js';

type ProviderProfileProps = {
  token: string;
  profile: ProviderProfileData;
  onProfileUpdated: (profile: ProviderProfileData) => void;
  onCitizenshipUpdated: () => Promise<void>;
};

function statusStyle(status: ProviderProfileData['verification_status']) {
  if (status === 'approved') return 'bg-emerald-100 text-emerald-800';
  if (status === 'rejected') return 'bg-red-100 text-red-800';
  return 'bg-amber-100 text-amber-800';
}

export default function ProviderProfile({
  token,
  profile,
  onProfileUpdated,
  onCitizenshipUpdated
}: ProviderProfileProps) {
  const [name, setName] = useState(profile.name ?? '');
  const [location, setLocation] = useState(profile.location ?? '');
  const [servicePriceNpr, setServicePriceNpr] = useState(
    profile.service_price_npr?.toString() ?? ''
  );
  const [coordinates, setCoordinates] = useState(
    profile.latitude !== null && profile.longitude !== null
      ? { latitude: profile.latitude, longitude: profile.longitude }
      : null
  );
  const [profilePhoto, setProfilePhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoPreviewFailed, setPhotoPreviewFailed] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingCitizenship, setSavingCitizenship] = useState(false);
  const [frontFile, setFrontFile] = useState<File | null>(null);
  const [backFile, setBackFile] = useState<File | null>(null);
  const [frontPreview, setFrontPreview] = useState<string | null>(null);
  const [backPreview, setBackPreview] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const photoInput = useRef<HTMLInputElement>(null);
  const {
    city: detectedCity,
    loading: locationLoading,
    error: detectedLocationError,
    refresh: refreshLocation
  } = useCurrentLocation();

  useEffect(() => {
    setName(profile.name ?? '');
    setLocation(profile.location ?? '');
    setServicePriceNpr(profile.service_price_npr?.toString() ?? '');
    setCoordinates(
      profile.latitude !== null && profile.longitude !== null
        ? { latitude: profile.latitude, longitude: profile.longitude }
        : null
    );
  }, [
    profile.name,
    profile.location,
    profile.service_price_npr,
    profile.latitude,
    profile.longitude
  ]);

  useEffect(() => {
    setPhotoPreviewFailed(false);
    if (!profilePhoto) {
      setPhotoPreview(null);
      return;
    }
    const url = URL.createObjectURL(profilePhoto);
    setPhotoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [profilePhoto]);

  useEffect(() => {
    let active = true;
    const objectUrls: string[] = [];
    async function loadCitizenshipPhotos() {
      const entries = [
        ['front', profile.citizenship_front_url],
        ['back', profile.citizenship_back_url]
      ] as const;
      const results = await Promise.allSettled(
        entries.map(async ([side, storedUrl]) => {
          if (!storedUrl) return { side, url: null };
          const blob = await fetchCitizenshipPhoto(token, storedUrl);
          return { side, url: URL.createObjectURL(blob) };
        })
      );
      if (!active) {
        results.forEach((result) => {
          if (result.status === 'fulfilled' && result.value.url) URL.revokeObjectURL(result.value.url);
        });
        return;
      }

      let failed = false;
      for (const result of results) {
        if (result.status === 'rejected') {
          failed = true;
          continue;
        }
        const { side, url } = result.value;
        if (url) objectUrls.push(url);
        if (side === 'front') setFrontPreview(url);
        else setBackPreview(url);
      }
      setPhotoError(failed ? 'Unable to load one or more citizenship photos.' : '');
    }

    void loadCitizenshipPhotos();
    return () => {
      active = false;
      objectUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [profile.citizenship_front_url, profile.citizenship_back_url, token]);

  async function handleProfileSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingProfile(true);
    setError('');
    setNotice('');
    try {
      const updatedProfile = await updateProviderProfile(token, {
        name: name.trim(),
        location: location.trim(),
        latitude: coordinates?.latitude ?? null,
        longitude: coordinates?.longitude ?? null,
        servicePriceNpr: servicePriceNpr.trim() ? Number(servicePriceNpr) : null,
        ...(profilePhoto ? { profilePhoto } : {})
      });
      setProfilePhoto(null);
      if (photoInput.current) photoInput.current.value = '';
      onProfileUpdated(updatedProfile);
      setNotice('Profile updated.');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to update your profile.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function useDetectedLocation() {
    setError('');
    try {
      const current = await refreshLocation();
      setCoordinates(current.coordinates);
      if (current.city) {
        setLocation(current.city);
      } else {
        setError(detectedLocationError || 'Could not determine a city for your current location.');
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to detect your location.');
    }
  }

  async function handleCitizenshipReupload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!frontFile || !backFile) return;
    setSavingCitizenship(true);
    setError('');
    setNotice('');
    try {
      await reuploadCitizenship(token, frontFile, backFile);
      setFrontFile(null);
      setBackFile(null);
      await onCitizenshipUpdated();
      setNotice('Citizenship photos re-uploaded. Your account is pending review.');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to re-upload citizenship photos.');
    } finally {
      setSavingCitizenship(false);
    }
  }

  const citizenshipPhotos: { label: string; url: string | null }[] = [
    { label: 'Front side', url: frontPreview },
    { label: 'Back side', url: backPreview }
  ];

  return (
    <section id="provider-profile" className="card scroll-mt-24 p-5 sm:p-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Profile & verification</h2>
        <p className="mt-1 text-sm text-slate-500">Your service category is assigned and cannot be changed here.</p>
      </div>
      {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</p>}
      <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_1.2fr]">
        <div>
          <form onSubmit={handleProfileSave} className="space-y-4">
          <div className="flex items-center gap-4">
            {photoPreview && !photoPreviewFailed ? (
              <img
                src={photoPreview ?? ''}
                alt=""
                aria-hidden="true"
                onError={() => setPhotoPreviewFailed(true)}
                className="h-16 w-16 rounded-full object-cover"
              />
            ) : (
              <ProviderAvatar profile={profile} className="h-16 w-16 text-lg" />
            )}
            <div>
              <label
                htmlFor="provider-profile-photo"
                className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Camera size={16} aria-hidden="true" />
                Update photo
              </label>
              <input
                ref={photoInput}
                id="provider-profile-photo"
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(event) => {
                  setProfilePhoto(event.target.files?.[0] ?? null);
                  setError('');
                }}
              />
              <p className="mt-1 text-xs text-slate-500">Image file, up to 5 MB</p>
            </div>
          </div>
          {photoError && <p role="alert" className="text-xs text-amber-700">{photoError}</p>}
          <label className="block text-sm font-medium text-slate-700">
            Full name
            <input
              required
              minLength={2}
              maxLength={100}
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-orange-600"
            />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Email
            <input
              readOnly
              value={profile.email}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-500"
            />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Service category
            <input
              readOnly
              value={profile.category_name ?? 'Not assigned'}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-500"
            />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Fixed price per job (NPR)
            <input
              type="number"
              min="1"
              max="10000000"
              step="1"
              value={servicePriceNpr}
              onChange={(event) => setServicePriceNpr(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-orange-600"
              placeholder="Enter your standard price per job"
            />
            <span className="mt-1 block text-xs text-slate-500">
              Customers will see this on your profile and can adjust their booking offer.
            </span>
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Current location
            <span className="relative mt-1 block">
              <MapPin size={16} aria-hidden="true" className="absolute left-3 top-3 text-slate-400" />
              <input
                value={location}
                maxLength={255}
                onChange={(event) => {
                  setLocation(event.target.value);
                  setCoordinates(null);
                }}
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 outline-none focus:border-orange-600"
                placeholder="City or address"
              />
            </span>
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void useDetectedLocation()}
              disabled={locationLoading}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              {locationLoading ? (
                <Loader2 size={16} aria-hidden="true" className="animate-spin" />
              ) : (
                <MapPin size={16} aria-hidden="true" />
              )}
              {locationLoading ? 'Detecting...' : 'Use current GPS location'}
            </button>
            {detectedCity && (
              <span className="text-sm text-slate-500">Detected: {detectedCity}</span>
            )}
          </div>
          {detectedLocationError && (
            <p className="text-xs text-amber-700">{detectedLocationError}</p>
          )}
          <button
            type="submit"
            disabled={savingProfile}
            className="rounded-lg bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
          >
            {savingProfile ? 'Saving...' : 'Save profile'}
          </button>
          </form>
        </div>

        <div className="rounded-2xl border border-slate-200 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-slate-900">Citizenship verification</h3>
              <p className="mt-1 text-sm text-slate-500">Uploaded citizenship document images</p>
            </div>
            <span className={`rounded-full px-3 py-1 text-sm font-semibold capitalize ${statusStyle(profile.verification_status)}`}>
              {profile.verification_status || 'pending'}
            </span>
          </div>
          {profile.rejection_reason && (
            <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">
              <strong>Reason:</strong> {profile.rejection_reason}
            </p>
          )}
          <div className="mt-4 grid grid-cols-2 gap-3">
            {citizenshipPhotos.map(({ label, url }) => (
              <div key={label} className="min-w-0">
                <p className="mb-2 text-xs font-semibold text-slate-600">{label}</p>
                {url ? (
                  <img src={url} alt={`Citizenship ${label.toLowerCase()}`} className="h-36 w-full rounded-lg border border-slate-200 object-contain" />
                ) : (
                  <div className="flex h-36 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 text-slate-400">
                    <FileCheck2 size={26} aria-label={`${label} photo unavailable`} />
                  </div>
                )}
              </div>
            ))}
          </div>
          {profile.verification_status === 'rejected' && (
            <form onSubmit={handleCitizenshipReupload} className="mt-5 space-y-3 border-t border-slate-100 pt-4">
              <h4 className="font-semibold text-slate-800">Re-upload both sides</h4>
              <label className="block text-sm text-slate-600">
                Front photo
                <input
                  type="file"
                  accept="image/*"
                  required
                  onChange={(event) => setFrontFile(event.target.files?.[0] ?? null)}
                  className="mt-1 block w-full text-sm"
                />
              </label>
              <label className="block text-sm text-slate-600">
                Back photo
                <input
                  type="file"
                  accept="image/*"
                  required
                  onChange={(event) => setBackFile(event.target.files?.[0] ?? null)}
                  className="mt-1 block w-full text-sm"
                />
              </label>
              <button
                type="submit"
                disabled={savingCitizenship || !frontFile || !backFile}
                className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
              >
                {savingCitizenship ? 'Uploading...' : 'Submit for review'}
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
