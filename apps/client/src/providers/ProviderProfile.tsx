import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Camera,
  ChevronDown,
  FileCheck2,
  KeyRound,
  Loader2,
  MapPin,
  ShieldCheck,
  Trash2
} from 'lucide-react';
import { useCurrentLocation } from '../hooks/useCurrentLocation.js';
import {
  changeProviderPassword,
  deleteProviderAccount,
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
  onAccountDeleted: () => void;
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
  onCitizenshipUpdated,
  onAccountDeleted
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
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [passwordNotice, setPasswordNotice] = useState('');
  const [accountSecurityOpen, setAccountSecurityOpen] = useState(false);
  const [deleteFormOpen, setDeleteFormOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [deleteNotice, setDeleteNotice] = useState('');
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

  async function handlePasswordChange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match.');
      return;
    }

    setPasswordSaving(true);
    setPasswordError('');
    setPasswordNotice('');
    try {
      await changeProviderPassword(token, currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordNotice('Your password has been updated.');
    } catch (failure) {
      setPasswordError(
        failure instanceof Error ? failure.message : 'Unable to update your password.'
      );
    } finally {
      setPasswordSaving(false);
    }
  }

  async function handleAccountDelete(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (deleteConfirmation !== 'DELETE') {
      setDeleteError('Type DELETE to confirm account removal.');
      return;
    }

    setDeletingAccount(true);
    setDeleteError('');
    setDeleteNotice('');
    try {
      const result = await deleteProviderAccount(token, deletePassword);
      setDeleteNotice(
        result.cleanupWarning
          ? result.cleanupWarning
          : 'Account deleted. Signing you out...'
      );
      window.setTimeout(onAccountDeleted, 1800);
    } catch (failure) {
      setDeleteError(
        failure instanceof Error ? failure.message : 'Unable to delete your account.'
      );
      setDeletingAccount(false);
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
            Fixed price per job (Rs)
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

      <div className="mt-7 border-t border-slate-200 pt-6">
        <button
          type="button"
          aria-expanded={accountSecurityOpen}
          aria-controls="provider-account-security-panel"
          onClick={() => setAccountSecurityOpen((open) => !open)}
          className="flex w-full items-center justify-between gap-4 rounded-xl text-left outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2"
        >
          <span>
            <span className="block text-lg font-bold text-slate-900">Account security</span>
            <span className="mt-1 block text-sm text-slate-500">
              Keep your account protected and manage your access.
            </span>
          </span>
          <ChevronDown
            size={20}
            aria-hidden="true"
            className={`shrink-0 text-slate-500 transition-transform ${accountSecurityOpen ? 'rotate-180' : ''}`}
          />
        </button>
        <div
          id="provider-account-security-panel"
          hidden={!accountSecurityOpen}
          className="mt-4"
        >
          <div className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="mb-4 flex items-center gap-3">
              <span className="rounded-xl bg-orange-50 p-2.5 text-orange-700">
                <ShieldCheck size={20} aria-hidden="true" />
              </span>
              <div>
                <h4 className="font-bold text-slate-900">Reset password</h4>
                <p className="text-sm text-slate-500">Choose a new password for your account.</p>
              </div>
            </div>
            <form onSubmit={(event) => void handlePasswordChange(event)} className="space-y-3">
              <label className="block text-sm font-medium text-slate-700">
                Current password
                <input
                  type="password"
                  autoComplete="current-password"
                  required
                  maxLength={72}
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-orange-600 focus:ring-2 focus:ring-orange-100"
                />
              </label>
              <label className="block text-sm font-medium text-slate-700">
                New password
                <input
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  maxLength={72}
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-orange-600 focus:ring-2 focus:ring-orange-100"
                />
              </label>
              <label className="block text-sm font-medium text-slate-700">
                Confirm new password
                <input
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  maxLength={72}
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-orange-600 focus:ring-2 focus:ring-orange-100"
                />
              </label>
              {passwordError && (
                <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                  {passwordError}
                </p>
              )}
              {passwordNotice && (
                <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">
                  {passwordNotice}
                </p>
              )}
              <button
                type="submit"
                disabled={passwordSaving}
                className="inline-flex items-center gap-2 rounded-lg bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:opacity-60"
              >
                {passwordSaving ? (
                  <Loader2 size={16} aria-hidden="true" className="animate-spin" />
                ) : (
                  <KeyRound size={16} aria-hidden="true" />
                )}
                {passwordSaving ? 'Updating...' : 'Update password'}
              </button>
            </form>
          </section>

          <section className="rounded-2xl border border-red-200 bg-red-50/50 p-5">
            <div className="mb-3 flex items-center gap-3">
              <span className="rounded-xl bg-red-100 p-2.5 text-red-700">
                <Trash2 size={20} aria-hidden="true" />
              </span>
              <div>
                <h4 className="font-bold text-red-900">Delete account</h4>
                <p className="text-sm text-red-800/80">Permanently remove your provider account.</p>
              </div>
            </div>
            <p className="text-sm leading-6 text-slate-600">
              This permanently deletes your profile, bookings, chats, reviews, and verification
              files. This action cannot be undone.
            </p>
            {deleteError && (
              <p role="alert" className="mt-3 rounded-lg bg-red-100 p-3 text-sm text-red-800">
                {deleteError}
              </p>
            )}
            {deleteNotice && (
              <p role="status" className="mt-3 rounded-lg bg-amber-100 p-3 text-sm text-amber-900">
                {deleteNotice}
              </p>
            )}
            {deleteFormOpen ? (
              <form onSubmit={(event) => void handleAccountDelete(event)} className="mt-4 space-y-3">
                <label className="block text-sm font-medium text-slate-700">
                  Current password
                  <input
                    type="password"
                    autoComplete="current-password"
                    required
                    maxLength={72}
                    value={deletePassword}
                    onChange={(event) => setDeletePassword(event.target.value)}
                    className="mt-1 w-full rounded-lg border border-red-200 bg-white px-3 py-2 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100"
                  />
                </label>
                <label className="block text-sm font-medium text-slate-700">
                  Type <span className="font-bold text-red-700">DELETE</span> to confirm
                  <input
                    required
                    value={deleteConfirmation}
                    onChange={(event) => setDeleteConfirmation(event.target.value)}
                    className="mt-1 w-full rounded-lg border border-red-200 bg-white px-3 py-2 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100"
                  />
                </label>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="submit"
                    disabled={deletingAccount || deleteConfirmation !== 'DELETE'}
                    className="inline-flex items-center gap-2 rounded-lg bg-red-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-800 disabled:opacity-60"
                  >
                    {deletingAccount && (
                      <Loader2 size={16} aria-hidden="true" className="animate-spin" />
                    )}
                    {deletingAccount ? 'Deleting...' : 'Permanently delete account'}
                  </button>
                  <button
                    type="button"
                    disabled={deletingAccount}
                    onClick={() => {
                      setDeleteFormOpen(false);
                      setDeletePassword('');
                      setDeleteConfirmation('');
                      setDeleteError('');
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setDeleteFormOpen(true);
                  setDeleteError('');
                  setDeleteNotice('');
                }}
                className="mt-4 inline-flex items-center gap-2 rounded-lg border border-red-300 bg-white px-4 py-2.5 text-sm font-semibold text-red-700 transition hover:bg-red-100"
              >
                <Trash2 size={16} aria-hidden="true" />
                Delete my account
              </button>
            )}
          </section>
          </div>
        </div>
      </div>
    </section>
  );
}
