import { API_ORIGIN } from '$app/env/public';

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function api<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(`${API_ORIGIN}/api${path}`, {
    credentials: 'include',
    method: body === undefined ? 'GET' : 'POST',
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let value: unknown;
  try {
    value = await response.json();
  } catch {
    // Proxies may return plain text or HTML. Preserve the HTTP status so
    // reconnect and form handling can still distinguish failed requests.
    if (response.ok) throw new Error('No se pudo leer la respuesta del servidor.');
  }
  if (!response.ok) {
    const message = value && typeof value === 'object' && 'error' in value ? value.error : null;
    throw new ApiError(
      typeof message === 'string' && message.trim()
        ? message
        : 'No se pudo conectar. Inténtalo de nuevo.',
      response.status,
    );
  }
  return value as T;
}

export function socketURL(code: string) {
  const url = new URL(
    `${API_ORIGIN}/api/matches/${encodeURIComponent(code)}/ws`,
    window.location.origin,
  );
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  return url.toString();
}
