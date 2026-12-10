import type {
  ProviderBooking,
  ProviderMessage,
  ProviderProfile,
  ProviderReviewSummary
} from './types.js';
import { isValidBookingReference } from '../bookingReference.js';

export const apiBaseUrl = (import.meta.env.VITE_API_URL ?? 'http://localhost:5000').replace(/\/$/, '');

export function resolveImageUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (/^(https?:|blob:|data:)/i.test(path)) return path;
  return `${apiBaseUrl}/${path.replace(/^\/+/, '')}`;
}

export class ProviderApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'ProviderApiError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isNullableString(value: unknown): value is string | null {
  return typeof value === 'string' || value === null;
}

function isNullableNumber(value: unknown): value is number | null {
  return typeof value === 'number' || value === null;
}

function isProviderProfile(value: unknown): value is ProviderProfile {
  return (
    isRecord(value) &&
    (typeof value.id === 'number' || typeof value.id === 'string') &&
    (value.role === 'provider' || value.role === 'taker' || value.role === 'admin') &&
    isNullableString(value.name) &&
    typeof value.email === 'string' &&
    isNullableString(value.location) &&
    isNullableString(value.profile_pic) &&
    isNullableString(value.profile_photo_url) &&
    (typeof value.category_id === 'number' || value.category_id === null) &&
    isNullableString(value.category_name) &&
    isNullableNumber(value.service_price_npr) &&
    isNullableNumber(value.latitude) &&
    isNullableNumber(value.longitude) &&
    (value.verification_status === 'pending' ||
      value.verification_status === 'approved' ||
      value.verification_status === 'rejected' ||
      value.verification_status === null) &&
    isNullableString(value.rejection_reason) &&
    isNullableString(value.citizenship_front_url) &&
    isNullableString(value.citizenship_back_url) &&
    isNullableString(value.citizenship_created_at) &&
    isNullableString(value.citizenship_updated_at)
  );
}

function isProviderBooking(value: unknown): value is ProviderBooking {
  return (
    isRecord(value) &&
    (typeof value.id === 'number' || typeof value.id === 'string') &&
    typeof value.customer_id === 'number' &&
    isValidBookingReference(value.booking_reference_number) &&
    typeof value.title === 'string' &&
    typeof value.description === 'string' &&
    isNullableString(value.budget) &&
    typeof value.location === 'string' &&
    isNullableString(value.customer_location) &&
    isNullableString(value.customer_profile_pic) &&
    isNullableString(value.service_address) &&
    isNullableString(value.customer_phone) &&
    isNullableString(value.scheduled_at) &&
    (value.status === 'pending' ||
      value.status === 'accepted' ||
      value.status === 'in_progress' ||
      value.status === 'completed' ||
      value.status === 'declined' ||
      value.status === 'cancelled') &&
    typeof value.created_at === 'string' &&
    isNullableString(value.accepted_at) &&
    isNullableString(value.completed_at) &&
    typeof value.is_hidden === 'boolean' &&
    typeof value.chat_expired === 'boolean' &&
    typeof value.customer_name === 'string' &&
    typeof value.customer_email === 'string' &&
    (typeof value.rating === 'number' || value.rating === null) &&
    isNullableString(value.review_comment) &&
    isNullableString(value.review_created_at)
  );
}

function isProviderMessage(value: unknown): value is ProviderMessage {
  return (
    isRecord(value) &&
    (typeof value.id === 'number' || typeof value.id === 'string') &&
    typeof value.body === 'string' &&
    typeof value.created_at === 'string' &&
    typeof value.sender_id === 'number' &&
    typeof value.sender_name === 'string'
  );
}

function isProviderReviewSummary(value: unknown): value is ProviderReviewSummary {
  if (
    !isRecord(value) ||
    !Array.isArray(value.reviews) ||
    typeof value.average_rating !== 'number' ||
    typeof value.total_reviews !== 'number'
  ) {
    return false;
  }
  return value.reviews.every(
    (review) =>
      isRecord(review) &&
      typeof review.id === 'number' &&
      typeof review.rating === 'number' &&
      typeof review.comment === 'string' &&
      typeof review.created_at === 'string' &&
      typeof review.customer_name === 'string' &&
      isNullableString(review.customer_profile_pic) &&
      typeof review.booking_title === 'string'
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
      ...(init.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...init.headers
    }
  });
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      isRecord(payload) && 'error' in payload
        ? String(payload.error)
        : `Request failed (HTTP ${response.status})`;
    throw new Error(message);
  }
  if (!isExpected(payload)) {
    throw new Error('The server returned an invalid response.');
  }
  return payload;
}

function isProfileResponse(value: unknown): value is { profile: ProviderProfile } {
  return isRecord(value) && isProviderProfile(value.profile);
}

export async function fetchProviderProfile(token: string): Promise<ProviderProfile> {
  const response = await fetch(`${apiBaseUrl}/api/provider/profile`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  const payload: unknown = await response.json();
  if (!response.ok) {
    throw new ProviderApiError(
      isRecord(payload) && 'error' in payload
        ? String(payload.error)
        : `Unable to load provider profile (HTTP ${response.status})`,
      response.status
    );
  }
  if (!isProviderProfile(payload)) {
    throw new Error('The server returned an invalid provider profile.');
  }
  return payload;
}

export async function changeProviderPassword(
  token: string,
  currentPassword: string,
  newPassword: string
): Promise<void> {
  await requestJson(
    '/api/provider/password',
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

export async function deleteProviderAccount(
  token: string,
  currentPassword: string
): Promise<{ cleanupWarning?: string }> {
  return requestJson(
    '/api/provider/account',
    token,
    (value): value is { message: string; cleanupWarning?: string } =>
      isRecord(value) &&
      typeof value.message === 'string' &&
      (!('cleanupWarning' in value) || typeof value.cleanupWarning === 'string'),
    {
      method: 'DELETE',
      body: JSON.stringify({ current_password: currentPassword })
    }
  );
}

export async function updateProviderProfile(
  token: string,
  input: {
    name?: string;
    location?: string;
    latitude?: number | null;
    longitude?: number | null;
    servicePriceNpr?: number | null;
    profilePhoto?: File;
  }
): Promise<ProviderProfile> {
  const body = new FormData();
  if (input.name !== undefined) body.append('name', input.name);
  if (input.location !== undefined) body.append('location', input.location);
  if (input.latitude !== undefined) {
    body.append('latitude', input.latitude === null ? '' : String(input.latitude));
  }
  if (input.longitude !== undefined) {
    body.append('longitude', input.longitude === null ? '' : String(input.longitude));
  }
  if (input.servicePriceNpr !== undefined) {
    body.append(
      'service_price_npr',
      input.servicePriceNpr === null ? '' : String(input.servicePriceNpr)
    );
  }
  if (input.profilePhoto) body.append('profile_photo', input.profilePhoto);
  const response = await requestJson('/api/provider/profile', token, isProfileResponse, {
    method: 'PATCH',
    body
  });
  return response.profile;
}

export async function reuploadCitizenship(
  token: string,
  front: File,
  back: File
): Promise<void> {
  const body = new FormData();
  body.append('citizenship_front', front);
  body.append('citizenship_back', back);
  await requestJson(
    '/api/provider/citizenship',
    token,
    (value): value is { citizenship: Record<string, unknown> } =>
      isRecord(value) && isRecord(value.citizenship),
    { method: 'PATCH', body }
  );
}

export async function fetchProviderBookings(token: string): Promise<ProviderBooking[]> {
  const response = await requestJson(
    '/api/provider/bookings',
    token,
    (value): value is { bookings: ProviderBooking[] } =>
      isRecord(value) &&
      Array.isArray(value.bookings) &&
      value.bookings.every(isProviderBooking)
  );
  return response.bookings;
}

export async function updateBooking(
  token: string,
  id: number | string,
  action: 'accept' | 'decline' | 'complete'
): Promise<void> {
  await requestJson(
    `/api/provider/bookings/${id}`,
    token,
    (value): value is { booking: Record<string, unknown> } =>
      isRecord(value) && isRecord(value.booking),
    { method: 'PATCH', body: JSON.stringify({ action }) }
  );
}

export async function fetchBookingMessages(
  token: string,
  id: number | string
): Promise<ProviderMessage[]> {
  const response = await requestJson(
    `/api/provider/bookings/${id}/messages`,
    token,
    (value): value is { messages: ProviderMessage[] } =>
      isRecord(value) &&
      Array.isArray(value.messages) &&
      value.messages.every(isProviderMessage)
  );
  return response.messages;
}

export async function sendBookingMessage(
  token: string,
  id: number | string,
  body: string
): Promise<void> {
  await requestJson(
    `/api/provider/bookings/${id}/messages`,
    token,
    (value): value is { message: Record<string, unknown> } =>
      isRecord(value) && isRecord(value.message),
    { method: 'POST', body: JSON.stringify({ body }) }
  );
}

export async function hideBookingConversation(
  token: string,
  id: number | string
): Promise<void> {
  await requestJson(
    `/api/bookings/${id}/conversation`,
    token,
    (value): value is { hidden: true } => isRecord(value) && value.hidden === true,
    { method: 'DELETE' }
  );
}

export async function fetchProviderReviews(token: string): Promise<ProviderReviewSummary> {
  return requestJson('/api/provider/reviews', token, isProviderReviewSummary);
}

export async function fetchCitizenshipPhoto(
  token: string,
  storedUrl: string,
  signal?: AbortSignal
): Promise<Blob> {
  const resolvedStoredUrl = resolveImageUrl(storedUrl);
  const filename = resolvedStoredUrl?.split(/[?#]/, 1)[0].split('/').pop();
  if (!filename || !/^[0-9a-f-]{36}\.[a-z0-9]{2,5}$/i.test(filename)) {
    throw new Error('Invalid citizenship photo URL.');
  }
  const response = await fetch(
    resolveImageUrl(`/api/provider/citizenship/${encodeURIComponent(filename)}`)!,
    { headers: { Authorization: `Bearer ${token}` }, signal }
  );
  if (!response.ok) {
    throw new Error(`Unable to load citizenship photo (HTTP ${response.status}).`);
  }
  return response.blob();
}
