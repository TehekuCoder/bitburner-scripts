import type { ServerAuthDetails } from "/shared/types/network.js";

type HintDetails = Pick<
  ServerAuthDetails,
  "modelId" | "passwordHint" | "data" | "passwordLength" | "passwordFormat"
>;

function getUniquePermutations(value: string): string[] {
  const results = new Set<string>();

  function permute(prefix: string, remaining: string): void {
    if (remaining.length === 0) {
      results.add(prefix);
      return;
    }

    const used = new Set<string>();
    for (let index = 0; index < remaining.length; index++) {
      const digit = remaining[index];
      if (used.has(digit)) continue;
      used.add(digit);
      permute(
        prefix + digit,
        remaining.slice(0, index) + remaining.slice(index + 1),
      );
    }
  }

  permute("", value);
  return [...results];
}

export function getDnetHintCandidates(details: HintDetails): string[] {
  const modelId = details.modelId.toLowerCase().replace(/[^a-z0-9]/g, "");

  if (details.passwordFormat !== "numeric") return [];

  if (modelId.includes("cloudblare")) {
    const digits = details.data.replace(/\D/g, "");
    return digits.length === details.passwordLength ? [digits] : [];
  }

  if (modelId.includes("php54")) {
    const data = details.data.trim();
    return /^\d+$/.test(data) &&
      data.length === details.passwordLength &&
      data.length <= 8
      ? getUniquePermutations(data)
      : [];
  }

  return [];
}
