import { IFinanceRepository } from './contracts/IFinanceRepository';
import { ApiFinanceRepository } from './ApiFinanceRepository';

class FinanceServiceManager {
  private repository: IFinanceRepository;

  constructor(repo?: IFinanceRepository) {
    // Phase 1 v1.0: Server-authoritative PostgreSQL repository via Go API
    this.repository = repo || new ApiFinanceRepository();
  }

  public setRepository(repo: IFinanceRepository) {
    this.repository = repo;
  }

  public getRepo(): IFinanceRepository {
    return this.repository;
  }
}

export const FinanceService = new FinanceServiceManager();
