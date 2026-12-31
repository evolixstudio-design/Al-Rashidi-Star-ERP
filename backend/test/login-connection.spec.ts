import { afterEach, expect, it, vi } from 'vitest';
import { loginErrorMessage, waitForLoginServer } from '../../frontend/src/utils/loginConnection';

afterEach(() => vi.useRealTimers());

it('waits through a sleeping server before allowing a login request', async () => {
  vi.useFakeTimers();
  const get = vi.fn().mockRejectedValueOnce({ code: 'ERR_NETWORK' })
    .mockRejectedValueOnce({ response: { status: 503 } }).mockResolvedValue({ data: [] });
  const retry = vi.fn();
  const ready = waitForLoginServer({ get } as any, new AbortController().signal, retry);
  await vi.advanceTimersByTimeAsync(6000);
  await ready;
  expect(get).toHaveBeenCalledTimes(3);
  expect(get).toHaveBeenCalledWith('/users/public-owners', expect.objectContaining({ timeout: 12000 }));
  expect(retry).toHaveBeenCalledTimes(2);
});

it('stops retrying an unavailable server after a bounded wait', async () => {
  vi.useFakeTimers();
  const error = { response: { status: 502 } };
  const get = vi.fn().mockRejectedValue(error);
  const result = waitForLoginServer({ get } as any, new AbortController().signal, vi.fn()).catch((error) => error);
  await vi.runAllTimersAsync();
  expect(await result).toBe(error);
  expect(get).toHaveBeenCalledTimes(6);
});

it('does not retry a rejected request or continue after navigation', async () => {
  const get = vi.fn().mockRejectedValue({ response: { status: 403 } });
  await expect(waitForLoginServer({ get } as any, new AbortController().signal, vi.fn())).rejects.toMatchObject({ response: { status: 403 } });
  expect(get).toHaveBeenCalledOnce();
  const controller = new AbortController();
  controller.abort();
  get.mockClear();
  await expect(waitForLoginServer({ get } as any, controller.signal, vi.fn())).rejects.toThrow();
  expect(get).not.toHaveBeenCalled();
});

it.each([
  { code: 'ERR_NETWORK' }, { code: 'ECONNABORTED' },
  { response: { status: 502 } }, { response: { status: 503, data: '<html>Starting</html>' } },
])('gives a useful connection error without local server instructions', (error) => {
  for (const lang of ['en', 'hi'] as const) {
    const message = loginErrorMessage(error, lang, 'Wrong password');
    expect(message).not.toMatch(/3000|localhost|Wrong password/);
    expect(message).toMatch(/connection|connection|internet/i);
  }
});

it('preserves authentication and validation errors without labelling them offline', () => {
  expect(loginErrorMessage({ response: { status: 401, data: { message: 'Incorrect password' } } }, 'en', 'Invalid credentials')).toBe('Incorrect password');
  expect(loginErrorMessage({ response: { status: 400, data: { message: ['Username required', 'Password required'] } } }, 'en', 'Invalid credentials')).toBe('Username required, Password required');
});
