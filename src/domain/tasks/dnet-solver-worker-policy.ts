const WORKER_DIRECTORY = "domain/tasks/dnet-solver-workers";

const MODEL_WORKERS: Record<string, string> = {
  accountmanager: "accountsmanager",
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
  primetime2: "primetime2",
  ordoxenos: "ordoxenos",
  "110100100": "binary110100100",
};

const HEARTBLEED_WORKERS = new Set([
  "accountsmanager",
  "bigmood",
  "deepgreen",
  "factorios",
  "kingofthehill",
  "nil",
  "openwebaccesspoint",
  "ratemypixauth",
  "roman",
]);

const AUTO_SOLVER_MODELS = new Set([
  ...Object.keys(MODEL_WORKERS),
  "accountmanager42",
  "deskmemo31",
  "eurozonefree",
  "freshinstall10",
]);

function normalizeModelId(modelId: string): string {
  return modelId.toLowerCase().replace(/[^a-z0-9]/g, "").trim();
}

export function isDnetAutoSolverAllowed(modelId: string): boolean {
  const normalized = normalizeModelId(modelId);
  return (
    AUTO_SOLVER_MODELS.has(normalized) &&
    !isDnetModelSolverSkipped(normalized) &&
    getDnetModelSolverWorkerPath(normalized) !== null
  );
}

export function isDnetModelSolverSkipped(modelId: string): boolean {
  const workerPath = getDnetModelSolverWorkerPath(modelId);
  if (workerPath === null) return false;
  const workerName = workerPath.slice(WORKER_DIRECTORY.length + 1, -3);
  return HEARTBLEED_WORKERS.has(workerName);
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
