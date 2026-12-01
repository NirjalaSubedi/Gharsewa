import { apiBaseUrl } from '../providers/api.js';

export type ServiceEstimate = {
  category: string;
  minimum: number;
  maximum: number;
  currency: 'NPR';
  method: 'rules_based';
  note: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isServiceEstimate(value: unknown): value is ServiceEstimate {
  return (
    isRecord(value) &&
    typeof value.category === 'string' &&
    typeof value.minimum === 'number' &&
    typeof value.maximum === 'number' &&
    value.currency === 'NPR' &&
    value.method === 'rules_based' &&
    typeof value.note === 'string'
  );
}

export async function estimateService(
  description: string,
  signal?: AbortSignal
): Promise<ServiceEstimate> {
  const response = await fetch(`${apiBaseUrl}/api/estimate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: description }),
    signal
  });
  const payload: unknown = await response.json();

  if (!response.ok) {
    const message =
      isRecord(payload) && 'error' in payload
        ? String(payload.error)
        : `Unable to estimate service cost (HTTP ${response.status}).`;
    throw new Error(message);
  }
  if (!isRecord(payload) || !isServiceEstimate(payload.estimate)) {
    throw new Error('The server returned an invalid service estimate.');
  }
  return payload.estimate;
}
