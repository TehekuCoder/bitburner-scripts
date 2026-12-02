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

export function isValidRateMyPixCandidate(
  candidate: string,
  passwordFormat: string,
  passwordLength: number,
): boolean {
  const alphabet = getRateMyPixAlphabet(passwordFormat);
  return Boolean(
    alphabet &&
      Number.isSafeInteger(passwordLength) &&
      candidate.length === passwordLength &&
      [...candidate].every((character) => alphabet.includes(character)),
  );
}

export async function recoverPasswordByPositionScore(
  alphabet: string,
  passwordLength: number,
  getScore: (guess: string) => Promise<number | null>,
): Promise<string | null> {
  if (!alphabet || !Number.isSafeInteger(passwordLength) || passwordLength < 1) {
    return null;
  }
  const baseline = alphabet[0].repeat(passwordLength);
  let score = await getScore(baseline);
  if (score === null) return null;
  if (score === passwordLength) return baseline;

  const password = baseline.split("");
  for (let position = 0; position < passwordLength; position++) {
    const currentScore: number = score;
    let resolved = false;

    for (const character of alphabet) {
      if (character === password[position]) continue;

      const guess =
        `${password.slice(0, position).join("")}${character}` +
        password.slice(position + 1).join("");
      const candidateScore = await getScore(guess);
      if (candidateScore === null) return null;
      if (candidateScore === passwordLength) return guess;

      if (candidateScore === currentScore + 1) {
        password[position] = character;
        score = candidateScore;
        resolved = true;
        break;
      }
      if (candidateScore === currentScore - 1) {
        resolved = true;
        break;
      }
    }

    if (!resolved) return null;
  }

  return score === passwordLength ? password.join("") : null;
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
        /passwordAttempted["']?\s*[:=]\s*["']?([^"'\s,}]*?)(?=code["']?\s*[:=]|\s|,|}|$)/i,
      );
      const dataMatch = text.match(
        /data["']?\s*[:=]\s*["']?((?:🌶️)+\/\d+|0\/\d+)/i,
      );
      if (!dataMatch) return null;
      return { attempted: attemptedMatch?.[1] ?? "", data: dataMatch[1] };
    }
  }

  if (!isRecord(value)) return null;
  const nestedMessage = isRecord(value.message) ? value.message : value;
  const attempted = nestedMessage.passwordAttempted ?? value.passwordAttempted;
  const data = nestedMessage.data ?? value.data;
  if (
    (attempted !== undefined &&
      attempted !== null &&
      typeof attempted !== "string" &&
      typeof attempted !== "number") ||
    typeof data !== "string"
  ) return null;
  return { attempted: attempted == null ? "" : String(attempted), data };
}

export function parseRateMyPixScore(
  logs: unknown[],
  attemptedPassword: string,
  passwordLength: number,
): number | null {
  for (let index = logs.length - 1; index >= 0; index--) {
    const raw = logs[index];
    const feedback = extractAttemptAndData(raw);
    if (
      !feedback ||
      (feedback.attempted !== "" &&
        feedback.attempted !== attemptedPassword)
    ) continue;

    const match = feedback.data.match(/^(.+)\/(\d+)$/);
    if (!match || Number(match[2]) !== passwordLength) continue;

    if (match[1] === "0") return 0;
    if (!/^(?:🌶️)+$/u.test(match[1])) continue;
    return (match[1].match(/🌶️/gu) ?? []).length;
  }
  return null;
}
