import { IFinanceRepository } from './contracts/IFinanceRepository';

class FinanceServiceManager {
  private repository: IFinanceRepository | null = null;

  public setRepository(repo: IFinanceRepository) {
    this.repository = repo;
  }

  public getRepo(): IFinanceRepository {
    if (!this.repository) {
      throw new Error('FinanceRepository has not been initialized.');
    }
    return this.repository;
  }
}

export const FinanceService = new FinanceServiceManager();
