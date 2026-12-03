export interface Deferred<T> {
  readonly promise: Promise<T>;
  readonly resolve: (value: T) => void;
  readonly reject: (error: unknown) => void;
}

/** Holds an external operation until a test explicitly completes or rejects it. */
export function deferred<T>(): Deferred<T> {
  let resolve: (value: T) => void = (): void => {
    throw new Error('Promise not initialised.');
  };
  let reject: (error: unknown) => void = (): void => {
    throw new Error('Promise not initialised.');
  };
  const promise: Promise<T> = new Promise(
    (complete: (value: T | PromiseLike<T>) => void, fail: (error: unknown) => void): void => {
      resolve = complete;
      reject = fail;
    },
  );

  return { promise, resolve, reject };
}
