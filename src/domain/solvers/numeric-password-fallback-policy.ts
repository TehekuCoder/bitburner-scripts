export type NumericPasswordRange =
  | { minimum: number; maximum: number; count: number }
  | { reason: "invalid-length" | "exceeds-attempt-limit" };

export function getNumericPasswordFallbackRange(
  passwordLength: number,
  maxAttempts: number,
): NumericPasswordRange {
  if (
    !Number.isSafeInteger(passwordLength) ||
    passwordLength < 1 ||
    !Number.isSafeInteger(maxAttempts) ||
    maxAttempts < 1
  ) return { reason: "invalid-length" };

  const count = passwordLength === 1
    ? 10
    : 9 * 10 ** (passwordLength - 1);
  if (!Number.isSafeInteger(count) || count > maxAttempts) {
    return { reason: "exceeds-attempt-limit" };
  }

  const minimum = passwordLength === 1
    ? 0
    : 10 ** (passwordLength - 1);
  return {
    minimum,
    maximum: minimum + count - 1,
    count,
  };
}
