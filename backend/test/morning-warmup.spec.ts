import { afterEach, expect, it, vi } from 'vitest';
import morningWarmup, { config } from '../../frontend/netlify/functions/backend-morning-warmup.mjs';

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it('runs two morning pings in sequence, never in parallel', async () => {
  vi.spyOn(console, 'info').mockImplementation(() => {});
  let finishFirst!: (value: unknown) => void;
  const cancel = vi.fn().mockResolvedValue(undefined);
  const fetch = vi.fn().mockImplementationOnce(() => new Promise((resolve) => { finishFirst = resolve; }))
    .mockResolvedValue({ status: 200, body: { cancel } });
  vi.stubGlobal('fetch', fetch);
  const task = morningWarmup();
  expect(fetch).toHaveBeenCalledTimes(1);
  finishFirst({ status: 200, body: { cancel } });
  expect((await task).status).toBe(204);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(cancel).toHaveBeenCalledTimes(2);
  expect(config.schedule).toBe('55 4 * * *');
});

it('still starts the second pass after the first times out', async () => {
  vi.spyOn(console, 'info').mockImplementation(() => {});
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const timeout = vi.spyOn(AbortSignal, 'timeout');
  const fetch = vi.fn().mockRejectedValueOnce(new Error('timeout')).mockResolvedValue({ status: 200, body: null });
  vi.stubGlobal('fetch', fetch);
  await morningWarmup();
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(warn).toHaveBeenCalledOnce();
  expect(timeout.mock.calls).toEqual([[12000], [12000]]);
});
