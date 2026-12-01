interface DeskMemoHintDetails {
  passwordHint: string;
  data: string;
  passwordLength: number;
}

export function getDeskMemoCandidates(
  details: DeskMemoHintDetails,
): string[] {
  const hints = [details.passwordHint, details.data]
    .map((hint) => hint.trim())
    .filter(Boolean);
  const candidates = [...hints];

  for (const hint of hints) {
    const allDigits = hint.replace(/\D/g, "");
    if (allDigits) candidates.push(allDigits);

    candidates.push(...(hint.match(/\d+/g) ?? []));
    candidates.push(...(hint.match(/\b\w+\b/g) ?? []));
  }

  const uniqueCandidates = [...new Set(candidates)];
  if (details.passwordLength > 0) {
    uniqueCandidates.sort(
      (a, b) =>
        Number(b.length === details.passwordLength) -
        Number(a.length === details.passwordLength),
    );
  }

  return uniqueCandidates;
}
