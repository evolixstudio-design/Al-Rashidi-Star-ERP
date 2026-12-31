import { expect, it, vi } from 'vitest';
import { limitImageRequests } from '../../frontend/src/utils/limitImageRequests';

it('limits image traffic to four requests and drops queued images that scrolled away', async () => {
  const releases: Array<() => void> = [];
  let running = 0;
  let peak = 0;
  const request = vi.fn(() => new Promise<void>((resolve) => {
    running++; peak = Math.max(peak, running);
    releases.push(() => { running--; resolve(); });
  }));
  const controllers = Array.from({ length: 7 }, () => new AbortController());
  const tasks = controllers.map((controller) => limitImageRequests(request, controller.signal).catch(() => {}));
  await Promise.resolve();
  expect(request).toHaveBeenCalledTimes(4);
  controllers[4].abort();
  releases.shift()!();
  await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(5));
  while (releases.length) {
    releases.shift()!();
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  await Promise.all(tasks);
  expect(request).toHaveBeenCalledTimes(6);
  expect(peak).toBe(4);
  const aborted = new AbortController(); aborted.abort();
  await expect(limitImageRequests(request, aborted.signal)).rejects.toThrow();
  expect(request).toHaveBeenCalledTimes(6);
});

it('releases an image slot when a request fails', async () => {
  const requests = Array.from({ length: 6 }, () => limitImageRequests(() => Promise.reject(new Error('offline')), new AbortController().signal));
  const outcomes = await Promise.allSettled(requests);
  expect(outcomes.every((outcome) => outcome.status === 'rejected')).toBe(true);
  await expect(limitImageRequests(() => Promise.resolve('recovered'), new AbortController().signal)).resolves.toBe('recovered');
});
