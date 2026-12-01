/** A rejected concurrent command; callers present the reason in their normal error feedback. */
export class InteractionBlockedError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = 'InteractionBlockedError';
  }
}
