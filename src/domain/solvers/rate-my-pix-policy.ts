const DIGITS = "0123456789";
const LETTERS = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

export function getRateMyPixAlphabet(passwordFormat: string): string | null {
  switch (passwordFormat) {
    case "numeric":
      return DIGITS;
    case "alphabetic":
      return LETTERS;
    case "alphanumeric":
      return DIGITS + LETTERS;
    default:
      return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function extractAttemptAndData(
  raw: unknown,
): { attempted: string; data: string } | null {
  let value = raw;
  if (typeof value === "string") {
    const text = value;
    try {
      value = JSON.parse(text);
    } catch {
      const attemptedMatch = text.match(
        /passwordAttempted["']?\s*[:=]\s*["']?([^"'\s,}]+?)(?=code["']?\s*[:=]|\s|,|}|$)/i,
      );
      const dataMatch = text.match(
        /data["']?\s*[:=]\s*["']?((?:🌶️)+\/\d+|0\/\d+)/i,
      );
      if (!attemptedMatch || !dataMatch) return null;
      return { attempted: attemptedMatch[1], data: dataMatch[1] };
    }
  }

  if (!isRecord(value)) return null;
  const nestedMessage = isRecord(value.message) ? value.message : value;
  const attempted = nestedMessage.passwordAttempted ?? value.passwordAttempted;
  const data = nestedMessage.data ?? value.data;
  if (typeof attempted !== "string" || typeof data !== "string") return null;
  return { attempted, data };
}

export function parseRateMyPixScore(
  logs: unknown[],
  attemptedPassword: string,
  passwordLength: number,
): number | null {
  for (const raw of logs) {
    const feedback = extractAttemptAndData(raw);
    if (!feedback || feedback.attempted !== attemptedPassword) continue;

    const match = feedback.data.match(/^(.+)\/(\d+)$/);
    if (!match || Number(match[2]) !== passwordLength) continue;

    if (match[1] === "0") return 0;
    if (!/^(?:🌶️)+$/u.test(match[1])) continue;
    return (match[1].match(/🌶️/gu) ?? []).length;
  }
  return null;
}
