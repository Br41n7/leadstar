/** Thrown when a real provider is selected but has no usable credentials. */
export class ProviderNotConfiguredError extends Error {
  constructor(
    public readonly provider: string,
    message?: string,
  ) {
    super(message ?? `Provider "${provider}" is not configured`);
    this.name = "ProviderNotConfiguredError";
  }
}

/** Thrown when an adapter exists but the capability lands in a later phase. */
export class ProviderNotImplementedError extends Error {
  constructor(
    public readonly provider: string,
    capability: string,
  ) {
    super(`Provider "${provider}" does not implement ${capability} in Phase 1`);
    this.name = "ProviderNotImplementedError";
  }
}
