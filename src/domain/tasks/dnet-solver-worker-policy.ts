const WORKER_DIRECTORY = "domain/tasks/dnet-solver-workers";

const MODEL_WORKERS: Record<string, string> = {
  accountsmanager: "accountsmanager",
  anagram: "anagram",
  octantvoxel: "octantvoxel",
  cloudblare: "cloudblare",
  cloudblaretm: "cloudblare",
  deepgreen: "deepgreen",
  deskmemo: "deskmemo",
  factorios: "factorios",
  freshinstall: "freshinstall",
  laika4: "laika4",
  nil: "nil",
  openwebaccesspoint: "openwebaccesspoint",
  pr0verfl0: "pr0verfl0",
  bellacuore: "roman",
  roman: "roman",
  zerologon: "zerologon",
  php54: "php54",
  kingofthehill: "kingofthehill",
  ratemypixauth: "ratemypixauth",
  mathml: "mathml",
  eurozone: "eurozone",
  bigmood: "bigmood",
};

function normalizeModelId(modelId: string): string {
  return modelId.toLowerCase().replace(/[^a-z0-9]/g, "").trim();
}

export function getDnetModelSolverWorkerPath(modelId: string): string | null {
  const normalized = normalizeModelId(modelId);
  const exactWorker = MODEL_WORKERS[normalized];
  if (exactWorker) return `${WORKER_DIRECTORY}/${exactWorker}.js`;

  const matchedModel = Object.keys(MODEL_WORKERS)
    .filter((model) => normalized.includes(model))
    .sort((left, right) => right.length - left.length)[0];
  if (!matchedModel) return null;

  return `${WORKER_DIRECTORY}/${MODEL_WORKERS[matchedModel]}.js`;
}

export function getDnetModelSolverWorkerPaths(): string[] {
  return [...new Set(Object.values(MODEL_WORKERS))].map(
    (worker) => `${WORKER_DIRECTORY}/${worker}.js`,
  );
}
