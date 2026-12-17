type UserRole = 'taker' | 'provider';
type Coordinates = { latitude: number; longitude: number };

type RegisterAccountInput = {
  email: string;
  password: string;
  role: UserRole;
  name?: string;
  categoryId?: number;
  servicePriceNpr?: number;
  location?: string;
  coordinates?: Coordinates;
  profilePhoto?: File;
  citizenshipFront?: File;
  citizenshipBack?: File;
};

export type ProviderCategory = {
  id: number;
  name: string;
};

function isProviderCategoriesResponse(value: unknown): value is { categories: ProviderCategory[] } {
  return (
    typeof value === 'object' &&
    value !== null &&
    'categories' in value &&
    Array.isArray(value.categories) &&
    value.categories.every(
      (category) =>
        typeof category === 'object' &&
        category !== null &&
        'id' in category &&
        typeof category.id === 'number' &&
        'name' in category &&
        typeof category.name === 'string'
    )
  );
}

function getApiError(value: unknown, fallback: string): string {
  return typeof value === 'object' && value !== null && 'error' in value
    ? String(value.error)
    : fallback;
}

export async function getRegistrationCategories(signal?: AbortSignal): Promise<ProviderCategory[]> {
  const apiBaseUrl = (import.meta.env.VITE_API_URL ?? 'http://localhost:5000').replace(/\/$/, '');
  const response = await fetch(`${apiBaseUrl}/api/auth/categories`, {
    credentials: 'include',
    signal
  });
  const payload: unknown = await response.json();

  if (!response.ok) {
    throw new Error(getApiError(payload, 'Unable to load provider categories'));
  }
  if (!isProviderCategoriesResponse(payload)) {
    throw new Error('Invalid categories response from the server');
  }

  return payload.categories;
}

export async function registerAccount(input: RegisterAccountInput): Promise<{ email: string }> {
  const formData = new FormData();
  formData.append('email', input.email);
  formData.append('password', input.password);
  formData.append('role', input.role);
  if (input.name) formData.append('name', input.name);

  if (input.role === 'provider') {
    if (!input.categoryId) {
      throw new Error('Select a category before creating a provider account.');
    }
    if (!input.servicePriceNpr) {
      throw new Error('Enter your fixed service price before creating a provider account.');
    }
    formData.append('category_id', String(input.categoryId));
    formData.append('service_price_npr', String(input.servicePriceNpr));
  }
  if (input.location) formData.append('location', input.location);
  if (input.coordinates) {
    formData.append('latitude', String(input.coordinates.latitude));
    formData.append('longitude', String(input.coordinates.longitude));
  }
  if (input.profilePhoto) formData.append('profile_photo', input.profilePhoto);
  if (input.role === 'provider') {
    if (!input.citizenshipFront || !input.citizenshipBack) {
      throw new Error('Both citizenship photos are required for provider registration.');
    }
    formData.append('citizenship_front', input.citizenshipFront);
    formData.append('citizenship_back', input.citizenshipBack);
  }

  const apiBaseUrl = (import.meta.env.VITE_API_URL ?? 'http://localhost:5000').replace(/\/$/, '');
  const response = await fetch(`${apiBaseUrl}/api/auth/register`, {
    method: 'POST',
    credentials: 'include',
    body: formData
  });
  const payload: unknown = await response.json();

  if (!response.ok) {
    throw new Error(getApiError(payload, 'Unable to create account'));
  }
  if (typeof payload !== 'object' || payload === null || !('email' in payload) || typeof payload.email !== 'string') {
    throw new Error('Invalid response from the server');
  }

  return { email: payload.email };
}

export async function requestPasswordReset(email: string): Promise<{ message: string }> {
  const apiBaseUrl = (import.meta.env.VITE_API_URL ?? 'http://localhost:5000').replace(/\/$/, '');
  const response = await fetch(`${apiBaseUrl}/api/auth/request-password-reset`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ email })
  });
  const payload: unknown = await response.json();

  if (!response.ok) {
    throw new Error(getApiError(payload, 'Unable to send password reset code'));
  }
  if (
    typeof payload !== 'object' ||
    payload === null ||
    !('message' in payload) ||
    typeof payload.message !== 'string'
  ) {
    throw new Error('Invalid response from the server');
  }

  return { message: payload.message };
}

export async function resetPassword(input: {
  email: string;
  otp: string;
  newPassword: string;
}): Promise<{ message: string }> {
  const apiBaseUrl = (import.meta.env.VITE_API_URL ?? 'http://localhost:5000').replace(/\/$/, '');
  const response = await fetch(`${apiBaseUrl}/api/auth/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({
      email: input.email,
      otp: input.otp,
      new_password: input.newPassword
    })
  });
  const payload: unknown = await response.json();

  if (!response.ok) {
    throw new Error(getApiError(payload, 'Unable to reset password'));
  }
  if (
    typeof payload !== 'object' ||
    payload === null ||
    !('message' in payload) ||
    typeof payload.message !== 'string'
  ) {
    throw new Error('Invalid response from the server');
  }

  return { message: payload.message };
}
