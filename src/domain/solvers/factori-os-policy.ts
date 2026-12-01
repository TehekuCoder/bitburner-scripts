const SMALL_PRIMES = [
  2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71,
  73, 79, 83, 89, 97,
];

const LARGE_PRIMES = [
  1069, 1409, 1471, 1567, 1597, 1601, 1697, 1747, 1801, 1889, 1979, 1999, 2063,
  2207, 2371, 2503, 2539, 2693, 2741, 2753, 2801, 2819, 2837, 2909, 2939, 3169,
  3389, 3571, 3761, 3881, 4217, 4289, 4547, 4729, 4789, 4877, 4943, 4951, 4957,
  5393, 5417, 5419, 5441, 5519, 5527, 5647, 5779, 5881, 6007, 6089, 6133, 6389,
  6451, 6469, 6547, 6661, 6719, 6841, 7103, 7549, 7559, 7573, 7691, 7753, 7867,
  8053, 8081, 8221, 8329, 8599, 8677, 8761, 8839, 8963, 9103, 9199, 9343, 9467,
  9551, 9601, 9739, 9749, 9859,
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseDivisibilityValue(value: unknown): boolean | null {
  if (typeof value === "boolean") return value;
  if (typeof value !== "string") return null;

  const normalized = value.trim().toLowerCase();
  if (normalized === "true") return true;
  if (normalized === "false") return false;
  const match = normalized.match(/password\s+is\s+(not\s+)?divisible\s+by\b/i);
  if (!match) return null;
  return !match[1];
}

export function getFactoriOsPrimeCandidates(difficulty: number): number[] {
  return difficulty > 12
    ? [...SMALL_PRIMES, ...LARGE_PRIMES]
    : [...SMALL_PRIMES];
}

export function getFactoriOsSingleDigitCandidates(passwordLength: number): string[] {
  if (passwordLength !== 1) return [];
  return Array.from({ length: 10 }, (_, digit) => String(digit));
}

export function parseFactoriOsDivisibility(
  logs: unknown[],
  divisor: number,
): boolean | null {
  const expected = String(divisor);
  for (const raw of logs) {
    let value = raw;
    if (typeof value === "string") {
      const text = value;
      try {
        value = JSON.parse(text);
      } catch {
        const attempted = text.match(
          /passwordAttempted["']?\s*[:=]\s*["']?(\d+)/i,
        );
        if (!attempted || attempted[1] !== expected) continue;
        const result = parseDivisibilityValue(text);
        if (result !== null) return result;
        continue;
      }
    }

    if (!isRecord(value)) continue;
    const message = value.message;
    const attempted = value.passwordAttempted;
    if (
      (typeof attempted !== "string" && typeof attempted !== "number") ||
      String(attempted) !== expected
    ) continue;

    const result = parseDivisibilityValue(value.data);
    if (result !== null) return result;
    if (typeof message === "string") {
      const messageResult = parseDivisibilityValue(message);
      if (messageResult !== null) return messageResult;
    }
  }
  return null;
}
