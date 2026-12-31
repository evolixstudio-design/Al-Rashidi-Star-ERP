import { useCallback, useEffect, useRef } from 'react';

export function useDebouncedRequest(load: (signal: AbortSignal) => Promise<void>, delay = 350) {
  const active = useRef<AbortController | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const cancel = useCallback(() => {
    clearTimeout(timer.current);
    active.current?.abort();
  }, []);
  const refresh = useCallback(() => {
    cancel();
    const controller = new AbortController();
    active.current = controller;
    return load(controller.signal);
  }, [cancel, load]);

  useEffect(() => {
    timer.current = setTimeout(() => { void refresh(); }, delay);
    return cancel;
  }, [refresh, cancel, delay]);

  return refresh;
}
