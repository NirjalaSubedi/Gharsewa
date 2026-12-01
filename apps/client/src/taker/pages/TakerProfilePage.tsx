import { useEffect, useState } from 'react';
import { ArrowLeft, BadgeCheck, CalendarDays, Mail, MapPin } from 'lucide-react';
import ProviderAvatar from '../../providers/ProviderAvatar.js';
import { resolveImageUrl } from '../../providers/api.js';
import { fetchTakerProfile, TakerApiError, type TakerProfile } from '../api.js';

export default function TakerProfilePage() {
  const [profile, setProfile] = useState<TakerProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const token = localStorage.getItem('gharsewaToken');
    if (!token) {
      window.location.replace('/signin');
      return;
    }
    const validatedToken = token;

    let active = true;
    async function loadProfile() {
      try {
        const user = await fetchTakerProfile(validatedToken);
        if (!active) return;
        if (user.role !== 'taker') {
          window.location.replace(user.role === 'provider' ? '/provider/dashboard' : '/admin');
          return;
        }
        setProfile(user);
      } catch (failure) {
        if (!active) return;
        if (failure instanceof TakerApiError && failure.status === 401) {
          localStorage.removeItem('gharsewaToken');
          window.location.replace('/signin');
          return;
        }
        setError(failure instanceof Error ? failure.message : 'Unable to load your profile.');
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadProfile();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <main className="flex min-h-[calc(100vh-4.25rem)] items-center justify-center bg-slate-50 text-slate-600">
        Loading your profile...
      </main>
    );
  }

  if (!profile) {
    return (
      <main className="min-h-[calc(100vh-4.25rem)] bg-slate-50 px-4 py-12">
        <section className="mx-auto max-w-xl rounded-2xl bg-white p-6 text-center shadow-sm">
          <h1 className="text-xl font-bold text-slate-900">Unable to load profile</h1>
          <p role="alert" className="mt-3 text-sm text-red-600">
            {error || 'Your profile could not be found.'}
          </p>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-[calc(100vh-4.25rem)] bg-slate-50 px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-3xl">
        <a
          href="/"
          className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-orange-600"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          Back to home
        </a>
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="bg-gradient-to-r from-orange-700 via-orange-600 to-amber-600 px-6 py-7 text-white sm:px-8">
            <div className="flex items-center gap-4">
              <ProviderAvatar
                name={profile.name}
                photoUrl={resolveImageUrl(profile.profile_photo_url || profile.profile_pic)}
                className="h-20 w-20 border-4 border-white/80 text-xl"
              />
              <div className="min-w-0">
                <h1 className="truncate text-2xl font-bold">{profile.name || 'GharSewa user'}</h1>
                <p className="mt-1 text-sm text-orange-100">Customer profile</p>
              </div>
            </div>
          </div>
          <div className="p-6 sm:p-8">
            <h2 className="text-lg font-bold text-slate-900">Profile information</h2>
            <dl className="mt-5 divide-y divide-slate-100">
              <div className="flex gap-3 py-4">
                <Mail size={18} className="mt-0.5 shrink-0 text-orange-600" aria-hidden="true" />
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Email
                  </dt>
                  <dd className="mt-1 break-all text-sm font-medium text-slate-800">
                    {profile.email}
                  </dd>
                </div>
              </div>
              <div className="flex gap-3 py-4">
                <MapPin size={18} className="mt-0.5 shrink-0 text-orange-600" aria-hidden="true" />
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Location
                  </dt>
                  <dd className="mt-1 text-sm font-medium text-slate-800">
                    {profile.location || 'Not added'}
                  </dd>
                </div>
              </div>
              <div className="flex gap-3 py-4">
                <BadgeCheck size={18} className="mt-0.5 shrink-0 text-orange-600" aria-hidden="true" />
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Email verification
                  </dt>
                  <dd className="mt-1 text-sm font-medium text-slate-800">
                    {profile.is_email_verified ? 'Verified' : 'Not verified'}
                  </dd>
                </div>
              </div>
              <div className="flex gap-3 py-4">
                <CalendarDays size={18} className="mt-0.5 shrink-0 text-orange-600" aria-hidden="true" />
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Member since
                  </dt>
                  <dd className="mt-1 text-sm font-medium text-slate-800">
                    {new Date(profile.created_at).toLocaleDateString()}
                  </dd>
                </div>
              </div>
            </dl>
          </div>
        </section>
      </div>
    </main>
  );
}
