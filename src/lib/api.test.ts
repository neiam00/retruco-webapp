import { afterEach, expect, it, vi } from 'vitest';
import { api, ApiError } from './api.js';

afterEach(() => vi.unstubAllGlobals());

it.each([
  [401, 'Unauthorized'],
  [404, '<html>Not Found</html>'],
  [502, 'null'],
  [503, '{"error":{}}'],
])('preserves HTTP %i when the gateway has no usable error message', async (status, body) => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body, { status })));
  const request = api('/session');
  await expect(request).rejects.toBeInstanceOf(ApiError);
  await expect(request).rejects.toMatchObject({
    status,
    message: 'No se pudo conectar. Inténtalo de nuevo.',
  });
});

it('rejects an invalid successful response instead of treating it as a guest session', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>Offline</html>')));
  await expect(api('/session')).rejects.toThrow('No se pudo leer la respuesta del servidor.');
});
