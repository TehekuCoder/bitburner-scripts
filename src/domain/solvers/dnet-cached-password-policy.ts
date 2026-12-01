import type { ServerAuthDetails } from "/shared/types/network.js";
import { decodeOctantVoxelData } from "./octant-voxel-policy.js";
import { isValidPr0verFl0Payload } from "./pr0verfl0-policy.js";
import { isValidRateMyPixCandidate } from "./rate-my-pix-policy.js";
import {
  decodeRomanNumeral,
  parseRomanPasswordRange,
  resolveBellaCuoreData,
} from "./roman-policy.js";

type CachedPasswordDetails = Pick<
  ServerAuthDetails,
  "modelId" | "passwordHint" | "data" | "passwordLength" | "passwordFormat"
>;

export function isValidDnetCachedPassword(
  password: string,
  details: CachedPasswordDetails,
): boolean {
  const modelId = details.modelId.toLowerCase().replace(/[^a-z0-9]/g, "");
  const hasExpectedLength = password.length === details.passwordLength;

  if (modelId.includes("ratemypix")) {
    return isValidRateMyPixCandidate(
      password,
      details.passwordFormat,
      details.passwordLength,
    );
  }
  if (modelId.includes("pr0verfl0")) {
    return isValidPr0verFl0Payload(password, details.passwordLength);
  }
  if (modelId.includes("bellacuore") || modelId === "roman") {
    if (!hasExpectedLength) return false;
    const data = resolveBellaCuoreData(details.data, details.passwordHint);
    if (!data) return false;

    const directValue = decodeRomanNumeral(data);
    if (directValue !== null) return password === String(directValue);

    const range = parseRomanPasswordRange(data);
    return Boolean(
      range &&
        /^\d+$/.test(password) &&
        Number(password) >= range.minimum &&
        Number(password) <= range.maximum,
    );
  }
  if (modelId.includes("octantvoxel")) {
    const value = decodeOctantVoxelData(details.data);
    return Boolean(
      hasExpectedLength &&
        value !== null &&
        password === String(value),
    );
  }
  if (modelId.includes("kingofthehill")) {
    return (
      details.passwordFormat === "numeric" &&
      hasExpectedLength &&
      /^\d+$/.test(password)
    );
  }

  return true;
}
