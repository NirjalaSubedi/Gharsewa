import { BriefcaseBusiness, House, MapPin } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { getRegistrationCategories, registerAccount, type ProviderCategory } from '../services/authService.js';

type UserRole = 'taker' | 'provider' | 'admin';
type Coordinates = { latitude: number; longitude: number };

type LoginResponse = {
  token: string;
  user: {
    id: number;
    email: string;
    role: UserRole;
  };
};

function isLoginResponse(value: unknown): value is LoginResponse {
  if (typeof value !== 'object' || value === null || !('user' in value)) {
    return false;
  }

  const response = value as { token?: unknown; user?: unknown };
  if (typeof response.token !== 'string' || typeof response.user !== 'object' || response.user === null) {
    return false;
  }

  const user = response.user as { id?: unknown; email?: unknown; role?: unknown };
  return (
    typeof user.id === 'number' &&
    typeof user.email === 'string' &&
    (user.role === 'taker' || user.role === 'provider' || user.role === 'admin')
  );
}

function getCurrentCoordinates(): Promise<Coordinates> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Geolocation is not supported by this browser.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude }),
      (geolocationError) => {
        const message =
          geolocationError.code === geolocationError.PERMISSION_DENIED
            ? 'Location permission was denied.'
            : geolocationError.code === geolocationError.POSITION_UNAVAILABLE
              ? 'Your current location is unavailable.'
              : geolocationError.code === geolocationError.TIMEOUT
                ? 'Location request timed out.'
                : 'Unable to get your location.';
        reject(new Error(message));
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  });
}

function getPlaceName(value: unknown): string | null {
  if (typeof value !== 'object' || value === null || !('address' in value)) return null;
  const address = value.address;
  if (typeof address !== 'object' || address === null) return null;

  const fields = ['city', 'town', 'municipality', 'suburb', 'village'] as const;
  for (const field of fields) {
    const placeName = Reflect.get(address, field);
    if (typeof placeName === 'string' && placeName.trim()) return placeName.trim();
  }
  return null;
}

function requireProviderCitizenshipFiles(
  front: File | null,
  back: File | null
): { citizenshipFront: File; citizenshipBack: File } {
  if (!front || !back) {
    throw new Error('Upload both the front and back photos of your citizenship document.');
  }
  return { citizenshipFront: front, citizenshipBack: back };
}

export default function SignInPage() {
  const [selectedRole, setSelectedRole] = useState<UserRole | null>(null);
  const [signupStep, setSignupStep] = useState<'role' | 'details' | 'verify' | 'complete' | null>(null);
  const [registrationDetailsStep, setRegistrationDetailsStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [location, setLocation] = useState('');
  const locationEdited = useRef(false);
  const [coordinates, setCoordinates] = useState<Coordinates | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [locationError, setLocationError] = useState('');
  const [profilePhoto, setProfilePhoto] = useState<File | null>(null);
  const [profilePhotoPreview, setProfilePhotoPreview] = useState<string | null>(null);
  const profilePhotoInput = useRef<HTMLInputElement>(null);
  const [providerCategories, setProviderCategories] = useState<ProviderCategory[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [isLoadingCategories, setIsLoadingCategories] = useState(false);
  const [categoryLoadError, setCategoryLoadError] = useState('');
  const [categoryLoadAttempt, setCategoryLoadAttempt] = useState(0);
  const [citizenshipFront, setCitizenshipFront] = useState<File | null>(null);
  const [citizenshipBack, setCitizenshipBack] = useState<File | null>(null);
  const [citizenshipFrontPreview, setCitizenshipFrontPreview] = useState<string | null>(null);
  const [citizenshipBackPreview, setCitizenshipBackPreview] = useState<string | null>(null);
  const citizenshipFrontInput = useRef<HTMLInputElement>(null);
  const citizenshipBackInput = useRef<HTMLInputElement>(null);
  const [otp, setOtp] = useState('');
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function detectCurrentLocation(signal?: AbortSignal, isActive: () => boolean = () => true) {
    setLocationError('');
    setIsLocating(true);

    try {
      const currentCoordinates = await getCurrentCoordinates();
      if (!isActive()) return;
      setCoordinates(currentCoordinates);

      const query = new URLSearchParams({
        format: 'json',
        lat: String(currentCoordinates.latitude),
        lon: String(currentCoordinates.longitude),
        'accept-language': 'en'
      });
      const response = await fetch(`https://nominatim.openstreetmap.org/reverse?${query}`, {
        headers: { Accept: 'application/json' },
        signal
      });
      if (!response.ok) {
        throw new Error(`Location lookup failed (HTTP ${response.status})`);
      }

      const placeName = getPlaceName(await response.json());
      if (!placeName) {
        throw new Error('Could not determine a city or municipality for your location.');
      }
      if (isActive() && !locationEdited.current) setLocation(placeName);
    } catch (locationFailure) {
      if (
        isActive() &&
        !(locationFailure instanceof Error && locationFailure.name === 'AbortError')
      ) {
        setLocationError(
          locationFailure instanceof Error ? locationFailure.message : 'Unable to detect your location.'
        );
      }
    } finally {
      if (isActive()) setIsLocating(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    void detectCurrentLocation(controller.signal, () => active);
    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  useEffect(() => {
    if (
      signupStep !== 'details' ||
      selectedRole !== 'provider' ||
      registrationDetailsStep !== 3
    ) {
      return;
    }

    const controller = new AbortController();
    let active = true;
    setIsLoadingCategories(true);
    setCategoryLoadError('');

    void getRegistrationCategories(controller.signal)
      .then((categories) => {
        if (!active) return;
        setProviderCategories(categories);
        setSelectedCategoryId((current) =>
          categories.some((category) => String(category.id) === current) ? current : ''
        );
      })
      .catch((categoryFailure) => {
        if (active && !(categoryFailure instanceof Error && categoryFailure.name === 'AbortError')) {
          setCategoryLoadError(
            categoryFailure instanceof Error
              ? categoryFailure.message
              : 'Unable to load provider categories.'
          );
        }
      })
      .finally(() => {
        if (active) setIsLoadingCategories(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [signupStep, selectedRole, registrationDetailsStep, categoryLoadAttempt]);

  useEffect(() => {
    if (!profilePhoto) {
      setProfilePhotoPreview(null);
      return;
    }

    const previewUrl = URL.createObjectURL(profilePhoto);
    setProfilePhotoPreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [profilePhoto]);

  useEffect(() => {
    if (!citizenshipFront) {
      setCitizenshipFrontPreview(null);
      return;
    }

    const previewUrl = URL.createObjectURL(citizenshipFront);
    setCitizenshipFrontPreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [citizenshipFront]);

  useEffect(() => {
    if (!citizenshipBack) {
      setCitizenshipBackPreview(null);
      return;
    }

    const previewUrl = URL.createObjectURL(citizenshipBack);
    setCitizenshipBackPreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [citizenshipBack]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setLocationError('');
    setIsSubmitting(true);

    try {
      let coordinates: Coordinates | undefined;
      try {
        coordinates = await getCurrentCoordinates();
      } catch (locationFailure) {
        setLocationError(
          `${locationFailure instanceof Error ? locationFailure.message : 'Unable to get your location.'} Continuing without location.`
        );
      }

      const apiBaseUrl = (import.meta.env.VITE_API_URL ?? 'http://localhost:5000').replace(/\/$/, '');
      const response = await fetch(`${apiBaseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, ...(coordinates ?? {}) })
      });
      const payload: unknown = await response.json();

      if (!response.ok) {
        const errorMessage =
          typeof payload === 'object' && payload !== null && 'error' in payload
            ? String(payload.error)
            : 'Unable to sign in';
        throw new Error(errorMessage);
      }

      if (!isLoginResponse(payload)) {
        throw new Error('Invalid response from the server');
      }

      localStorage.setItem('gharsewaToken', payload.token);
      window.location.assign(payload.user.role === 'admin' ? '/admin' : '/');
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Unable to sign in');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleRegister(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedRole) {
      setError('Choose an account type to continue');
      return;
    }
    if (selectedRole === 'admin') {
      setError('Admin accounts cannot be registered here.');
      return;
    }
    setError('');
    setLocationError('');
    if (registrationDetailsStep === 1) {
      if (signupPassword !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      setRegistrationDetailsStep(2);
      return;
    }
    if (registrationDetailsStep === 2) {
      setRegistrationDetailsStep(3);
      return;
    }
    if (registrationDetailsStep === 3 && selectedRole === 'provider') {
      setRegistrationDetailsStep(4);
      return;
    }
    if (registrationDetailsStep === 4 && selectedRole === 'provider') {
      setRegistrationDetailsStep(5);
      return;
    }

    setIsSubmitting(true);

    try {
      const payload = await registerAccount({
        email: signupEmail,
        password: signupPassword,
        role: selectedRole,
        ...(selectedRole === 'provider' ? { categoryId: Number(selectedCategoryId) } : {}),
        ...(location.trim() ? { location: location.trim() } : {}),
        ...(coordinates ? { coordinates } : {}),
        ...(profilePhoto ? { profilePhoto } : {}),
        ...(selectedRole === 'provider'
          ? requireProviderCitizenshipFiles(citizenshipFront, citizenshipBack)
          : {})
      });
      setSignupEmail(payload.email);
      setSuccessMessage('A verification code has been sent to your email.');
      setSignupStep('verify');
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Unable to create account');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleVerifyEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setIsSubmitting(true);

    try {
      const apiBaseUrl = (import.meta.env.VITE_API_URL ?? 'http://localhost:5000').replace(/\/$/, '');
      const response = await fetch(`${apiBaseUrl}/api/auth/verify-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: signupEmail, otp })
      });
      const payload: unknown = await response.json();

      if (!response.ok) {
        const errorMessage =
          typeof payload === 'object' && payload !== null && 'error' in payload
            ? String(payload.error)
            : 'Unable to verify email';
        throw new Error(errorMessage);
      }

      if (
        typeof payload !== 'object' ||
        payload === null ||
        !('message' in payload) ||
        typeof payload.message !== 'string' ||
        !('token' in payload) ||
        (typeof payload.token !== 'string' && payload.token !== null)
      ) {
        throw new Error('Invalid response from the server');
      }

      if (payload.token) {
        localStorage.setItem('gharsewaToken', payload.token);
        window.location.assign('/');
        return;
      }

      setSuccessMessage(payload.message);
      setSignupStep('complete');
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Unable to verify email');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f4f8fc] px-4 py-10">
      <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-lg">
        {signupStep === 'role' ? (
          <>
            <h1 className="text-center text-2xl font-bold text-slate-900">Create an account</h1>
            <p className="mt-1 text-center text-sm text-slate-600">Choose how you want to use GharSewa.</p>
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedRole('taker');
                  setRegistrationDetailsStep(1);
                  setSelectedCategoryId('');
                  setSignupStep('details');
                  setError('');
                }}
                aria-pressed={selectedRole === 'taker'}
                className="flex flex-col items-center rounded-xl border border-slate-200 p-5 text-center transition hover:border-[#2148b5] hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2148b5]"
              >
                <House aria-hidden="true" className="mb-3 h-8 w-8 text-[#2148b5]" />
                <span className="font-semibold text-slate-900">Taker</span>
                <span className="mt-1 text-sm text-slate-600">Book services</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedRole('provider');
                  setRegistrationDetailsStep(1);
                  setSignupStep('details');
                  setError('');
                }}
                aria-pressed={selectedRole === 'provider'}
                className="flex flex-col items-center rounded-xl border border-slate-200 p-5 text-center transition hover:border-[#2148b5] hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2148b5]"
              >
                <BriefcaseBusiness aria-hidden="true" className="mb-3 h-8 w-8 text-[#2148b5]" />
                <span className="font-semibold text-slate-900">Provider</span>
                <span className="mt-1 text-sm text-slate-600">Offer your services</span>
              </button>
            </div>
          </>
        ) : signupStep === 'details' && selectedRole ? (
          <>
            <button
              type="button"
              onClick={() => {
                setRegistrationDetailsStep(1);
                setSelectedCategoryId('');
                setProfilePhoto(null);
                setCitizenshipFront(null);
                setCitizenshipBack(null);
                if (profilePhotoInput.current) profilePhotoInput.current.value = '';
                if (citizenshipFrontInput.current) citizenshipFrontInput.current.value = '';
                if (citizenshipBackInput.current) citizenshipBackInput.current.value = '';
                setSignupStep('role');
                setError('');
              }}
              className="mb-4 text-sm font-medium text-[#2148b5] hover:underline"
            >
              Change account type
            </button>
            <h1 className="text-2xl font-bold text-slate-900">
              {selectedRole === 'provider' && registrationDetailsStep === 5
                ? 'Citizenship details'
                : registrationDetailsStep === 2
                  ? 'Your location'
                  : selectedRole === 'provider' && registrationDetailsStep === 3
                    ? 'Service category'
                    : (selectedRole === 'provider' && registrationDetailsStep === 4) ||
                        (selectedRole === 'taker' && registrationDetailsStep === 3)
                    ? 'Profile photo'
                    : `Create ${selectedRole === 'taker' ? 'Taker' : 'Provider'} account`}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {`Step ${registrationDetailsStep} of ${selectedRole === 'provider' ? 5 : 3}: ${
                registrationDetailsStep === 1
                  ? 'Enter your account details.'
                  : registrationDetailsStep === 2
                    ? 'Add your location.'
                    : selectedRole === 'provider' && registrationDetailsStep === 3
                      ? 'Choose the service category you provide.'
                      : (selectedRole === 'provider' && registrationDetailsStep === 4) ||
                          (selectedRole === 'taker' && registrationDetailsStep === 3)
                      ? 'Add a profile photo (optional).'
                      : 'Upload both sides of your citizenship document.'
              }`}
            </p>

            <form onSubmit={handleRegister} className="mt-6">
              {registrationDetailsStep > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    setRegistrationDetailsStep(
                      registrationDetailsStep === 5
                        ? 4
                        : registrationDetailsStep === 4
                          ? 3
                          : registrationDetailsStep === 3
                            ? 2
                            : 1
                    );
                    setError('');
                  }}
                  className="mb-4 text-sm font-medium text-[#2148b5] hover:underline"
                >
                  Back
                </button>
              )}

              {registrationDetailsStep === 1 && (
                <>
                  <label htmlFor="signup-email" className="block text-sm font-medium text-slate-700">
                    Email
                  </label>
                  <input
                    id="signup-email"
                    type="email"
                    autoComplete="email"
                    maxLength={255}
                    required
                    value={signupEmail}
                    onChange={(event) => setSignupEmail(event.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-[#2148b5]"
                  />

                  <label htmlFor="signup-password" className="mt-4 block text-sm font-medium text-slate-700">
                    Password
                  </label>
                  <input
                    id="signup-password"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    maxLength={72}
                    required
                    value={signupPassword}
                    onChange={(event) => setSignupPassword(event.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-[#2148b5]"
                  />
                  <label htmlFor="signup-confirm-password" className="mt-4 block text-sm font-medium text-slate-700">
                    Re-enter your password
                  </label>
                  <input
                    id="signup-confirm-password"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    maxLength={72}
                    required
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-[#2148b5]"
                  />
                </>
              )}

              {registrationDetailsStep === 2 && (
                <>
                  <label htmlFor="signup-location" className="mt-4 block text-sm font-medium text-slate-700">
                    Location <span className="font-normal text-slate-500">(optional)</span>
                  </label>
                  <input
                    id="signup-location"
                    type="text"
                    autoComplete="address-level2"
                    minLength={2}
                    maxLength={255}
                    value={location}
                    onChange={(event) => {
                      locationEdited.current = true;
                      setLocation(event.target.value);
                    }}
                    placeholder="e.g. Itahari-9, Jhumka"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-[#2148b5]"
                  />

                  <button
                    type="button"
                    onClick={() => void detectCurrentLocation()}
                    disabled={isLocating}
                    className="mt-3 inline-flex items-center gap-2 text-sm font-medium text-[#2148b5] hover:underline disabled:opacity-60"
                  >
                    <MapPin aria-hidden="true" size={16} />
                    {isLocating ? 'Detecting location...' : 'Use my current location'}
                  </button>
                  {locationError && <p role="alert" className="mt-2 text-sm text-red-600">{locationError}</p>}
                  <p className="mt-2 text-xs text-slate-500">
                    Location lookup by OpenStreetMap contributors.
                  </p>
                </>
              )}

              {selectedRole === 'provider' && registrationDetailsStep === 3 && (
                <section className="mt-5 space-y-3">
                  <label htmlFor="signup-category" className="block text-sm font-medium text-slate-700">
                    Service category
                  </label>
                  <select
                    id="signup-category"
                    required
                    value={selectedCategoryId}
                    disabled={isLoadingCategories || providerCategories.length === 0}
                    onChange={(event) => {
                      setSelectedCategoryId(event.target.value);
                      setError('');
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 outline-none focus:border-[#2148b5] disabled:bg-slate-100"
                  >
                    <option value="">
                      {isLoadingCategories ? 'Loading categories...' : 'Select a service category'}
                    </option>
                    {providerCategories.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                      </option>
                    ))}
                  </select>
                  {categoryLoadError && (
                    <div role="alert" className="text-sm text-red-600">
                      <p>{categoryLoadError}</p>
                      <button
                        type="button"
                        onClick={() => setCategoryLoadAttempt((attempt) => attempt + 1)}
                        className="mt-1 font-medium text-[#2148b5] hover:underline"
                      >
                        Try again
                      </button>
                    </div>
                  )}
                  {!isLoadingCategories && !categoryLoadError && providerCategories.length === 0 && (
                    <p role="status" className="text-sm text-slate-600">
                      No service categories are available yet.
                    </p>
                  )}
                </section>
              )}

              {((selectedRole === 'provider' && registrationDetailsStep === 4) ||
                (selectedRole === 'taker' && registrationDetailsStep === 3)) && (
                <section className="mt-5 space-y-4 rounded-xl border border-blue-100 bg-slate-50 p-4">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">Profile photo</h2>
                    <p className="mt-1 text-xs leading-5 text-slate-500">
                      Choose an image up to 5 MB. You can skip this step.
                    </p>
                  </div>
                  <div>
                    <label htmlFor="signup-profile-photo" className="block text-sm font-medium text-slate-700">
                      Profile Photo
                    </label>
                    <input
                      ref={profilePhotoInput}
                      id="signup-profile-photo"
                      type="file"
                      accept="image/*"
                      onChange={(event: ChangeEvent<HTMLInputElement>) => {
                        const file = event.target.files?.[0] ?? null;
                        if (file && (!file.type.startsWith('image/') || file.size > 5 * 1024 * 1024)) {
                          setError('Choose an image file no larger than 5 MB.');
                          event.target.value = '';
                          return;
                        }
                        setError('');
                        setProfilePhoto(file);
                      }}
                      className="mt-1 block w-full cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-600 file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-blue-50 file:px-3 file:py-1.5 file:font-semibold file:text-[#2148b5] hover:file:bg-blue-100 focus:border-[#2148b5] focus:outline-none focus:ring-2 focus:ring-blue-100"
                    />
                    {profilePhotoPreview && (
                      <div className="mt-3 flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-2.5">
                        <img
                          src={profilePhotoPreview}
                          alt="Profile photo preview"
                          className="h-20 w-20 rounded-full object-cover"
                        />
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => {
                            setProfilePhoto(null);
                            if (profilePhotoInput.current) profilePhotoInput.current.value = '';
                          }}
                          className="text-sm font-medium text-red-600 hover:underline disabled:opacity-60"
                        >
                          Remove photo
                        </button>
                      </div>
                    )}
                  </div>
                </section>
              )}

              {selectedRole === 'provider' && registrationDetailsStep === 5 && (
                <section
                  className="mt-5 space-y-4 rounded-xl border border-blue-100 bg-slate-50 p-4"
                >
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">Citizenship photos</h2>
                    <p className="mt-1 text-xs leading-5 text-slate-500">
                      Add clear images of both sides. Image files only, up to 5 MB each.
                    </p>
                  </div>

                  <div>
                    <label htmlFor="signup-citizenship-front" className="block text-sm font-medium text-slate-700">
                      Citizenship Front Photo
                    </label>
                    <input
                      ref={citizenshipFrontInput}
                      id="signup-citizenship-front"
                      type="file"
                      accept="image/*"
                      required
                      onChange={(event: ChangeEvent<HTMLInputElement>) => {
                        const file = event.target.files?.[0] ?? null;
                        if (file && (!file.type.startsWith('image/') || file.size > 5 * 1024 * 1024)) {
                          setError('Choose an image file no larger than 5 MB.');
                          event.target.value = '';
                          return;
                        }
                        setError('');
                        setCitizenshipFront(file);
                      }}
                      className="mt-1 block w-full cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-600 file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-blue-50 file:px-3 file:py-1.5 file:font-semibold file:text-[#2148b5] hover:file:bg-blue-100 focus:border-[#2148b5] focus:outline-none focus:ring-2 focus:ring-blue-100"
                    />
                    {citizenshipFrontPreview && (
                      <div className="mt-3 flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-2.5">
                        <img
                          src={citizenshipFrontPreview}
                          alt="Citizenship front photo preview"
                          className="h-20 w-28 rounded-md object-cover"
                        />
                        <div>
                          <p className="text-sm font-medium text-slate-700">Front photo selected</p>
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => {
                              setCitizenshipFront(null);
                              if (citizenshipFrontInput.current) citizenshipFrontInput.current.value = '';
                            }}
                            className="mt-1 text-sm font-medium text-red-600 hover:underline disabled:opacity-60"
                          >
                            Remove photo
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div>
                    <label htmlFor="signup-citizenship-back" className="block text-sm font-medium text-slate-700">
                      Citizenship Back Photo
                    </label>
                    <input
                      ref={citizenshipBackInput}
                      id="signup-citizenship-back"
                      type="file"
                      accept="image/*"
                      required
                      onChange={(event: ChangeEvent<HTMLInputElement>) => {
                        const file = event.target.files?.[0] ?? null;
                        if (file && (!file.type.startsWith('image/') || file.size > 5 * 1024 * 1024)) {
                          setError('Choose an image file no larger than 5 MB.');
                          event.target.value = '';
                          return;
                        }
                        setError('');
                        setCitizenshipBack(file);
                      }}
                      className="mt-1 block w-full cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-600 file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-blue-50 file:px-3 file:py-1.5 file:font-semibold file:text-[#2148b5] hover:file:bg-blue-100 focus:border-[#2148b5] focus:outline-none focus:ring-2 focus:ring-blue-100"
                    />
                    {citizenshipBackPreview && (
                      <div className="mt-3 flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-2.5">
                        <img
                          src={citizenshipBackPreview}
                          alt="Citizenship back photo preview"
                          className="h-20 w-28 rounded-md object-cover"
                        />
                        <div>
                          <p className="text-sm font-medium text-slate-700">Back photo selected</p>
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => {
                              setCitizenshipBack(null);
                              if (citizenshipBackInput.current) citizenshipBackInput.current.value = '';
                            }}
                            className="mt-1 text-sm font-medium text-red-600 hover:underline disabled:opacity-60"
                          >
                            Remove photo
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </section>
              )}

              {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
              {locationError && <p role="status" className="mt-3 text-sm text-amber-700">{locationError}</p>}

              <button
                type="submit"
                disabled={
                  isSubmitting ||
                  isLocating ||
                  (selectedRole === 'provider' && registrationDetailsStep === 3 &&
                    (isLoadingCategories || providerCategories.length === 0))
                }
                className="mt-5 w-full rounded-lg bg-[#2148b5] px-4 py-2.5 font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
              >
                {isSubmitting
                  ? 'Creating account...'
                  : registrationDetailsStep < (selectedRole === 'provider' ? 5 : 3)
                    ? 'Next'
                    : 'Create account'}
              </button>
            </form>
          </>
        ) : signupStep === 'verify' ? (
          <>
            <h1 className="text-2xl font-bold text-slate-900">Verify your email</h1>
            <p className="mt-1 text-sm text-slate-600">{successMessage} Enter the 6-digit code sent to {signupEmail}.</p>
            <form onSubmit={handleVerifyEmail} className="mt-6">
              <label htmlFor="signup-otp" className="block text-sm font-medium text-slate-700">
                Verification code
              </label>
              <input
                id="signup-otp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                value={otp}
                onChange={(event) => setOtp(event.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-[#2148b5]"
              />
              {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
              <button
                type="submit"
                disabled={isSubmitting}
                className="mt-5 w-full rounded-lg bg-[#2148b5] px-4 py-2.5 font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
              >
                {isSubmitting ? 'Verifying...' : 'Verify email'}
              </button>
            </form>
          </>
        ) : signupStep === 'complete' ? (
          <>
            <h1 className="text-2xl font-bold text-slate-900">Email verified</h1>
            <p className="mt-2 text-sm text-slate-600">{successMessage}</p>
            <a href="/signin" className="mt-5 block text-center text-sm font-medium text-[#2148b5] hover:underline">
              Back to sign in
            </a>
          </>
        ) : (
          <>
            <h1 className="text-2xl font-bold text-slate-900">Sign in</h1>
            <p className="mt-1 text-sm text-slate-600">Sign in to your GharSewa account.</p>

            <form onSubmit={handleSubmit} className="mt-6">
              <label htmlFor="sign-in-email" className="block text-sm font-medium text-slate-700">
                Email
              </label>
              <input
                id="sign-in-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-[#2148b5]"
              />

              <label htmlFor="sign-in-password" className="mt-4 block text-sm font-medium text-slate-700">
                Password
              </label>
              <input
                id="sign-in-password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-[#2148b5]"
              />

              {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
              {locationError && <p role="status" className="mt-3 text-sm text-amber-700">{locationError}</p>}

              <button
                type="submit"
                disabled={isSubmitting}
                className="mt-5 w-full rounded-lg bg-[#2148b5] px-4 py-2.5 font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
              >
                {isSubmitting ? 'Signing in...' : 'Sign in'}
              </button>
            </form>
            <p className="mt-5 text-center text-sm text-slate-600">
              Don&apos;t have an account?{' '}
              <button
                type="button"
                onClick={() => {
                  setSelectedRole(null);
                  setRegistrationDetailsStep(1);
                  setSignupStep('role');
                  setError('');
                  setSuccessMessage('');
                  setSignupEmail('');
                  setSignupPassword('');
                  setConfirmPassword('');
                  setSelectedCategoryId('');
                  setLocation('');
                  locationEdited.current = false;
                  setCoordinates(null);
                  setLocationError('');
                  setProfilePhoto(null);
                  setCitizenshipFront(null);
                  setCitizenshipBack(null);
                  if (profilePhotoInput.current) profilePhotoInput.current.value = '';
                  if (citizenshipFrontInput.current) citizenshipFrontInput.current.value = '';
                  if (citizenshipBackInput.current) citizenshipBackInput.current.value = '';
                  setOtp('');
                }}
                className="font-medium text-[#2148b5] hover:underline"
              >
                Sign up
              </button>
            </p>
          </>
        )}

        {signupStep === null && (
          <a href="/" className="mt-5 block text-center text-sm font-medium text-[#2148b5] hover:underline">
            Back to home
          </a>
        )}
      </section>
    </main>
  );
}
