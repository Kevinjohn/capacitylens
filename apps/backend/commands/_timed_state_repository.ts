import { StateRepositoryService } from '#services/state_repository_service'

/** Records the time spent reading company state for a planning benchmark. */
export default class TimedStateRepository extends StateRepositoryService {
  #phases: { readState: number }

  constructor(phases: { readState: number }) {
    super()
    this.#phases = phases
  }

  async #time<T>(read: Promise<T>) {
    const started = performance.now()
    try {
      return await read
    } finally {
      this.#phases.readState += performance.now() - started
    }
  }

  readStateWithClient(...options: Parameters<StateRepositoryService['readStateWithClient']>) {
    return this.#time(super.readStateWithClient(...options))
  }

  readMutationStateWithClient(
    ...options: Parameters<StateRepositoryService['readMutationStateWithClient']>
  ) {
    return this.#time(super.readMutationStateWithClient(...options))
  }
}
