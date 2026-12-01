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
];

export function getDnetModelPasswordCandidates(modelId: string): string[] {
  const normalizedModelId = modelId.toLowerCase().replace(/[^a-z0-9]/g, "");
  const model = MODEL_PASSWORD_CANDIDATES.find(({ modelIds }) =>
    modelIds.includes(normalizedModelId),
  );
  return model ? [...model.candidates] : [];
}
