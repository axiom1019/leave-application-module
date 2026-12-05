/*
 * An in-memory stand-in for storage.service.ts, so database tests never write files or call Google
 * Drive. Like the GAS tests' deps.stored: keys are "<kind>-<n>-<name>".
 */
import type { FileKind, Storage } from '../modules/storage/storage.service';

export class MemoryStorage implements Storage {
  readonly stored = new Map<string, Buffer>();

  async save(kind: FileKind, name: string, bytes: Buffer): Promise<string> {
    const key = `${kind}-${this.stored.size + 1}-${name}`;
    this.stored.set(key, bytes);
    return key;
  }

  async read(key: string): Promise<Buffer | null> {
    return this.stored.get(key) ?? null;
  }
}

export const memoryStorage = new MemoryStorage();
