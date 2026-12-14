import type { ProviderMessage } from '../providers/types.js';
import { isValidBookingReference } from '../bookingReference.js';

const apiBaseUrl = (import.meta.env.VITE_API_URL ?? 'http://localhost:5000').replace(/\/$/, '');

export type TakerProfile = {
  id: number;
  email: string;
  name: string | null;
  location: string | null;
  profile_pic: string | null;
  profile_photo_url: string | null;
  role: 'taker' | 'provider' | 'admin';
  is_email_verified: boolean;
  created_at: string;
};

export type TakerConversation = {
  id: number | string;
  booking_reference_number: number;
  provider_id: number;
  title: string;
  task_description: string;
  total_price: number | string | null;
  status: 'pending' | 'accepted' | 'in_progress' | 'completed' | 'declined';
  scheduled_at: string | null;
  created_at: string;
  is_hidden: boolean;
  chat_expired: boolean;
  has_review: boolean;
  provider_name: string;
  provider_profile_pic: string | null;
  provider_location: string | null;
};

export type NewTakerBooking = {
  provider_id: number;
  task_description: string;
  total_price: number;
  scheduled_at: string;
  customer_phone: string;
  service_address: string;
};

export class TakerApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'TakerApiError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isNullableString(value: unknown): value is string | null {
  return typeof value === 'string' || value === null;
}

function isNumberStringOrNull(value: unknown): value is number | string | null {
  return value === null || typeof value === 'number' || typeof value === 'string';
}

function isTakerProfile(value: unknown): value is TakerProfile {
  return (
    isRecord(value) &&
    typeof value.id === 'number' &&
    typeof value.email === 'string' &&
    isNullableString(value.name) &&
    isNullableString(value.location) &&
    isNullableString(value.profile_pic) &&
    isNullableString(value.profile_photo_url) &&
    (value.role === 'taker' || value.role === 'provider' || value.role === 'admin') &&
    typeof value.is_email_verified === 'boolean' &&
    typeof value.created_at === 'string'
  );
}

function isTakerConversation(value: unknown): value is TakerConversation {
  return (
    isRecord(value) &&
    (typeof value.id === 'number' || typeof value.id === 'string') &&
    isValidBookingReference(value.booking_reference_number) &&
    typeof value.provider_id === 'number' &&
    typeof value.title === 'string' &&
    typeof value.task_description === 'string' &&
    isNumberStringOrNull(value.total_price) &&
    (value.status === 'pending' ||
      value.status === 'accepted' ||
      value.status === 'in_progress' ||
      value.status === 'completed' ||
      value.status === 'declined') &&
    isNullableString(value.scheduled_at) &&
    typeof value.created_at === 'string' &&
    typeof value.is_hidden === 'boolean' &&
    typeof value.chat_expired === 'boolean' &&
    typeof value.has_review === 'boolean' &&
    typeof value.provider_name === 'string' &&
    isNullableString(value.provider_profile_pic) &&
    isNullableString(value.provider_location)
  );
}

function isMessage(value: unknown): value is ProviderMessage {
  return (
    isRecord(value) &&
    (typeof value.id === 'number' || typeof value.id === 'string') &&
    typeof value.body === 'string' &&
    typeof value.created_at === 'string' &&
    typeof value.sender_id === 'number' &&
    typeof value.sender_name === 'string'
  );
}

async function requestJson<T>(
  path: string,
  token: string,
  isExpected: (value: unknown) => value is T,
  init: RequestInit = {}
): Promise<T> {
  const response = await fetch(`${apiBaseUrl}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init.body instanceof FormData ? {} : { 'Content-Type': 'application/json' })
    }
  });
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      isRecord(payload) && 'error' in payload
        ? String(payload.error)
        : `Request failed (HTTP ${response.status})`;
    throw new TakerApiError(message, response.status);
  }
  if (!isExpected(payload)) {
    throw new Error('The server returned an invalid response.');
  }
  return payload;
}

export async function fetchTakerProfile(token: string): Promise<TakerProfile> {
  return requestJson('/api/auth/me', token, isTakerProfile);
}

export async function updateTakerProfile(
  token: string,
  profile: { name: string; location: string; profilePhoto?: File }
): Promise<TakerProfile> {
  const body = new FormData();
  body.append('name', profile.name);
  body.append('location', profile.location);
  if (profile.profilePhoto) body.append('profile_photo', profile.profilePhoto);
  const response = await requestJson(
    '/api/auth/profile',
    token,
    (value): value is { profile: TakerProfile } =>
      isRecord(value) && isTakerProfile(value.profile),
    { method: 'PATCH', body }
  );
  return response.profile;
}

export async function changeTakerPassword(
  token: string,
  currentPassword: string,
  newPassword: string
): Promise<void> {
  await requestJson(
    '/api/auth/password',
    token,
    (value): value is { message: string } =>
      isRecord(value) && typeof value.message === 'string',
    {
      method: 'PATCH',
      body: JSON.stringify({
        current_password: currentPassword,
        new_password: newPassword
      })
    }
  );
}

export async function fetchTakerBookings(token: string): Promise<TakerConversation[]> {
  const response = await requestJson(
    '/api/bookings',
    token,
    (value): value is { bookings: TakerConversation[] } =>
      isRecord(value) &&
      Array.isArray(value.bookings) &&
      value.bookings.every(isTakerConversation)
  );
  return response.bookings;
}

export async function createTakerBooking(
  token: string,
  booking: NewTakerBooking
): Promise<void> {
  await requestJson(
    '/api/bookings',
    token,
    (value): value is { booking: Record<string, unknown> } =>
      isRecord(value) && isRecord(value.booking),
    { method: 'POST', body: JSON.stringify(booking) }
  );
}

export async function submitTakerBookingReview(
  token: string,
  bookingId: number | string,
  rating: number,
  comment: string
): Promise<void> {
  await requestJson(
    `/api/bookings/${bookingId}/review`,
    token,
    (value): value is { review: Record<string, unknown> } =>
      isRecord(value) && isRecord(value.review),
    { method: 'POST', body: JSON.stringify({ rating, comment }) }
  );
}

export async function submitTakerProviderReport(
  token: string,
  providerId: number,
  reason: string
): Promise<void> {
  await requestJson(
    `/api/provider/${providerId}/reports`,
    token,
    (value): value is { report: { id: number } } =>
      isRecord(value) &&
      isRecord(value.report) &&
      typeof value.report.id === 'number',
    { method: 'POST', body: JSON.stringify({ reason }) }
  );
}

export async function fetchTakerBookingMessages(
  token: string,
  bookingId: number | string
): Promise<ProviderMessage[]> {
  const response = await requestJson(
    `/api/bookings/${bookingId}/messages`,
    token,
    (value): value is { messages: ProviderMessage[] } =>
      isRecord(value) && Array.isArray(value.messages) && value.messages.every(isMessage)
  );
  return response.messages;
}

export async function hideBookingConversation(
  token: string,
  bookingId: number | string
): Promise<void> {
  await requestJson(
    `/api/bookings/${bookingId}/conversation`,
    token,
    (value): value is { hidden: true } => isRecord(value) && value.hidden === true,
    { method: 'DELETE' }
  );
}

export async function sendTakerBookingMessage(
  token: string,
  bookingId: number | string,
  body: string
): Promise<void> {
  await requestJson(
    `/api/bookings/${bookingId}/messages`,
    token,
    (value): value is { message: Record<string, unknown> } =>
      isRecord(value) && isRecord(value.message),
    { method: 'POST', body: JSON.stringify({ body }) }
  );
}
