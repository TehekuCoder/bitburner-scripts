function parseToken(value: unknown): boolean | null {
  const token = String(value).trim().toLowerCase();
  if (["yes", "true", "1"].includes(token)) return true;
  if (["yesn't", "no", "false", "0"].includes(token)) return false;
  return null;
}

export function parseNILFeedback(
  value: unknown,
  passwordLength: number,
): boolean[] | null {
  if (!Number.isSafeInteger(passwordLength) || passwordLength < 1) return null;

  const tokens = Array.isArray(value)
    ? value
    : typeof value === "string"
      ? value.split(",")
      : [];
  if (tokens.length !== passwordLength) return null;

  const feedback = tokens.map(parseToken);
  if (feedback.some((item) => item === null)) return null;
  return feedback.map((item) => item === true);
}

function getHeartbleedFields(
  raw: unknown,
): { attempted: string | null; data: unknown } | null {
  let value = raw;
  if (typeof raw === "string") {
    try {
      value = JSON.parse(raw);
    } catch {
      const dataMatch = raw.match(/data["']?\s*[:=]\s*/i);
      if (!dataMatch) return null;
      const attemptMatch = raw.match(
        /passwordAttempted["']?\s*[:=]\s*["']?(\d+)?/i,
      );
      const attemptMarker = raw.search(/passwordAttempted["']?\s*[:=]/i);
      const dataStart = dataMatch.index! + dataMatch[0].length;
      const dataEnd = attemptMarker >= dataStart ? attemptMarker : raw.length;
      return {
        attempted: attemptMarker < 0 ? null : attemptMatch?.[1] ?? "",
        data: raw.slice(dataStart, dataEnd).trim(),
      };
    }
  }

  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const attempt = record.passwordAttempted;
  return {
    attempted:
      attempt === undefined || attempt === null
        ? null
        : String(attempt),
    data: record.data,
  };
}

export function parseNILHeartbleedFeedback(
  logs: readonly unknown[],
  expectedAttempt: string,
  passwordLength: number,
): boolean[] | null {
  for (let index = logs.length - 1; index >= 0; index--) {
    const fields = getHeartbleedFields(logs[index]);
    if (!fields) continue;
    if (
      fields.attempted !== null &&
      fields.attempted !== "" &&
      fields.attempted !== expectedAttempt
    ) continue;

    const feedback = parseNILFeedback(fields.data, passwordLength);
    if (feedback) return feedback;
  }
  return null;
}
