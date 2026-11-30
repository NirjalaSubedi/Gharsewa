type UserRole = 'taker' | 'provider';
type Coordinates = { latitude: number; longitude: number };

type RegisterAccountInput = {
  email: string;
  password: string;
  role: UserRole;
  location?: string;
  coordinates?: Coordinates;
  profilePhoto?: File;
  citizenshipFront?: File;
  citizenshipBack?: File;
};

function getApiError(value: unknown, fallback: string): string {
  return typeof value === 'object' && value !== null && 'error' in value
    ? String(value.error)
    : fallback;
}

export async function registerAccount(input: RegisterAccountInput): Promise<{ email: string }> {
  const formData = new FormData();
  formData.append('email', input.email);
  formData.append('password', input.password);
  formData.append('role', input.role);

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
