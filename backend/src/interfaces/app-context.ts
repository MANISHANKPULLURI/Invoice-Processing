import type { JobQueues } from './job-queues';
import type { SeedRepositories } from './seed';

export interface AppContext {
  repos: SeedRepositories;
  queues: JobQueues;
}
