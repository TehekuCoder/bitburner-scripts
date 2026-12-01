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
    /between\s+(\d+)\s+and\s+(\d+)/i,
  );
  if (!rangeMatch) return null;

  const hintMinimum = Number(rangeMatch[1]);
  const hintMaximum = Number(rangeMatch[2]);
  if (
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
  if (/\b(?:higher|greater|above)(?=$|\W|passwordAttempted)/i.test(value)) {
    return "higher";
  }
  if (/\b(?:lower|smaller|below)(?=$|\W|passwordAttempted)/i.test(value)) {
    return "lower";
  }
  return null;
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
