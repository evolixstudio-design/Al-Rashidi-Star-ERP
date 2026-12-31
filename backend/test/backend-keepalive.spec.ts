import { afterEach, expect, it, vi } from 'vitest';
import keepAlive from '../../frontend/netlify/functions/backend-keepalive.mjs';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it.each([
  ['2026-12-31T04:59:00Z', false], // 07:59 Kuwait
  ['2026-12-31T05:00:00Z', true],
  ['2026-12-31T05:10:00Z', true],
  ['2026-12-31T16:50:00Z', true],
  ['2026-12-31T17:00:00Z', true],
  ['2026-12-31T17:01:00Z', false],
  ['2026-12-31T17:10:00Z', false],
  ['2026-12-31T23:00:00Z', false],
])('only pings during Kuwait business hours at %s', async (timestamp, shouldPing) => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(timestamp));
  vi.spyOn(console, 'info').mockImplementation(() => {});
  const cancel = vi.fn();
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, body: { cancel } });
  vi.stubGlobal('fetch', fetchMock);
  expect((await keepAlive()).status).toBe(204);
  expect(fetchMock).toHaveBeenCalledTimes(shouldPing ? 1 : 0);
  if (shouldPing) {
    expect(fetchMock).toHaveBeenCalledWith(
      'https://al-rashidi-star-backend.onrender.com/api/users/public-owners',
      expect.objectContaining({ method: 'GET', redirect: 'error', signal: expect.any(AbortSignal) }),
    );
    expect(cancel).toHaveBeenCalledOnce();
  }
});

it('reports an unhealthy backend without reading or logging its response data', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-31T10:00:00Z'));
  const cancel = vi.fn();
  const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 503, body: { cancel } });
  vi.stubGlobal('fetch', fetchMock);
  await expect(keepAlive()).rejects.toThrow('Backend keep-alive failed: HTTP 503');
  expect(fetchMock).toHaveBeenCalledOnce();
  expect(cancel).toHaveBeenCalledOnce();
});
