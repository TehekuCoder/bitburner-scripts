export interface AccountsManagerRange {
  minimum: number;
  maximum: number;
}

export type AccountsManagerFeedback = "higher" | "lower" | null;

export function getAccountsManagerRange(
  passwordHint: string,
  data: string,
  passwordLength: number,
): AccountsManagerRange | null {
  if (!Number.isSafeInteger(passwordLength) || passwordLength < 1) return null;

  const rangeMatch = `${passwordHint} ${data}`.match(
    /between\s+([0-9]+|[IVXLCDM]+|NULLA)\s+and\s+([0-9]+|[IVXLCDM]+|NULLA)/i,
  );
  if (!rangeMatch) return null;

  const hintMinimum = parseNumber(rangeMatch[1]);
  const hintMaximum = parseNumber(rangeMatch[2]);
  if (
    hintMinimum === null ||
    hintMaximum === null ||
    !Number.isSafeInteger(hintMinimum) ||
    !Number.isSafeInteger(hintMaximum) ||
    hintMinimum > hintMaximum
  ) return null;

  const lengthMaximum = 10 ** passwordLength - 1;
  if (!Number.isSafeInteger(lengthMaximum)) return null;

  const minimum = Math.max(
    hintMinimum,
    passwordLength === 1 ? 0 : 10 ** (passwordLength - 1),
  );
  const maximum = Math.min(hintMaximum, lengthMaximum);
  return minimum <= maximum ? { minimum, maximum } : null;
}

function parseDirection(value: string): AccountsManagerFeedback {
  if (
    /\b(?:higher|greater|above)(?=$|\W|passwordAttempted)/i.test(value) ||
    /\bPARUM\s+BREVIS\b/i.test(value)
  ) {
    return "higher";
  }
  if (
    /\b(?:lower|smaller|below)(?=$|\W|passwordAttempted)/i.test(value) ||
    /\bALTUS\s+NIMIS\b/i.test(value)
  ) {
    return "lower";
  }
  return null;
}

function parseNumber(value: string): number | null {
  if (/^\d+$/.test(value)) {
    const number = Number(value);
    return Number.isSafeInteger(number) ? number : null;
  }

  const roman = value.toUpperCase();
  if (roman === "NULLA") return 0;
  if (!/^[IVXLCDM]+$/.test(roman)) return null;

  const values: Record<string, number> = {
    I: 1,
    V: 5,
    X: 10,
    L: 50,
    C: 100,
    D: 500,
    M: 1000,
  };
  let total = 0;
  let previous = 0;
  for (let index = roman.length - 1; index >= 0; index--) {
    const current = values[roman[index]];
    total += current < previous ? -current : current;
    previous = current;
  }
  return total;
}

function parseHeartbleedEntry(
  raw: unknown,
  expectedAttempt: string,
): AccountsManagerFeedback {
  let value = raw;
  let text = typeof raw === "string" ? raw : "";
  if (typeof raw === "string") {
    try {
      value = JSON.parse(raw);
    } catch {
      value = null;
    }
  }

  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const attempted = record.passwordAttempted;
    if (
      attempted !== undefined &&
      attempted !== null &&
      String(attempted) !== ""
    ) {
      if (String(attempted) !== expectedAttempt) return null;
    } else {
      const hasMatchingPrompt =
        typeof record.message === "string" &&
        /password is a number between\s+\d+\s+and\s+\d+/i.test(record.message);
      if (!hasMatchingPrompt) return null;
    }
    return parseDirection(
      `${String(record.message ?? "")} ${String(record.data ?? "")}`,
    );
  }

  if (!text) return null;
  const attemptMatch = text.match(
    /passwordAttempted["']?\s*[:=]\s*["']?(-?\d+)?/i,
  );
  if (attemptMatch?.[1]) {
    if (attemptMatch[1] !== expectedAttempt) return null;
  } else if (
    !/password is a number between\s+\d+\s+and\s+\d+/i.test(text)
  ) {
    return null;
  }
  return parseDirection(text);
}

export function parseAccountsManagerFeedback(
  message: unknown,
  data: unknown,
  heartbleedLogs: readonly unknown[],
  expectedAttempt: string,
): AccountsManagerFeedback {
  const directFeedback = parseDirection(
    `${String(message ?? "")} ${String(data ?? "")}`,
  );
  if (directFeedback) return directFeedback;

  for (let index = heartbleedLogs.length - 1; index >= 0; index--) {
    const feedback = parseHeartbleedEntry(
      heartbleedLogs[index],
      expectedAttempt,
    );
    if (feedback) return feedback;
  }
  return null;
}
