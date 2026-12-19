/** Credit ledger abstraction. The in-memory store is per server instance; a Supabase-backed store replaces it once accounts exist. */
export interface UsageStore {
  used(identity: string, window: string): Promise<number>;
  add(identity: string, window: string, credits: number): Promise<number>;
}

export class MemoryUsageStore implements UsageStore {
  private m = new Map<string, number>();
  async used(identity: string, window: string) {
    return this.m.get(`${identity}|${window}`) ?? 0;
  }
  async add(identity: string, window: string, credits: number) {
    const k = `${identity}|${window}`;
    const v = (this.m.get(k) ?? 0) + credits;
    this.m.set(k, v);
    if (this.m.size > 20000) for (const key of this.m.keys()) if (!key.endsWith(`|${window}`)) this.m.delete(key);
    return v;
  }
  reset() {
    this.m.clear();
  }
}

let store: UsageStore = new MemoryUsageStore();
export const getUsageStore = () => store;
export const setUsageStore = (s: UsageStore) => (store = s);

/** UTC-day window key and the moment it resets. */
export function usageWindow(now = new Date()): { key: string; resetsAt: string } {
  const key = now.toISOString().slice(0, 10);
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
  return { key, resetsAt: next.toISOString() };
}
