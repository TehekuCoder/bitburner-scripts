const MODEL_PASSWORD_CANDIDATES: Array<{
  modelIds: readonly string[];
  candidates: readonly string[];
}> = [
  {
    modelIds: ["freshinstall", "freshinstall10"],
    candidates: ["admin", "password", "0000", "12345"],
  },
  { modelIds: ["laika4"], candidates: ["fido", "spot", "rover", "max"] },
  { modelIds: ["zerologon"], candidates: [""] },
  {
    modelIds: ["eurozone"],
    candidates: [
      "Austria",
      "Belgium",
      "Bulgaria",
      "Croatia",
      "Cyprus",
      "Czechia",
      "Denmark",
      "Estonia",
      "Finland",
      "France",
      "Germany",
      "Greece",
      "Hungary",
      "Ireland",
      "Italy",
      "Latvia",
      "Lithuania",
      "Luxembourg",
      "Malta",
      "Netherlands",
      "Poland",
      "Portugal",
      "Romania",
      "Slovakia",
      "Slovenia",
      "Spain",
      "Sweden",
    ],
  },
];

export function getDnetModelPasswordCandidates(
  modelId: string,
  passwordLength?: number,
): string[] {
  const normalizedModelId = modelId.toLowerCase().replace(/[^a-z0-9]/g, "");
  const model = MODEL_PASSWORD_CANDIDATES.find(({ modelIds }) =>
    modelIds.includes(normalizedModelId),
  );
  if (!model) return [];

  const candidates = [...model.candidates];
  if (
    normalizedModelId === "eurozone" &&
    passwordLength !== undefined &&
    Number.isSafeInteger(passwordLength) &&
    passwordLength >= 0
  ) {
    return candidates.filter((candidate) => candidate.length === passwordLength);
  }
  return candidates;
}
