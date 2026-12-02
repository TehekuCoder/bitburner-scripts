export const BIG_MOOD_MODULI = [2, 7, 11, 13, 17, 19, 23, 29, 31] as const;

export function getBigMoodFeedback(
  password: number,
  modulus: number,
): number | null {
  if (
    !Number.isSafeInteger(password) ||
    password < 0 ||
    !Number.isSafeInteger(modulus) ||
    modulus < 1 ||
    modulus % 32 === 0
  ) return null;

  return (password % modulus) % (modulus % 32);
}

export function filterBigMoodCandidates(
  candidates: readonly number[],
  modulus: number,
  feedback: number,
): number[] {
  if (!Number.isSafeInteger(feedback) || feedback < 0) return [];
  return candidates.filter(
    (candidate) => getBigMoodFeedback(candidate, modulus) === feedback,
  );
}

export function parseBigMoodFeedback(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isSafeInteger(value) && value >= 0 && value < 32
      ? value
      : null;
  }
  if (typeof value === "string" && /^\d+$/.test(value.trim())) {
    const parsed = Number(value.trim());
    return Number.isSafeInteger(parsed) && parsed < 32 ? parsed : null;
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;

  const record = value as Record<string, unknown>;
  return parseBigMoodFeedback(record.data);
}

export function parseBigMoodHeartbleedFeedback(
  logs: readonly unknown[],
  expectedAttempt: string,
): number | null {
  for (let index = logs.length - 1; index >= 0; index--) {
    const raw = logs[index];
    if (typeof raw === "string") {
      try {
        const parsed: unknown = JSON.parse(raw);
        const fromObject = parseBigMoodLogObject(parsed, expectedAttempt);
        if (fromObject !== null) return fromObject;
      } catch {
        // Continue with the game's plain-text log format.
      }

      const attempt = raw.match(
        /passwordAttempted["']?\s*[:=]\s*["']?([^"'\s,}]*?)(?=code["']?\s*[:=]|\s|,|}|$)/i,
      )?.[1];
      if (attempt !== expectedAttempt) continue;
      const data = raw.match(/data["']?\s*[:=]\s*["']?(\d+)/i)?.[1];
      const feedback = parseBigMoodFeedback(data);
      if (feedback !== null) return feedback;
      continue;
    }

    const feedback = parseBigMoodLogObject(raw, expectedAttempt);
    if (feedback !== null) return feedback;
  }
  return null;
}

function parseBigMoodLogObject(
  value: unknown,
  expectedAttempt: string,
): number | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const attempted = record.passwordAttempted;
  if (String(attempted ?? "") !== expectedAttempt) return null;
  return parseBigMoodFeedback(record.data);
}
