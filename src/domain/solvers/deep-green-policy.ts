function parseCount(value: unknown, passwordLength: number): number | null {
  if (typeof value === "number") {
    return Number.isSafeInteger(value) &&
      value >= 0 &&
      value <= passwordLength
      ? value
      : null;
  }
  if (typeof value !== "string") return null;

  const match = value.trim().match(/^(\d+)(?:\s*\/\s*(\d+))?$/);
  if (!match || (match[2] && Number(match[2]) !== passwordLength)) return null;
  const count = Number(match[1]);
  return Number.isSafeInteger(count) && count <= passwordLength ? count : null;
}

export function parseDeepGreenFeedback(
  value: unknown,
  passwordLength: number,
): number | null {
  return parseCount(value, passwordLength);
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

export function parseDeepGreenHeartbleedFeedback(
  logs: readonly unknown[],
  expectedAttempt: string,
  passwordLength: number,
): number | null {
  for (let index = logs.length - 1; index >= 0; index--) {
    const fields = getHeartbleedFields(logs[index]);
    if (!fields) continue;
    if (
      fields.attempted !== null &&
      fields.attempted !== "" &&
      fields.attempted !== expectedAttempt
    ) continue;

    const count = parseDeepGreenFeedback(fields.data, passwordLength);
    if (count !== null) return count;
  }
  return null;
}
