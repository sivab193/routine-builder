"use client";
import { useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { parseWorkspace, type Workspace } from "@routine/core";
import { Cloud, Download, Upload, RefreshCw } from "lucide-react";
export default function CloudBackup({
  backend,
  state,
  onRestore,
  notify,
}: {
  backend: SupabaseClient | null;
  state: unknown;
  onRestore: (s: Workspace) => void;
  notify: (s: string) => void;
}) {
  const [busy, setBusy] = useState(false),
    [revision, setRevision] = useState<number | null>(null);
  async function sync(direction: "load" | "save") {
    if (!backend) {
      notify("Configure Supabase and sign in to use private cloud backups.");
      return;
    }
    setBusy(true);
    try {
      const {
        data: { user },
      } = await backend.auth.getUser();
      if (!user) throw Error("Sign in from your profile first.");
      const { data, error } = await backend
        .from("workspaces")
        .select("payload,revision,updated_at")
        .eq("owner_id", user.id)
        .maybeSingle();
      if (error) throw error;
      if (direction === "load") {
        if (!data) throw Error("No cloud backup yet. Save this device first.");
        const parsed = parseWorkspace(data.payload);
        if (
          confirm(
            `Restore the cloud workspace saved ${new Date(data.updated_at).toLocaleString()}? Export your local data first if you want to keep both.`,
          )
        ) {
          onRestore(parsed);
          setRevision(data.revision);
          notify("Cloud workspace restored.");
        }
      } else {
        if (data && revision === null) {
          setRevision(data.revision);
          throw Error(
            "A cloud workspace exists. Restore it first, or click Save again to explicitly replace it with this device.",
          );
        }
        if (data && data.revision !== revision)
          throw Error(
            "Another device updated your workspace. Export local changes, then restore the cloud version.",
          );
        if (
          data &&
          !confirm(
            "Replace your private cloud backup with this device’s current data?",
          )
        )
          return;
        const parsed = parseWorkspace(state);
        let device = localStorage.getItem("routine-device");
        if (!device) {
          device = crypto.randomUUID();
          localStorage.setItem("routine-device", device);
        }
        const result = await backend.rpc("save_workspace", {
          data: parsed,
          expected_revision: data?.revision ?? 0,
          device,
        });
        if (result.error) throw result.error;
        setRevision(result.data);
        notify("Private cloud backup saved.");
      }
    } catch (error) {
      notify(
        error instanceof Error
          ? error.message
          : ((error as { message?: string })?.message ??
              "Cloud backup failed. Your local data is safe."),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="cloud-backup">
      <div>
        <Cloud size={19} />
        <span>
          Private cloud backup
          <small>
            Manual sync. Your full workspace stays owner-only, even when modules
            are shared.
          </small>
        </span>
      </div>
      <div className="button-row">
        <button
          className="button secondary"
          disabled={busy}
          onClick={() => sync("save")}
        >
          <Upload size={15} />
          {busy ? "Working…" : "Save to cloud"}
        </button>
        <button
          className="button secondary"
          disabled={busy}
          onClick={() => sync("load")}
        >
          <Download size={15} />
          Restore from cloud
        </button>
      </div>
    </div>
  );
}
