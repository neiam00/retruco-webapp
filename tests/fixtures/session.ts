import { expect, test, type APIRequestContext, type APIResponse } from '@playwright/test';

// Browser profiles share one local API rate limit. Keep the interaction budget
// intact when the server explicitly asks setup to wait, and retry only once.
export async function prepareSession(create: () => Promise<APIResponse>) {
  let response = await create();
  const seconds = Number(response.headers()['retry-after']);
  if (
    [429, 503].includes(response.status()) &&
    Number.isInteger(seconds) &&
    seconds > 0 &&
    seconds <= 60
  ) {
    const delay = seconds * 1000;
    const info = test.info();
    if (info.timeout) info.setTimeout(info.timeout + delay);
    await new Promise((resolve) => setTimeout(resolve, delay));
    response = await create();
  }
  await expect(response).toBeOK();
}

export function createGuest(
  request: APIRequestContext,
  api: string,
  headers: { Origin: string },
  name: string,
) {
  return prepareSession(() => request.post(`${api}/api/guest`, { headers, data: { name } }));
}
