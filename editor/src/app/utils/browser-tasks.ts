/** Longest wait for an animation frame; browsers suspend frames in hidden windows. */
const FRAME_FALLBACK_MS: number = 50;

/** Resolves after the current task so the browser can handle pending input and timers. */
export function yieldToBrowser(): Promise<void> {
  return new Promise((resolve: (value: void | PromiseLike<void>) => void): void => {
    setTimeout(resolve, 0);
  });
}

/**
 * Resolves once the browser has painted the current state, so loading or selection feedback
 * is visible before synchronous work starts. Falls back to a timer when frames are suspended.
 */
export function paintBeforeWork(): Promise<void> {
  if (document.visibilityState === 'hidden') return yieldToBrowser();

  return new Promise((resolve: (value: void | PromiseLike<void>) => void): void => {
    const fallback: ReturnType<typeof setTimeout> = setTimeout((): void => {
      cancelAnimationFrame(frame);
      resolve();
    }, FRAME_FALLBACK_MS);
    const frame: number = requestAnimationFrame((): void => {
      clearTimeout(fallback);
      setTimeout(resolve, 0);
    });
  });
}
