import { PATHS } from "/infrastructure/runtime/paths.js";

export const DNET_SOLVER_FILES = [
  PATHS.domain.tasks.dnetSolver,
  PATHS.domain.tasks.dnetSolverWorker,
  PATHS.domain.tasks.dnetSolverWorkerPolicy,
  ...Object.values(PATHS.domain.tasks.dnetSolverWorkers),
  PATHS.services.daemons.dnetRelay,
  ...Object.values(PATHS.domain.solvers),
  PATHS.infrastructure.logging.loggerClient,
  PATHS.infrastructure.logging.loggerClientPolicy,
  PATHS.infrastructure.runtime.dnetState,
  PATHS.infrastructure.runtime.dnetMutationState,
  PATHS.infrastructure.runtime.dnetPerformance,
  PATHS.infrastructure.runtime.system,
  PATHS.shared.constants.darknet,
  PATHS.shared.constants.colors,
  PATHS.shared.constants.logger,
  PATHS.shared.types.logger,
  PATHS.shared.types.network,
] as const;

export const DNET_CRAWLER_FILES = [
  PATHS.services.daemons.crawler,
  PATHS.domain.tasks.dnetCrawlerPolicy,
  PATHS.domain.tasks.dnetStasisLink,
  PATHS.infrastructure.runtime.paths,
  PATHS.shared.constants.payloads,
  ...DNET_SOLVER_FILES,
] as const;

export const PAYLOADS = {
  hgw: [
    PATHS.services.payloads.hack,
    PATHS.services.payloads.grow,
    PATHS.services.payloads.weaken,
    PATHS.services.payloads.share,
  ],
  darknet: [
    // Daemons & Tasks
    PATHS.services.daemons.crawler,
    PATHS.domain.tasks.dnetCrawlerPolicy,
    PATHS.domain.tasks.dnetSolver,
    PATHS.domain.tasks.loot,
    PATHS.domain.tasks.phish,

    // Utilities & Logging
    PATHS.domain.hacking.provision,
    PATHS.infrastructure.logging.loggerClient,
    PATHS.shared.constants.logger,
    PATHS.shared.types.logger,

    // Runtime & Constants
    PATHS.shared.constants.darknet,
    PATHS.shared.constants.payloads,
    PATHS.shared.constants.colors,
    PATHS.infrastructure.runtime.paths,
    PATHS.infrastructure.runtime.system,
    PATHS.infrastructure.runtime.dnetState,


    // Alle Solver-Dateien einzeln entpacken!
    ...Object.values(PATHS.domain.solvers),
  ],
} as const;