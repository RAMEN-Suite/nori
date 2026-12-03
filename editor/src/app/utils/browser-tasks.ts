export function yieldToBrowser(): Promise<void> {
  return new Promise((resolve: (value: void | PromiseLike<void>) => void): void => {
    setTimeout(resolve, 0);
  });
}

export async function paintBeforeWork(): Promise<void> {
  if (document.visibilityState !== 'hidden')
    await new Promise((resolve: (value: void | PromiseLike<void>) => void): void => {
      requestAnimationFrame((): void => resolve());
    });

  await yieldToBrowser();
}
