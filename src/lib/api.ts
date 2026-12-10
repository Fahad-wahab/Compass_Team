import { type z } from 'zod';

export async function authorizedFetch<T>(
  url: string,
  token: string,
  schema: z.ZodType<T>,
  init?: RequestInit,
): Promise<T> {
  const headers = new Headers(init?.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (init?.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    ...init,
    headers,
  });

  const body = (await res.json()) as unknown;
  if (!res.ok) {
    const errObj = body as { error?: string };
    throw new Error(errObj.error || `Request failed (${res.status}). Please try again.`);
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new Error('Received an unexpected server response format.');
  }

  return parsed.data;
}

export function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
