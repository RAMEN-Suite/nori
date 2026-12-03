/** Application-owned failures carry a translation key until they reach a feedback boundary. */
export class OperationError extends Error {
  public constructor(
    public readonly translationKey: string,
    options?: ErrorOptions,
  ) {
    super(translationKey, options);
    this.name = 'OperationError';
  }
}
