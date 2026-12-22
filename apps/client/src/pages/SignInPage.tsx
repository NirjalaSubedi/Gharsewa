import { ArrowLeft, BriefcaseBusiness, House, MapPin, Upload } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import {
  getRegistrationCategories,
  registerAccount,
  requestPasswordReset,
  resetPassword,
  type ProviderCategory
} from '../services/authService.js';
import { useCurrentLocation, type Coordinates } from '../hooks/useCurrentLocation.js';
import { toast, ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';

type UserRole = 'taker' | 'provider' | 'admin';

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

function extractRetrySeconds(message: string): number | null {
  const seconds = message.match(/try again in (\d+) seconds?/i);
  if (seconds) return Number(seconds[1]);
  const minutes = message.match(/try again in (\d+) minutes?/i);
  return minutes ? Number(minutes[1]) * 60 : null;
}

function formatCooldown(totalSeconds: number): string {
  const seconds = totalSeconds % 60;
  if (totalSeconds >= 60) {
    return `${Math.floor(totalSeconds / 60)} min ${String(seconds).padStart(2, '0')} sec`;
  }
  return `${totalSeconds} sec`;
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

function getTakerReturnPath(): string {
  const requestedPath = new URLSearchParams(window.location.search).get('next');
  if (!requestedPath || !requestedPath.startsWith('/providers/')) return '/';
  const destination = new URL(requestedPath, window.location.origin);
  return destination.origin === window.location.origin &&
    /^\/providers\/[1-9]\d*(?:\/book)?$/.test(destination.pathname)
    ? `${destination.pathname}${destination.search}`
    : '/';
}

function RegistrationShell({
  step,
  total,
  title,
  subtitle,
  progress,
  showBack,
  onBack,
  children
}: {
  step: number | null;
  total: number;
  title: string;
  subtitle: string;
  progress: number;
  showBack: boolean;
  onBack: () => void;
  children: ReactNode;
}) {
  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-slate-500">
          Account Registration
        </p>
        <span className="rounded-full border border-orange-200 bg-orange-50 px-3 py-0.5 text-[11px] font-bold text-orange-700">
          {step === null ? 'Choose role' : `Step ${step} of ${total}`}
        </span>
      </div>
      <div className="mt-3 h-1.5 w-full rounded-full bg-slate-100" aria-hidden="true">
        <div
          className="h-full rounded-full bg-orange-500 transition-all duration-300"
          style={{ width: `${Math.max(5, Math.min(100, progress))}%` }}
        />
      </div>
      <h1 className="mt-6 text-xl font-extrabold tracking-tight text-slate-900">{title}</h1>
      <p className="mt-2 text-sm text-slate-600">{subtitle}</p>
      {showBack && (
        <button
          type="button"
          onClick={onBack}
          className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-orange-600 hover:text-orange-700"
        >
          <ArrowLeft aria-hidden="true" size={16} />
          Back to previous step
        </button>
      )}
      <div className="mt-6">{children}</div>
    </>
  );
}

export default function SignInPage() {
  const [selectedRole, setSelectedRole] = useState<UserRole | null>(null);
  const [signupStep, setSignupStep] = useState<'role' | 'details' | 'verify' | 'complete' | null>(null);
  const [registrationDetailsStep, setRegistrationDetailsStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupName, setSignupName] = useState('');
  const [servicePriceNpr, setServicePriceNpr] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [location, setLocation] = useState('');
  const locationEdited = useRef(false);
  const {
    city: detectedCity,
    coordinates: detectedCoordinates,
    loading: isLocating,
    error: detectedLocationError,
    refresh: refreshLocation
  } = useCurrentLocation();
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
  const [cooldownUntil, setCooldownUntil] = useState<number | null>(null);
  const [, setCooldownTick] = useState(0);
  const [otpTimerUntil, setOtpTimerUntil] = useState<number | null>(null);
  const [, setOtpTimerTick] = useState(0);
  const [forgotStep, setForgotStep] = useState<'email' | 'verify' | null>(null);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotOtp, setForgotOtp] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState('');
  const [isResending, setIsResending] = useState(false);

  useEffect(() => {
    if (detectedCity && !locationEdited.current) setLocation(detectedCity);
  }, [detectedCity]);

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

  useEffect(() => {
    if (cooldownUntil === null) return;
    const timer = setInterval(() => {
      setCooldownTick((current) => current + 1);
      if (Date.now() >= cooldownUntil) {
        setCooldownUntil(null);
        setError('');
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownUntil]);

  // 1-minute OTP countdown timer – starts when user lands on the verify screen
  useEffect(() => {
    if (signupStep === 'verify') {
      setOtpTimerUntil(Date.now() + 60_000);
      return;
    }
    if (forgotStep === 'verify') {
      setOtpTimerUntil(Date.now() + 60_000);
      return;
    }
    setOtpTimerUntil(null);
  }, [signupStep, forgotStep]);

  useEffect(() => {
    if (otpTimerUntil === null) return;
    const timer = setInterval(() => {
      setOtpTimerTick((c) => c + 1);
      if (Date.now() >= otpTimerUntil) {
        setOtpTimerUntil(null);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [otpTimerUntil]);

  const otpRemainingSeconds =
    otpTimerUntil === null ? 0 : Math.max(0, Math.ceil((otpTimerUntil - Date.now()) / 1000));
  const cooldownRemaining =
    cooldownUntil === null
      ? 0
      : Math.max(1, Math.ceil((cooldownUntil - Date.now()) / 1000));

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setLocationError('');
    setIsSubmitting(true);
    try {
      let coordinates: Coordinates | undefined;
      try {
        coordinates = (await refreshLocation()).coordinates;
      } catch (locationFailure) {
        coordinates = detectedCoordinates ?? undefined;
        if (!coordinates) {
          setLocationError(
            `${locationFailure instanceof Error ? locationFailure.message : 'Unable to get your location.'} Continuing without location.`
          );
        }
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
      window.location.assign(
        payload.user.role === 'admin'
          ? '/admin'
          : payload.user.role === 'provider'
            ? '/provider/dashboard'
            : getTakerReturnPath()
      );
    } catch (submitError) {
      const message = submitError instanceof Error ? submitError.message : 'Unable to sign in';
      setError(message);
      const retrySeconds = extractRetrySeconds(message);
      if (retrySeconds !== null && retrySeconds > 0) {
        setCooldownUntil(Date.now() + retrySeconds * 1000);
      }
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
      if (!profilePhoto) {
        setError('Profile photo is compulsory.');
        return;
      }
      setRegistrationDetailsStep(5);
      return;
    }
    if (registrationDetailsStep === 3 && selectedRole === 'taker') {
      if (!profilePhoto) {
        setError('Profile photo is compulsory.');
        return;
      }
    }
    setIsSubmitting(true);
    try {
      const payload = await registerAccount({
        email: signupEmail,
        password: signupPassword,
        role: selectedRole,
        ...(selectedRole === 'provider' ? { name: signupName.trim() } : {}),
        ...(selectedRole === 'provider' ? { categoryId: Number(selectedCategoryId) } : {}),
        ...(selectedRole === 'provider' ? { servicePriceNpr: Number(servicePriceNpr) } : {}),
        ...(location.trim() ? { location: location.trim() } : {}),
        ...(detectedCoordinates ? { coordinates: detectedCoordinates } : {}),
        ...(profilePhoto ? { profilePhoto } : {}),
        ...(selectedRole === 'provider'
          ? requireProviderCitizenshipFiles(citizenshipFront, citizenshipBack)
          : {})
      });
      setSignupEmail(payload.email);
      setSuccessMessage('A verification code has been sent to your email.');
      setSignupStep('verify');
    } catch (submitError) {
      const message = submitError instanceof Error ? submitError.message : 'Unable to create account';
      setError(message);
      const retrySeconds = extractRetrySeconds(message);
      if (retrySeconds !== null && retrySeconds > 0) {
        setCooldownUntil(Date.now() + retrySeconds * 1000);
      }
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
        window.location.assign(selectedRole === 'taker' ? getTakerReturnPath() : '/');
        return;
      }
      setSuccessMessage(payload.message);
      setSignupStep('complete');
    } catch (submitError) {
      const message = submitError instanceof Error ? submitError.message : 'Unable to verify email';
      setError(message);
      const retrySeconds = extractRetrySeconds(message);
      if (retrySeconds !== null && retrySeconds > 0) {
        setCooldownUntil(Date.now() + retrySeconds * 1000);
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleForgotPasswordRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setIsSubmitting(true);
    try {
      const { message } = await requestPasswordReset(forgotEmail);
      setSuccessMessage(message);
      setForgotStep('verify');
    } catch (submitError) {
      const message = submitError instanceof Error ? submitError.message : 'Unable to send reset code';
      setError(message);
      const retrySeconds = extractRetrySeconds(message);
      if (retrySeconds !== null && retrySeconds > 0) {
        setCooldownUntil(Date.now() + retrySeconds * 1000);
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleForgotPasswordReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (forgotNewPassword !== forgotConfirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setIsSubmitting(true);
    try {
      await resetPassword({
        email: forgotEmail,
        otp: forgotOtp,
        newPassword: forgotNewPassword
      });
      backToSignIn();
      toast.success('Password updated successfully.');
    } catch (submitError) {
      const message = submitError instanceof Error ? submitError.message : 'Unable to reset password';
      setError(message);
      const retrySeconds = extractRetrySeconds(message);
      if (retrySeconds !== null && retrySeconds > 0) {
        setCooldownUntil(Date.now() + retrySeconds * 1000);
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleResendOtp() {
    setIsResending(true);
    setError('');
    setSuccessMessage('');
    try {
      const apiBaseUrl = (import.meta.env.VITE_API_URL ?? 'http://localhost:5000').replace(/\/$/, '');
      const response = await fetch(`${apiBaseUrl}/api/auth/resend-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: signupEmail })
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        const errorMessage =
          typeof payload === 'object' && payload !== null && 'error' in payload
            ? String(payload.error)
            : 'Unable to resend code';
        throw new Error(errorMessage);
      }
      setSuccessMessage('A new verification code has been sent to your email.');
      setOtp('');
      setOtpTimerUntil(Date.now() + 60_000);
    } catch (resendError) {
      setError(resendError instanceof Error ? resendError.message : 'Unable to resend code');
    } finally {
      setIsResending(false);
    }
  }

  async function handleResendForgotOtp() {
    setIsResending(true);
    setError('');
    try {
      await requestPasswordReset(forgotEmail);
      setSuccessMessage('A new reset code has been sent to your email.');
      setForgotOtp('');
      setOtpTimerUntil(Date.now() + 60_000);
    } catch (resendError) {
      setError(resendError instanceof Error ? resendError.message : 'Unable to resend code');
    } finally {
      setIsResending(false);
    }
  }

  function backToSignIn() {
    setSignupStep(null);
    setForgotStep(null);
    setForgotEmail('');
    setForgotOtp('');
    setForgotNewPassword('');
    setForgotConfirmPassword('');
    setOtp('');
    setError('');
    setSuccessMessage('');
    setCooldownUntil(null);
    setOtpTimerUntil(null);
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-white px-4 py-10">
      <ToastContainer position="top-right" autoClose={3000} />
      <section className="w-full max-w-md rounded-3xl border border-slate-100 bg-white p-8 shadow-xl shadow-slate-200/50">
        {signupStep === 'role' ? (
          <RegistrationShell
            step={null}
            total={selectedRole === 'provider' ? 5 : 3}
            title="Create an account"
            subtitle="Choose how you want to use GharSewa."
            progress={5}
            showBack={false}
            onBack={() => undefined}
          >
            <div className="grid gap-4 sm:grid-cols-2">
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
                className="flex flex-col items-center rounded-2xl border border-slate-200 p-6 text-center transition-all duration-200 hover:border-orange-500 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500"
              >
                <House aria-hidden="true" className="mb-4 h-10 w-10 text-orange-600" />
                <span className="font-bold text-slate-900">Taker</span>
                <span className="mt-1 text-sm text-slate-500">Book services</span>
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
                className="flex flex-col items-center rounded-2xl border border-slate-200 p-6 text-center transition-all duration-200 hover:border-orange-500 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500"
              >
                <BriefcaseBusiness aria-hidden="true" className="mb-4 h-10 w-10 text-orange-600" />
                <span className="font-bold text-slate-900">Provider</span>
                <span className="mt-1 text-sm text-slate-500">Offer your services</span>
              </button>
            </div>
          </RegistrationShell>
        ) : signupStep === 'details' && selectedRole ? (
          <RegistrationShell
            step={registrationDetailsStep}
            total={selectedRole === 'provider' ? 5 : 3}
            title={
              selectedRole === 'provider' && registrationDetailsStep === 5
                ? 'Citizenship details'
                : registrationDetailsStep === 2
                  ? 'Your location'
                  : selectedRole === 'provider' && registrationDetailsStep === 3
                    ? 'Service category'
                    : (selectedRole === 'provider' && registrationDetailsStep === 4) ||
                      (selectedRole === 'taker' && registrationDetailsStep === 3)
                      ? 'Profile photo'
                      : `Create ${selectedRole === 'taker' ? 'Taker' : 'Provider'} account`
            }
            subtitle={
              registrationDetailsStep === 1
                ? 'Enter your account details.'
                : registrationDetailsStep === 2
                  ? 'Add your location.'
                  : selectedRole === 'provider' && registrationDetailsStep === 3
                    ? 'Choose the service category you provide.'
                    : (selectedRole === 'provider' && registrationDetailsStep === 4) ||
                      (selectedRole === 'taker' && registrationDetailsStep === 3)
                      ? 'Add a profile photo (compulsory).'
                      : 'Upload both sides of your citizenship document.'
            }
            progress={Math.round((registrationDetailsStep / (selectedRole === 'provider' ? 5 : 3)) * 100)}
            showBack={registrationDetailsStep > 1}
            onBack={() => {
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
          >
            <form onSubmit={handleRegister}>
              {registrationDetailsStep === 1 && (
                <>
                  {selectedRole === 'provider' && (
                    <>
                      <label htmlFor="signup-name" className="block text-sm font-medium text-slate-700">
                        Full name
                      </label>
                      <input
                        id="signup-name"
                        type="text"
                        autoComplete="name"
                        minLength={2}
                        maxLength={100}
                        required
                        value={signupName}
                        onChange={(event) => setSignupName(event.target.value)}
                        className="mt-1.5 w-full rounded-xl border border-slate-300 px-4 py-2.5 outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
                      />
                    </>
                  )}
                  <label htmlFor="signup-email" className="mt-4 block text-sm font-medium text-slate-700">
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
                    className="mt-1.5 w-full rounded-xl border border-slate-300 px-4 py-2.5 outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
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
                    className="mt-1.5 w-full rounded-xl border border-slate-300 px-4 py-2.5 outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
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
                    className="mt-1.5 w-full rounded-xl border border-slate-300 px-4 py-2.5 outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
                  />
                </>
              )}
              {registrationDetailsStep === 2 && (
                <>
                  <label htmlFor="signup-location" className="block text-sm font-medium text-slate-700">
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
                    className="mt-1.5 w-full rounded-xl border border-slate-300 px-4 py-2.5 outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      locationEdited.current = false;
                      void refreshLocation()
                        .then(({ city }) => {
                          if (city) setLocation(city);
                        })
                        .catch(() => undefined);
                    }}
                    disabled={isLocating}
                    className="mt-3 inline-flex items-center gap-2 text-sm font-medium text-orange-600 hover:underline disabled:opacity-60"
                  >
                    <MapPin aria-hidden="true" size={16} />
                    {isLocating ? 'Detecting location...' : 'Use my current location'}
                  </button>
                  {(locationError || detectedLocationError) && (
                    <p role="alert" className="mt-2 text-sm text-red-600">
                      {locationError || detectedLocationError}
                    </p>
                  )}
                  <p className="mt-2 text-xs text-slate-500">
                    Location lookup by OpenStreetMap contributors.
                  </p>
                </>
              )}
              {selectedRole === 'provider' && registrationDetailsStep === 3 && (
                <section className="space-y-3">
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
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100 disabled:bg-slate-100"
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
                  <label htmlFor="signup-service-price" className="mt-4 block text-sm font-medium text-slate-700">
                    Your fixed price per job (Rs)
                  </label>
                  <input
                    id="signup-service-price"
                    type="number"
                    required
                    min="1"
                    max="10000000"
                    step="1"
                    value={servicePriceNpr}
                    onChange={(event) => {
                      setServicePriceNpr(event.target.value);
                      setError('');
                    }}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 px-4 py-2.5 outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
                  />
                  <p className="text-xs text-slate-500">
                    Customers will see this price and can adjust their booking offer.
                  </p>
                  {categoryLoadError && (
                    <div role="alert" className="text-sm text-red-600">
                      <p>{categoryLoadError}</p>
                      <button
                        type="button"
                        onClick={() => setCategoryLoadAttempt((attempt) => attempt + 1)}
                        className="mt-1 font-medium text-orange-600 hover:underline"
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
                  <section className="space-y-4 rounded-xl border border-dashed border-slate-300 p-4">
                    <div className="flex items-center gap-3">
                      <div className="rounded-lg bg-orange-50 p-2 text-orange-600">
                        <Upload size={20} />
                      </div>
                      <div>
                        <h2 className="text-sm font-semibold text-slate-900">Profile photo</h2>
                        <p className="text-xs text-slate-500">Up to 5 MB. Compulsory.</p>
                      </div>
                    </div>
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
                      className="block w-full cursor-pointer rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-600 file:mr-4 file:cursor-pointer file:rounded-lg file:border-0 file:bg-orange-50 file:px-4 file:py-2 file:font-semibold file:text-orange-600 hover:file:bg-orange-100 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-100"
                    />
                    {profilePhotoPreview && (
                      <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-2.5">
                        <img
                          src={profilePhotoPreview}
                          alt="Profile photo preview"
                          className="h-16 w-16 rounded-full object-cover"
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
                          Remove
                        </button>
                      </div>
                    )}
                  </section>
                )}
              {selectedRole === 'provider' && registrationDetailsStep === 5 && (
                <section className="space-y-4">
                  <section className="rounded-xl border border-dashed border-slate-300 p-4">
                    <label htmlFor="signup-citizenship-front" className="mb-2 block text-sm font-medium text-slate-700">
                      Front side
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
                      className="block w-full cursor-pointer rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-600 file:mr-4 file:cursor-pointer file:rounded-lg file:border-0 file:bg-orange-50 file:px-4 file:py-2 file:font-semibold file:text-orange-600 hover:file:bg-orange-100 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-100"
                    />
                    {citizenshipFrontPreview && (
                      <img src={citizenshipFrontPreview} alt="Front" className="mt-3 h-20 w-full rounded-lg object-cover" />
                    )}
                  </section>
                  <section className="rounded-xl border border-dashed border-slate-300 p-4">
                    <label htmlFor="signup-citizenship-back" className="mb-2 block text-sm font-medium text-slate-700">
                      Back side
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
                      className="block w-full cursor-pointer rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-600 file:mr-4 file:cursor-pointer file:rounded-lg file:border-0 file:bg-orange-50 file:px-4 file:py-2 file:font-semibold file:text-orange-600 hover:file:bg-orange-100 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-100"
                    />
                    {citizenshipBackPreview && (
                      <img src={citizenshipBackPreview} alt="Back" className="mt-3 h-20 w-full rounded-lg object-cover" />
                    )}
                  </section>
                </section>
              )}
              {cooldownUntil !== null ? (
                <p role="status" className="mt-4 text-sm text-red-600">
                  Too many registration attempts. Try again in {formatCooldown(cooldownRemaining)}.
                </p>
              ) : error ? (
                <p role="alert" className="mt-4 text-sm text-red-600">{error}</p>
              ) : null}
              {locationError && <p role="status" className="mt-4 text-sm text-amber-700">{locationError}</p>}

              <button
                type="submit"
                disabled={
                  isSubmitting ||
                  isLocating ||
                  cooldownUntil !== null ||
                  (selectedRole === 'provider' && registrationDetailsStep === 3 &&
                    (isLoadingCategories || providerCategories.length === 0))
                }
                className="mt-8 w-full rounded-xl bg-orange-600 px-4 py-3 font-semibold text-white transition hover:bg-orange-700 disabled:opacity-60"
              >
                {isSubmitting
                  ? 'Creating account...'
                  : cooldownUntil !== null
                    ? `Wait ${formatCooldown(cooldownRemaining)}`
                    : registrationDetailsStep < (selectedRole === 'provider' ? 5 : 3)
                      ? 'Next'
                      : 'Create account'}
              </button>
            </form>
          </RegistrationShell>
        ) : signupStep === 'verify' ? (
          <RegistrationShell
            step={null}
            total={3}
            title="Verify your email"
            subtitle={`Enter the 6-digit code sent to ${signupEmail}.`}
            progress={100}
            showBack={false}
            onBack={() => undefined}
          >
            <form onSubmit={handleVerifyEmail}>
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
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-4 py-2.5 outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
              />
              {otpTimerUntil !== null ? (
                <p className="mt-3 text-sm text-slate-500">
                  Expires in {otpRemainingSeconds}s
                </p>
              ) : (
                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={isResending}
                  className="mt-3 text-sm font-medium text-orange-600 hover:underline disabled:opacity-60"
                >
                  {isResending ? 'Resending…' : 'Resend code'}
                </button>
              )}
              {cooldownUntil !== null ? (
                <p role="status" className="mt-3 text-sm text-red-600">
                  Too many verification attempts. Try again in {formatCooldown(cooldownRemaining)}.
                </p>
              ) : error ? (
                <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>
              ) : successMessage ? (
                <p role="status" className="mt-3 text-sm text-green-600">{successMessage}</p>
              ) : null}
              <button
                type="submit"
                disabled={isSubmitting || cooldownUntil !== null || otpTimerUntil === null}
                className="mt-6 w-full rounded-xl bg-orange-600 px-4 py-3 font-semibold text-white transition hover:bg-orange-700 disabled:opacity-60"
              >
                {isSubmitting
                  ? 'Verifying...'
                  : cooldownUntil !== null
                    ? `Wait ${formatCooldown(cooldownRemaining)}`
                    : otpTimerUntil === null
                      ? 'Code expired'
                      : 'Verify email'}
              </button>
            </form>
          </RegistrationShell>
        ) : signupStep === 'complete' ? (
          <RegistrationShell
            step={null}
            total={3}
            title="Email verified"
            subtitle={successMessage}
            progress={100}
            showBack={false}
            onBack={() => undefined}
          >
            <a href="/signin" className="block w-full rounded-xl bg-orange-600 px-4 py-3 text-center font-semibold text-white transition hover:bg-orange-700">
              Back to sign in
            </a>
          </RegistrationShell>
        ) : forgotStep === 'email' ? (
          <RegistrationShell
            step={null}
            total={3}
            title="Reset password"
            subtitle="Enter your email address and we will send you a reset code."
            progress={50}
            showBack={true}
            onBack={backToSignIn}
          >
            <form onSubmit={handleForgotPasswordRequest}>
              <label htmlFor="forgot-email" className="block text-sm font-medium text-slate-700">
                Email
              </label>
              <input
                id="forgot-email"
                type="email"
                autoComplete="email"
                required
                value={forgotEmail}
                onChange={(event) => {
                  setForgotEmail(event.target.value);
                  setError('');
                  setCooldownUntil(null);
                }}
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-4 py-2.5 outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
              />
              {cooldownUntil !== null ? (
                <p role="status" className="mt-3 text-sm text-red-600">
                  Too many requests. Try again in {formatCooldown(cooldownRemaining)}.
                </p>
              ) : error ? (
                <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>
              ) : null}
              {successMessage && <p className="mt-3 text-sm text-green-600">{successMessage}</p>}
              <button
                type="submit"
                disabled={isSubmitting || cooldownUntil !== null}
                className="mt-6 w-full rounded-xl bg-orange-600 px-4 py-3 font-semibold text-white transition hover:bg-orange-700 disabled:opacity-60"
              >
                {isSubmitting ? 'Sending...' : 'Send reset code'}
              </button>
            </form>
          </RegistrationShell>
        ) : forgotStep === 'verify' ? (
          <RegistrationShell
            step={null}
            total={3}
            title="Verify & reset password"
            subtitle={`Enter the 6-digit code sent to ${forgotEmail} and your new password.`}
            progress={100}
            showBack={true}
            onBack={backToSignIn}
          >
            <form onSubmit={handleForgotPasswordReset}>
              <label htmlFor="forgot-otp" className="block text-sm font-medium text-slate-700">
                Reset code
              </label>
              <input
                id="forgot-otp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                value={forgotOtp}
                onChange={(event) => setForgotOtp(event.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-4 py-2.5 outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
              />
              {otpTimerUntil !== null ? (
                <p className="mt-3 text-sm text-slate-500">
                  Expires in {otpRemainingSeconds}s
                </p>
              ) : (
                <button
                  type="button"
                  onClick={handleResendForgotOtp}
                  disabled={isResending}
                  className="mt-3 text-sm font-medium text-orange-600 hover:underline disabled:opacity-60"
                >
                  {isResending ? 'Resending…' : 'Resend code'}
                </button>
              )}
              <label htmlFor="forgot-new-password" className="mt-4 block text-sm font-medium text-slate-700">
                New password
              </label>
              <input
                id="forgot-new-password"
                type="password"
                autoComplete="new-password"
                minLength={8}
                maxLength={72}
                required
                value={forgotNewPassword}
                onChange={(event) => setForgotNewPassword(event.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-4 py-2.5 outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
              />
              <label htmlFor="forgot-confirm-password" className="mt-4 block text-sm font-medium text-slate-700">
                Re-enter new password
              </label>
              <input
                id="forgot-confirm-password"
                type="password"
                autoComplete="new-password"
                minLength={8}
                maxLength={72}
                required
                value={forgotConfirmPassword}
                onChange={(event) => setForgotConfirmPassword(event.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-4 py-2.5 outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
              />
              {cooldownUntil !== null ? (
                <p role="status" className="mt-3 text-sm text-red-600">
                  Too many attempts. Try again in {formatCooldown(cooldownRemaining)}.
                </p>
              ) : error ? (
                <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>
              ) : null}
              <button
                type="submit"
                disabled={isSubmitting || cooldownUntil !== null || otpTimerUntil === null}
                className="mt-6 w-full rounded-xl bg-orange-600 px-4 py-3 font-semibold text-white transition hover:bg-orange-700 disabled:opacity-60"
              >
                {isSubmitting
                  ? 'Resetting...'
                  : otpTimerUntil === null
                    ? 'Code expired'
                    : 'Reset password'}
              </button>
            </form>
          </RegistrationShell>
        ) : (
          <>
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">Sign in</h1>
            <p className="mt-2 text-sm text-slate-600">Sign in to your GharSewa account.</p>
            <form onSubmit={handleSubmit} className="mt-8">
              <label htmlFor="sign-in-email" className="block text-sm font-medium text-slate-700">
                Email
              </label>
              <input
                id="sign-in-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  setCooldownUntil(null);
                }}
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-4 py-2.5 outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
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
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-4 py-2.5 outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
              />
              <button
                type="button"
                onClick={() => {
                  setForgotStep('email');
                  setForgotEmail(email);
                  setError('');
                  setSuccessMessage('');
                }}
                className="mt-2 text-sm font-medium text-orange-600 hover:underline"
              >
                Forgot password?
              </button>
              {cooldownUntil !== null ? (
                <p role="status" className="mt-3 text-sm text-red-600">
                  Too many login attempts. Try again in {formatCooldown(cooldownRemaining)}.
                </p>
              ) : error ? (
                <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>
              ) : null}
              {locationError && <p role="status" className="mt-3 text-sm text-amber-700">{locationError}</p>}
              <button
                type="submit"
                disabled={isSubmitting || cooldownUntil !== null}
                className="mt-6 w-full rounded-xl bg-orange-600 px-4 py-3 font-semibold text-white transition hover:bg-orange-700 disabled:opacity-60"
              >
                {isSubmitting
                  ? 'Signing in...'
                  : cooldownUntil !== null
                    ? `Wait ${formatCooldown(cooldownRemaining)}`
                    : 'Sign in'}
              </button>
            </form>
            <p className="mt-6 text-center text-sm text-slate-600">
              Don't have an account?{' '}
              <button
                type="button"
                onClick={() => {
                  setSelectedRole(null);
                  setRegistrationDetailsStep(1);
                  setSignupStep('role');
                  setError('');
                  setSuccessMessage('');
                  setSignupEmail('');
                  setSignupName('');
                  setSignupPassword('');
                  setConfirmPassword('');
                  setSelectedCategoryId('');
                  locationEdited.current = false;
                  setLocation(detectedCity ?? '');
                  setLocationError('');
                  setProfilePhoto(null);
                  setCitizenshipFront(null);
                  setCitizenshipBack(null);
                  if (profilePhotoInput.current) profilePhotoInput.current.value = '';
                  if (citizenshipFrontInput.current) citizenshipFrontInput.current.value = '';
                  if (citizenshipBackInput.current) citizenshipBackInput.current.value = '';
                  setOtp('');
                }}
                className="font-semibold text-orange-600 hover:underline"
              >
                Sign up
              </button>
            </p>
            <a href="/" className="mt-4 block text-center text-sm font-medium text-slate-500 hover:underline">
              Back to home
            </a>
          </>
        )}
      </section>
    </main>
  );
}
