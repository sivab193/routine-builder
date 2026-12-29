"use client";
import { useState } from "react";
import { Plus, Trash2, Check, Activity } from "lucide-react";
import { uid, type Tracker, type TrackerField } from "@routine/core";
export default function TrackerBuilder({
  onSave,
  existing,
}: {
  onSave: (tracker: Tracker, addRoutine: boolean) => void;
  existing?: Tracker;
}) {
  const [name, setName] = useState(existing?.name ?? ""),
    [goal, setGoal] = useState(existing?.goal ?? 0),
    [fields, setFields] = useState<TrackerField[]>(
      existing?.fields ?? [
        { id: uid(), name: "Amount", type: "number", unit: "" },
      ],
    ),
    [routine, setRoutine] = useState(false);
  const presets = [
    {
      name: "Sleep",
      goal: 8,
      fields: [
        { name: "Hours slept", type: "number" as const, unit: "hrs" },
        { name: "How I feel", type: "text" as const, unit: "" },
      ],
    },
    {
      name: "Reading",
      goal: 20,
      fields: [
        { name: "Minutes", type: "number" as const, unit: "min" },
        { name: "Book", type: "text" as const, unit: "" },
      ],
    },
    {
      name: "Medication",
      goal: 1,
      fields: [
        { name: "Taken", type: "boolean" as const, unit: "" },
        { name: "Notes", type: "text" as const, unit: "" },
      ],
    },
    {
      name: "Mood",
      goal: 0,
      fields: [
        { name: "Mood (1–5)", type: "number" as const, unit: "" },
        { name: "A little reflection", type: "text" as const, unit: "" },
      ],
    },
  ];
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave(
          {
            id: existing?.id ?? uid(),
            name: name.trim(),
            icon: "activity",
            goal,
            fields,
            entries: existing?.entries ?? [],
          },
          routine,
        );
      }}
    >
      <p className="muted">
        Start with an idea, then make it your own. No AI, prompts or
        subscriptions required.
      </p>
      <div className="tracker-presets">
        {presets.map((p) => (
          <button
            type="button"
            key={p.name}
            onClick={() => {
              setName(p.name);
              setGoal(p.goal);
              setFields(p.fields.map((f) => ({ ...f, id: uid() })));
            }}
          >
            {p.name}
          </button>
        ))}
      </div>
      <div className="form-grid">
        <label className="field full">
          Tracker name
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Anything you want to keep track of"
          />
        </label>
        <label className="field full">
          Daily goal · optional
          <input
            type="number"
            min={0}
            value={goal}
            onChange={(e) => setGoal(Number(e.target.value))}
          />
          <small>
            Numeric fields add up. Checkboxes count “Yes”. Leave 0 for a simple
            journal.
          </small>
        </label>
      </div>
      <div className="section-title">
        <h3>Your fields</h3>
        <button
          className="text-button"
          type="button"
          onClick={() =>
            setFields([
              ...fields,
              { id: uid(), name: "", type: "text", unit: "" },
            ])
          }
        >
          <Plus size={14} />
          Add field
        </button>
      </div>
      {fields.map((f, i) => (
        <div className="tracker-field-editor" key={f.id}>
          <label className="field">
            Field name
            <input
              required
              aria-label={`Field ${i + 1} name`}
              value={f.name}
              onChange={(e) =>
                setFields(
                  fields.map((x) =>
                    x.id === f.id ? { ...x, name: e.target.value } : x,
                  ),
                )
              }
            />
          </label>
          <label className="field">
            Type
            <select
              value={f.type}
              onChange={(e) =>
                setFields(
                  fields.map((x) =>
                    x.id === f.id
                      ? { ...x, type: e.target.value as TrackerField["type"] }
                      : x,
                  ),
                )
              }
            >
              <option value="number">Number</option>
              <option value="text">Text / notes</option>
              <option value="boolean">Yes / no</option>
            </select>
          </label>
          <label className="field">
            Unit
            <input
              value={f.unit}
              placeholder="hrs, pages…"
              onChange={(e) =>
                setFields(
                  fields.map((x) =>
                    x.id === f.id ? { ...x, unit: e.target.value } : x,
                  ),
                )
              }
            />
          </label>
          <button
            type="button"
            className="icon-button"
            disabled={fields.length === 1}
            aria-label={`Remove field ${i + 1}`}
            onClick={() => setFields(fields.filter((x) => x.id !== f.id))}
          >
            <Trash2 size={15} />
          </button>
        </div>
      ))}
      <label className="check-label" style={{ margin: "24px 0" }}>
        <input
          type="checkbox"
          checked={routine}
          onChange={(e) => setRoutine(e.target.checked)}
        />
        Add an optional block to my daily routine
      </label>
      <button className="button" type="submit">
        <Check size={16} />
        {existing ? "Save changes" : "Create my tracker"}
      </button>
    </form>
  );
}
