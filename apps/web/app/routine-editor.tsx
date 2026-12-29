"use client";
import { useState } from "react";
import { Check } from "lucide-react";
import { uid, type Block, type Module, type Tracker } from "@routine/core";
export default function RoutineEditor({
  existing,
  enabled,
  trackers,
  onSave,
  oneOff = false,
}: {
  existing?: Block;
  enabled: Module[];
  trackers: Tracker[];
  onSave: (b: Block) => void;
  oneOff?: boolean;
}) {
  const [module, setModule] = useState<Module>(existing?.module ?? "custom"),
    [tracker, setTracker] = useState(existing?.trackerId ?? "");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const selected = trackers.find((t) => t.id === tracker);
        onSave({
          id: existing?.id ?? uid(),
          title: String(f.get("title")).trim(),
          module,
          time: String(f.get("time")),
          required: f.get("required") === "on",
          days: oneOff ? [0, 1, 2, 3, 4, 5, 6] : f.getAll("days").map(Number),
          target: Number(f.get("target")) || undefined,
          trackerId: tracker || undefined,
          fieldId: selected?.fields[0]?.id,
        });
      }}
    >
      <p className="field-note">
        {oneOff
          ? "Just for today. This adds a one-off block without changing your repeating routine."
          : "Changes apply from tomorrow. Your completed history stays exactly as it was."}
      </p>
      <div className="form-grid">
        <label className="field full">
          What would you like to do?
          <input
            required
            name="title"
            defaultValue={existing?.title}
            placeholder="Read 20 minutes, call home, take a little walk…"
          />
        </label>
        <label className="field">
          Part of your life
          <select
            value={module}
            onChange={(e) => setModule(e.target.value as Module)}
          >
            {enabled.map((m) => (
              <option key={m} value={m}>
                {m.charAt(0).toUpperCase() + m.slice(1)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          A gentle time
          <input
            name="time"
            type="time"
            defaultValue={existing?.time ?? "09:00"}
            required
          />
        </label>
        {module === "custom" && !!trackers.length && (
          <label className="field full">
            Connect a personal tracker
            <select
              value={tracker}
              onChange={(e) => setTracker(e.target.value)}
            >
              <option value="">Manual check-off</option>
              {trackers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <small>
              A connected tracker can complete this block when you meet its
              target.
            </small>
          </label>
        )}
        <label className="field">
          Target count (optional)
          <input
            type="number"
            name="target"
            min={1}
            defaultValue={
              existing?.target ??
              trackers.find((t) => t.id === tracker)?.goal ??
              ""
            }
          />
          <small>Meals logged, numeric total, or yes/no check-ins.</small>
        </label>
        {!oneOff && (
          <div className="field full">
            Repeat on
            <div className="day-picker">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d, i) => (
                <label key={d}>
                  <input
                    type="checkbox"
                    name="days"
                    value={i}
                    defaultChecked={existing ? existing.days.includes(i) : true}
                  />
                  {d}
                </label>
              ))}
            </div>
          </div>
        )}
        <label className="check-label">
          <input
            type="checkbox"
            name="required"
            defaultChecked={existing?.required ?? true}
          />
          Required for daily completion
        </label>
      </div>
      <button className="button" type="submit">
        <Check size={16} />
        {existing
          ? "Save changes"
          : oneOff
            ? "Add to today"
            : "Add to my routine"}
      </button>
    </form>
  );
}
