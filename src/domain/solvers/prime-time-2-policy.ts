export function getLargestPrimeFactor(data: string): number | null {
  const normalized = data.trim();
  if (!/^\d+$/.test(normalized)) return null;

  let remaining = Number(normalized);
  if (!Number.isSafeInteger(remaining) || remaining < 2) return null;

  let largestFactor = 1;
  while (remaining % 2 === 0) {
    largestFactor = 2;
    remaining /= 2;
  }

  for (let factor = 3; factor <= Math.sqrt(remaining); factor += 2) {
    while (remaining % factor === 0) {
      largestFactor = factor;
      remaining /= factor;
    }
  }

  if (remaining > 1) largestFactor = remaining;
  return largestFactor;
}

export function getPrimeTime2PasswordCandidate(
  data: string,
  passwordLength: number,
  passwordFormat: string,
): string | null {
  if (
    passwordFormat !== "numeric" ||
    !Number.isSafeInteger(passwordLength) ||
    passwordLength < 1
  ) return null;

  const largestFactor = getLargestPrimeFactor(data);
  if (largestFactor === null) return null;

  const candidate = String(largestFactor);
  return candidate.length === passwordLength ? candidate : null;
}
