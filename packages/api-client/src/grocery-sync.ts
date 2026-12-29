import type { SyncStorage } from "./record-sync";
export interface SharedItem {
  id: string;
  list_id: string;
  name: string;
  quantity: string;
  category: string;
  checked: boolean;
  checked_by: string | null;
  revision: number;
  deleted: boolean;
}
export interface SharedList {
  id: string;
  name: string;
  owner_id: string;
}
export interface GroceryOperation {
  id: string;
  list: string;
  item: string;
  action: "add" | "check" | "edit" | "delete";
  revision: number;
  data: Record<string, unknown>;
}
export interface GroceryState {
  outbox: GroceryOperation[];
  conflicts: { operation: GroceryOperation; item: SharedItem | null }[];
  lists: SharedList[];
  items: SharedItem[];
}
export interface GroceryTransport {
  pull(): Promise<{ lists: SharedList[]; items: SharedItem[] }>;
  apply(
    op: GroceryOperation,
  ): Promise<{ status: "ok" | "conflict"; item: SharedItem | null }>;
}
/** Durable item CAS queue. Immutable operation IDs survive a lost acknowledgement. */
export class GrocerySync {
  private loaded = false;
  private chain: Promise<unknown> = Promise.resolve();
  private value: GroceryState = {
    outbox: [],
    conflicts: [],
    lists: [],
    items: [],
  };
  private key: string;
  constructor(
    owner: string,
    private storage: SyncStorage,
    private transport: GroceryTransport,
    private changed: (state: GroceryState) => void,
  ) {
    this.key = "routine-shared-groceries:" + owner;
  }
  private serial<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.chain.then(fn, fn);
    this.chain = next.catch(() => {});
    return next;
  }
  private async save() {
    if (!this.loaded)
      throw Error(
        "Shared-list cache could not be loaded. Source data is preserved.",
      );
    await this.storage.setItem(this.key, JSON.stringify(this.value));
    this.changed(structured(this.value));
  }
  async load() {
    return this.serial(async () => {
      const raw = await this.storage.getItem(this.key);
      if (raw) {
        const v = JSON.parse(raw);
        if (
          !["outbox", "conflicts", "lists", "items"].every((k) =>
            Array.isArray(v[k]),
          )
        )
          throw Error("Shared grocery cache is invalid; source preserved.");
        this.value = v;
      }
      this.loaded = true;
      this.changed(structured(this.value));
    });
  }
  async queue(operation: GroceryOperation) {
    return this.serial(async () => {
      if (!this.loaded)
        throw Error("Load a valid shared-list cache before queuing changes.");
      this.value.outbox.push(operation);
      await this.save();
    });
  }
  async discard(id: string) {
    return this.serial(async () => {
      this.value.outbox = this.value.outbox.filter((o) => o.id !== id);
      await this.save();
    });
  }
  async flush() {
    return this.serial(async () => {
      if (!this.loaded)
        throw Error(
          "Shared-list cache could not be loaded. Source data is preserved.",
        );
      await this.save();
      while (this.value.outbox.length) {
        const op = this.value.outbox[0],
          result = await this.transport.apply(op);
        if (result.status === "conflict")
          this.value.conflicts.push({ operation: op, item: result.item });
        else if (result.item) {
          this.value.items = this.value.items.filter((x) => x.id !== op.item);
          this.value.items.push(result.item);
          this.value.outbox = this.value.outbox.map((x) =>
            x.item === op.item && x.id !== op.id
              ? { ...x, revision: result.item!.revision }
              : x,
          );
        }
        this.value.outbox = this.value.outbox.filter((x) => x.id !== op.id);
        await this.save();
      }
      const remote = await this.transport.pull();
      this.value = { ...this.value, ...remote };
      await this.save();
    });
  }
  async resolve(id: string, choice: "remote" | "local", newId: string) {
    return this.serial(async () => {
      const c = this.value.conflicts.find((c) => c.operation.id === id);
      if (!c) return;
      if (choice === "local") {
        if (!c.item || c.item.deleted)
          throw Error("The item was deleted. Add a new item deliberately.");
        this.value.outbox.push({
          ...c.operation,
          id: newId,
          revision: c.item.revision,
        });
      }
      this.value.conflicts = this.value.conflicts.filter(
        (c) => c.operation.id !== id,
      );
      await this.save();
    });
  }
}
function structured<T>(v: T): T {
  return JSON.parse(JSON.stringify(v));
}
