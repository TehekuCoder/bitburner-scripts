import type { ServerAuthDetails } from "/shared/types/network.js";

type HintDetails = Pick<
  ServerAuthDetails,
  "modelId" | "passwordHint" | "data" | "passwordLength" | "passwordFormat"
>;

export function getDnetHintCandidates(details: HintDetails): string[] {
  const modelId = details.modelId.toLowerCase().replace(/[^a-z0-9]/g, "");

  if (details.passwordFormat !== "numeric") return [];

  if (modelId.includes("cloudblare")) {
    const digits = details.data.replace(/\D/g, "");
    return digits.length === details.passwordLength ? [digits] : [];
  }

  if (modelId.includes("php54")) {
    const data = details.data.trim();
    return /^\d+$/.test(data) && data.length === details.passwordLength
      ? [data]
      : [];
  }

  return [];
}
