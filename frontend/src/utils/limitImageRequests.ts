const waiting: Array<() => void> = [];
let active = 0;

export function limitImageRequests<T>(request: () => Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    let started = false;
    const abort = () => {
      if (started) return;
      const index = waiting.indexOf(run);
      if (index >= 0) waiting.splice(index, 1);
      reject(signal.reason);
    };
    const run = () => {
      signal.removeEventListener('abort', abort);
      if (signal.aborted) { reject(signal.reason); return; }
      started = true;
      active++;
      Promise.resolve().then(request).then(resolve, reject).finally(() => {
        active--;
        waiting.shift()?.();
      });
    };
    if (signal.aborted) { reject(signal.reason); return; }
    signal.addEventListener('abort', abort, { once: true });
    if (active < 4) run();
    else waiting.push(run);
  });
}
