import {
  flattenWorkspace,
  assembleWorkspace,
  diffWorkspace,
  sameValue,
  type State,
  type SyncMetadata,
  type SyncRow,
  type SyncOperation,
} from "@routine/core";
export interface SyncStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}
export interface SyncTransport {
  pull(): Promise<SyncRow[]>;
  initialize(records: Record<string, unknown>): Promise<void>;
  apply(
    operation: SyncOperation,
  ): Promise<{ status: "ok" | "conflict"; row: SyncRow }>;
}
export class RecordSync {
  private chain: Promise<unknown> = Promise.resolve();
  private metadata: SyncMetadata;
  private key: string;
  constructor(
    private owner: string,
    private storage: SyncStorage,
    private transport: SyncTransport,
    private makeId: () => string,
    private changed: (state: State) => void,
    private status: (meta: SyncMetadata) => void,
  ) {
    this.key = "routine-sync:" + owner;
    this.metadata = {
      owner,
      observed: {},
      remote: {},
      outbox: [],
      conflicts: [],
      log: [],
      enabled: false,
    };
  }
  private serial<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.chain.then(fn);
    this.chain = next.catch(() => {});
    return next;
  }
  private async persist(message?: string) {
    if (message)
      this.metadata.log = [
        { at: new Date().toISOString(), message },
        ...this.metadata.log,
      ].slice(0, 100);
    await this.storage.setItem(this.key, JSON.stringify(this.metadata));
    this.status(structured(this.metadata));
  }
  async load() {
    const raw = await this.storage.getItem(this.key);
    if (raw) {
      const data = JSON.parse(raw) as SyncMetadata;
      if (data.owner !== this.owner) throw Error("Sync account mismatch.");
      this.metadata = data;
    }
    this.status(structured(this.metadata));
    return this.metadata.enabled;
  }
  async connect(local: State, useRemote: boolean) {
    return this.serial(async () => {
      let rows = await this.transport.pull();
      if (rows.length && !useRemote)
        throw Error(
          "Cloud records exist. Export this device, then choose Load cloud to connect.",
        );
      if (!rows.length) {
        await this.transport.initialize(flattenWorkspace(local));
        rows = await this.transport.pull();
      }
      const remote = Object.fromEntries(rows.map((r) => [r.key, r]));
      this.metadata = {
        owner: this.owner,
        remote,
        observed: flattenWorkspace(assembleWorkspace(remote)),
        outbox: [],
        conflicts: [],
        log: [],
        enabled: true,
      };
      this.changed(assembleWorkspace(remote));
      await this.persist("Record sync enabled.");
    });
  }
  async observe(state: State) {
    return this.serial(async () => {
      if (!this.metadata.enabled) return;
      const flat = flattenWorkspace(state),
        ops = diffWorkspace(
          this.metadata.observed,
          flat,
          this.metadata.remote,
          this.makeId,
        );
      for (const op of ops) {
        this.metadata.outbox = this.metadata.outbox.filter(
          (o) => o.key !== op.key,
        );
        this.metadata.conflicts = this.metadata.conflicts.filter(
          (c) => c.operation.key !== op.key,
        );
        this.metadata.outbox.push(op);
      }
      this.metadata.observed = flat;
      if (ops.length)
        await this.persist(
          `${ops.length} local change${ops.length === 1 ? "" : "s"} queued.`,
        );
    });
  }
  async flush() {
    return this.serial(async () => {
      if (!this.metadata.enabled) return;
      let received = false;
      for (const row of await this.transport.pull()) {
        const known = this.metadata.remote[row.key];
        if (known && known.revision >= row.revision) continue;
        if (
          this.metadata.outbox.some((o) => o.key === row.key) ||
          this.metadata.conflicts.some((c) => c.operation.key === row.key)
        )
          continue;
        this.metadata.remote[row.key] = row;
        received = true;
      }
      if (received) {
        const combined = this.combined();
        const state = assembleWorkspace(combined);
        this.metadata.observed = flattenWorkspace(state);
        this.changed(state);
      }
      while (this.metadata.outbox.length) {
        const op = this.metadata.outbox[0];
        const result = await this.transport.apply(op);
        this.metadata.remote[op.key] = result.row;
        this.metadata.outbox.shift();
        if (
          result.status === "conflict" &&
          op.key.startsWith("order/") &&
          Array.isArray(op.value) &&
          Array.isArray(result.row.value)
        ) {
          const merged = Array.from(
            new Set([...op.value, ...result.row.value]),
          );
          this.metadata.outbox.push({
            ...op,
            id: this.makeId(),
            value: merged,
            expectedRevision: result.row.revision,
          });
          await this.persist("Merged concurrent ordering changes.");
          continue;
        }
        if (result.status === "conflict") {
          this.metadata.conflicts.push({ operation: op, remote: result.row });
          await this.persist(
            "Conflict: " + op.key + ". Both versions preserved.",
          );
        } else await this.persist("Synced " + op.key);
      }
      await this.persist(received ? "Cloud changes received." : undefined);
    });
  }
  private combined() {
    const combined = { ...this.metadata.remote };
    for (const op of [
      ...this.metadata.conflicts.map((c) => c.operation),
      ...this.metadata.outbox,
    ])
      combined[op.key] = {
        key: op.key,
        value: op.value,
        revision: op.expectedRevision,
        change_seq: 0,
      };
    return combined;
  }
  async resolve(key: string, choice: "local" | "remote") {
    return this.serial(async () => {
      const conflict = this.metadata.conflicts.find(
        (c) => c.operation.key === key,
      );
      if (!conflict) return;
      this.metadata.conflicts = this.metadata.conflicts.filter(
        (c) => c.operation.key !== key,
      );
      if (choice === "local")
        this.metadata.outbox.push({
          ...conflict.operation,
          id: this.makeId(),
          expectedRevision: conflict.remote.revision,
        });
      else {
        const state = assembleWorkspace(this.combined());
        this.metadata.observed = flattenWorkspace(state);
        this.changed(state);
      }
      await this.persist("Conflict resolved using " + choice + " version.");
    });
  }
  async pause() {
    return this.serial(async () => {
      this.metadata.enabled = false;
      await this.persist("Automatic record sync paused.");
    });
  }
}
function structured<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}
