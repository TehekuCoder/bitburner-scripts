function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function getLogFields(
  raw: unknown,
  expectedAttempt: string,
): { message: string; data: string } | null {
  let value = raw;
  if (typeof value === "string") {
    const text = value;
    try {
      value = JSON.parse(text);
    } catch {
      const dataMatch = text.match(/data["']?\s*[:=]\s*/i);
      const dataIndex = dataMatch?.index ?? -1;
      const attemptMarker = text.search(/passwordAttempted["']?\s*[:=]/i);
      const data =
        dataMatch && attemptMarker > dataIndex
          ? text.slice(dataIndex + dataMatch[0].length, attemptMarker).trim()
          : "";
      const attempted = text.match(
        /passwordAttempted["']?\s*[:=]\s*["']?([^"'\s,}]+)/i,
      )?.[1];
      if (
        attempted &&
        attempted !== expectedAttempt &&
        !/Logging in with passcode:|Note to self:\s*\d+\s+and\s+\d+\s+are important/i.test(text)
      ) return null;
      return { message: text, data };
    }
  }

  if (!isRecord(value)) return null;
  if (
    typeof value.passwordAttempted === "string" &&
    value.passwordAttempted !== expectedAttempt &&
    !/Logging in with passcode:|Note to self:\s*\d+\s+and\s+\d+\s+are important/i.test(
      `${String(value.message ?? "")} ${String(value.data ?? "")}`,
    )
  ) return null;

  return {
    message: typeof value.message === "string" ? value.message : "",
    data: typeof value.data === "string" ? value.data : "",
  };
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function matchesFormat(candidate: string, passwordFormat: string): boolean {
  switch (passwordFormat) {
    case "numeric":
      return /^\d+$/.test(candidate);
    case "alphabetic":
      return /^[A-Za-z]+$/.test(candidate);
    case "alphanumeric":
      return /^[A-Za-z0-9]+$/.test(candidate);
    default:
      return false;
  }
}

export function getOpenWebAccessPointCandidates(
  logs: unknown[],
  hostname: string,
  attemptedPassword: string,
  passwordLength: number,
  passwordFormat: string,
): string[] {
  if (!Number.isInteger(passwordLength) || passwordLength < 1) return [];

  const candidates = new Set<string>();
  const importantDigitsPattern =
    /Note to self:\s*(\d)\s+and\s+(\d)\s+are important/i;
  const hostPattern = new RegExp(
    `${escapeRegex(hostname)}:([A-Za-z0-9]+)`,
    "i",
  );
  const passcodePattern = /Logging in with passcode:\s*([A-Za-z0-9]+)/i;

  for (const raw of logs) {
    const fields = getLogFields(raw, attemptedPassword);
    if (!fields) continue;
    const text = `${fields.message} ${fields.data}`;
    const importantDigits = text.match(importantDigitsPattern);
    const requiredDigits = importantDigits
      ? [importantDigits[1], importantDigits[2]]
      : [];

    for (const text of [fields.message, fields.data]) {
      const hostMatch = text.match(hostPattern);
      const passcodeMatch = text.match(passcodePattern);
      for (const match of [hostMatch, passcodeMatch]) {
        const candidate = match?.[1];
        if (
          candidate &&
          candidate.length === passwordLength &&
          matchesFormat(candidate, passwordFormat)
        ) candidates.add(candidate);
      }

    }

    const relevantData = fields.data.replace(
      /\b\d+\s+is not important\b/gi,
      " ",
    );
    for (const run of relevantData.match(/[A-Za-z0-9]+/g) ?? []) {
      if (run.length < passwordLength) continue;
      for (let start = 0; start <= run.length - passwordLength; start++) {
        const candidate = run.slice(start, start + passwordLength);
        if (
          matchesFormat(candidate, passwordFormat) &&
          requiredDigits.every((digit) => candidate.includes(digit))
        ) candidates.add(candidate);
      }
    }
  }

  return [...candidates];
}
