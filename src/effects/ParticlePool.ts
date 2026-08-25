export class ParticlePool<T> {
  private readonly items: T[] = [];
  private readonly free: T[] = [];
  private readonly inUse = new Set<T>();

  constructor(private readonly limit: number, factory: () => T, preallocate = limit) {
    const count = Math.min(limit, Math.max(0, preallocate));
    for (let index = 0; index < count; index += 1) {
      const item = factory();
      this.items.push(item);
      this.free.push(item);
    }
  }

  acquire(): T | null {
    const item = this.free.pop();
    if (!item) return null;
    this.inUse.add(item);
    return item;
  }

  release(item: T): void {
    if (!this.inUse.delete(item)) return;
    this.free.push(item);
  }

  releaseAll(): void {
    for (const item of this.inUse) this.free.push(item);
    this.inUse.clear();
  }

  get all(): readonly T[] { return this.items; }
  get activeCount(): number { return this.inUse.size; }
  get totalCount(): number { return this.items.length; }
  get capacity(): number { return this.limit; }
}
