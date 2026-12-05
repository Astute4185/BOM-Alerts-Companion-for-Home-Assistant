/** Minimal shared semantics. This does not validate every enrichment field. */
export type WarningState = "clear" | "active" | "unavailable";

/** A zero count alone is not evidence of a valid all-clear. */
export function classifyWarningState(state: unknown, warnings: unknown): WarningState {
  if (typeof state !== "string" || !/^(0|[1-9]\d*)$/.test(state)) {
    return "unavailable";
  }
  const count = Number(state);
  if (!Number.isSafeInteger(count) || !Array.isArray(warnings) || count !== warnings.length) {
    return "unavailable";
  }
  if (
    warnings.some(
      (warning) => warning === null || typeof warning !== "object" || Array.isArray(warning),
    )
  ) {
    return "unavailable";
  }
  return count === 0 ? "clear" : "active";
}

/** Identity + supplied issue time; never use title, count or enrichment as revision. */
export function warningRevision(id: unknown, issueTime: unknown): string | undefined {
  if (typeof id !== "string" || !id.trim() || typeof issueTime !== "string" || !issueTime.trim()) {
    return undefined;
  }
  return JSON.stringify([id, issueTime]);
}
