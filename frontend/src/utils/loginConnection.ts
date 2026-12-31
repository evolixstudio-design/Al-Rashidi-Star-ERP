import type { AxiosInstance } from 'axios';

interface LoginError {
  code?: string;
  response?: { status?: number; data?: { message?: string | string[] } };
}

export async function waitForLoginServer(client: Pick<AxiosInstance, 'get'>, signal: AbortSignal, onRetry: () => void) {
  const deadline = Date.now() + 90000;
  let lastError: unknown;
  while (Date.now() < deadline) {
    signal.throwIfAborted();
    try {
      await client.get('/users/public-owners', { timeout: Math.min(12000, deadline - Date.now()), signal });
      return;
    } catch (error) {
      const status = (error as LoginError).response?.status;
      if (signal.aborted || (status && ![502, 503, 504].includes(status))) throw error;
      lastError = error;
      const remaining = deadline - Date.now();
      if (remaining <= 0) break;
      onRetry();
      await new Promise((resolve) => setTimeout(resolve, Math.min(5000, remaining)));
    }
  }
  signal.throwIfAborted();
  throw lastError;
}

export function loginErrorMessage(error: unknown, lang: 'en' | 'hi', invalidCredentials: string): string {
  const { response } = (error || {}) as LoginError;
  if (!response || (response.status && response.status >= 500)) {
    return lang === 'hi'
      ? 'Server se connection nahi ho pa raha. Internet check karein aur thodi der baad dobara Log In dabayein. Agar issue rahe to support se sampark karein.'
      : 'Cannot connect to the server. Check your internet connection and try Log In again shortly. If this continues, contact support.';
  }
  const message = response.data?.message;
  return Array.isArray(message) ? message.join(', ') : message || invalidCredentials;
}
