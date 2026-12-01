export function decodeRomanNumeral(value: string): number | null {
  const roman = value.trim().toUpperCase();
  if (roman === "NULLA") return 0;
  if (!roman || !/^[IVXLCDM]+$/.test(roman)) return null;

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

export function resolveBellaCuoreData(
  data: string,
  passwordHint: string,
): string | null {
  const rawData = data.trim();
  const quotedData = extractQuotedRomanNumerals(rawData).join(",");
  const quotedHint = extractQuotedRomanNumerals(passwordHint).join(",");
  const candidates = [rawData, quotedData, quotedHint];

  return (
    candidates.find(
      (candidate) =>
        decodeRomanNumeral(candidate) !== null ||
        parseRomanPasswordRange(candidate) !== null,
    ) ?? null
  );
}

function extractQuotedRomanNumerals(value: string): string[] {
  return Array.from(
    value.matchAll(/['"]\s*([IVXLCDM]+|NULLA)\s*['"]/gi),
    (match) => match[1].toUpperCase(),
  );
}

export function parseRomanPasswordRange(
  data: string,
): { minimum: number; maximum: number } | null {
  const values = data.split(",");
  if (values.length !== 2) return null;

  const minimum = decodeRomanNumeral(values[0]);
  const maximum = decodeRomanNumeral(values[1]);
  if (minimum === null || maximum === null || minimum > maximum) return null;
  return { minimum, maximum };
}

export function parseRomanFeedback(
  logs: unknown[],
  expectedAttempt: string,
): "too-high" | "too-low" | null {
  for (const raw of logs) {
    let entry: unknown = raw;
    if (typeof raw === "string") {
      try {
        entry = JSON.parse(raw);
      } catch {
        const attempted = raw.match(
          /passwordAttempted["']?\s*[:=]\s*["']?(-?\d+)/i,
        );
        if (attempted?.[1] !== expectedAttempt) continue;
        const plainFeedback = raw.match(/ALTUS NIMIS|PARUM BREVIS/i)?.[0];
        if (plainFeedback) {
          return /ALTUS NIMIS/i.test(plainFeedback) ? "too-high" : "too-low";
        }
        continue;
      }
    }

    if (!entry || typeof entry !== "object") continue;
    const record = entry as Record<string, unknown>;
    if (String(record.passwordAttempted) !== expectedAttempt) continue;

    const feedback = `${String(record.message ?? "")} ${String(record.data ?? "")}`;
    if (/ALTUS NIMIS/i.test(feedback)) return "too-high";
    if (/PARUM BREVIS/i.test(feedback)) return "too-low";
  }
  return null;
}
