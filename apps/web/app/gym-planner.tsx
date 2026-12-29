"use client";
import { useState } from "react";
import {
  uid,
  starterTemplates,
  templateFromWorkout,
  workoutFromTemplate,
  prBoard,
  weeklyVolume,
  progression,
  type State,
} from "@routine/core";
import {
  Input,
  EntryForm,
  Choice,
  Sparkline,
  value,
  number,
  type Update,
} from "./components";
export default function GymPlanner({
  state,
  update,
  today,
}: {
  state: State;
  update: Update;
  today: string;
}) {
  const [selected, setSelected] = useState("");
  const templates = [...starterTemplates, ...state.planning.templates],
    prs = prBoard(state.workouts),
    volume = weeklyVolume(state.workouts, today);
  return (
    <div className="module-extension">
      <div className="section-title spaced">
        <h2>Training plans & progress</h2>
        <span className="muted">A plan you can repeat and adapt</span>
      </div>
      <div className="cards-grid">
        {templates.map((t) => (
          <section className="card padded" key={t.id}>
            <h3>{t.name}</h3>
            <p>
              {t.exercises
                .map((e) => `${e.name} · ${e.sets} × ${e.reps}`)
                .join(" / ")}
            </p>
            <button
              className="button secondary"
              disabled={!!state.activeWorkout}
              onClick={() =>
                update((s) => ({
                  ...s,
                  activeWorkout: workoutFromTemplate(t, today, s.workouts),
                }))
              }
            >
              Start {t.name}
            </button>
            {!t.id.startsWith("starter-") && (
              <button
                className="text-button"
                onClick={() =>
                  update((s) => ({
                    ...s,
                    planning: {
                      ...s.planning,
                      templates: s.planning.templates.filter(
                        (x) => x.id !== t.id,
                      ),
                    },
                  }))
                }
              >
                Delete template
              </button>
            )}
          </section>
        ))}
      </div>
      {(state.activeWorkout || state.workouts[0]) && (
        <EntryForm
          title="Save a workout as a reusable template"
          onSave={(f) =>
            update((s) => ({
              ...s,
              planning: {
                ...s.planning,
                templates: [
                  ...s.planning.templates,
                  templateFromWorkout(
                    s.activeWorkout ?? s.workouts[0],
                    value(f, "name"),
                  ),
                ],
              },
            }))
          }
        >
          <Input
            label="Template name"
            name="name"
            value={(state.activeWorkout ?? state.workouts[0])?.name}
          />
        </EntryForm>
      )}
      {state.activeWorkout && (
        <section className="card padded">
          <h3>Session details & progression</h3>
          {state.activeWorkout.exercises.map((e, ei) => (
            <div key={e.id} className="exercise-details">
              <strong>{e.name}</strong>
              {progression(e, state.workouts) && (
                <p className="field-note">
                  Last working sets reached 10 reps. Consider{" "}
                  {progression(e, state.workouts)} {state.profile.units} next
                  time, when it feels right.
                </p>
              )}
              <div className="form-grid">
                <label className="field">
                  Exercise note
                  <input
                    value={e.note ?? ""}
                    onChange={(ev) =>
                      update((s) => {
                        s.activeWorkout!.exercises[ei].note = ev.target.value;
                        return s;
                      })
                    }
                  />
                </label>
                <label className="field">
                  Superset group (optional)
                  <input
                    placeholder="A, B…"
                    value={e.superset ?? ""}
                    onChange={(ev) =>
                      update((s) => {
                        s.activeWorkout!.exercises[ei].superset =
                          ev.target.value;
                        return s;
                      })
                    }
                  />
                </label>
              </div>
              <div className="rpe-grid">
                {e.sets.map((set, si) => (
                  <label className="field" key={set.id}>
                    Set {si + 1} RPE
                    <input
                      aria-label={`${e.name} set ${si + 1} RPE`}
                      type="number"
                      min="1"
                      max="10"
                      step=".5"
                      value={set.rpe ?? ""}
                      onChange={(ev) =>
                        update((s) => {
                          s.activeWorkout!.exercises[ei].sets[si].rpe = ev
                            .target.value
                            ? Number(ev.target.value)
                            : undefined;
                          return s;
                        })
                      }
                    />
                  </label>
                ))}
              </div>
            </div>
          ))}
        </section>
      )}
      <div className="two-columns">
        <section className="card padded">
          <h3>Personal records</h3>
          {prs.length === 0 ? (
            <p>Finish a workout to start your PR board.</p>
          ) : (
            prs.map((p) => (
              <button
                className="pr-row"
                key={p.name}
                onClick={() => setSelected(selected === p.name ? "" : p.name)}
              >
                <span>
                  {p.name}
                  <small>
                    {p.weight} {state.profile.units} × {p.reps} reps
                  </small>
                </span>
                <strong>
                  {p.oneRM.toFixed(1)}
                  <small>estimated 1RM</small>
                </strong>
                {selected === p.name && (
                  <Sparkline
                    values={p.history.map((h) => h.value)}
                    label={`${p.name} estimated one-rep-max history`}
                  />
                )}
              </button>
            ))
          )}
        </section>
        <section className="card padded">
          <h3>Weekly volume by muscle</h3>
          {Object.entries(volume).map(([muscle, total]) => (
            <div key={muscle}>
              <div className="macro-row">
                <span>{muscle}</span>
                <strong>
                  {total.toLocaleString()} {state.profile.units}
                </strong>
              </div>
              <div className="bar">
                <i
                  style={{
                    width: `${(total / Math.max(...Object.values(volume), 1)) * 100}%`,
                  }}
                />
              </div>
            </div>
          ))}
          <h3>Bodyweight trend</h3>
          <Sparkline
            values={state.planning.bodyweights.map((w) => w.kg)}
            label="Bodyweight history in kilograms"
          />
          <p>{state.planning.bodyweights.at(-1)?.kg ?? "—"} kg latest</p>
        </section>
      </div>
      <EntryForm
        title="Bodyweight check-in"
        onSave={(f) =>
          update((s) => ({
            ...s,
            planning: {
              ...s.planning,
              bodyweights: [
                ...s.planning.bodyweights.filter(
                  (w) => w.date !== value(f, "date"),
                ),
                { id: uid(), date: value(f, "date"), kg: number(f, "kg") },
              ],
            },
          }))
        }
      >
        <Input label="Bodyweight date" name="date" type="date" value={today} />
        <Input label="Bodyweight (kg)" name="kg" type="number" min={1} />
      </EntryForm>
      <EntryForm
        title="Rest timer preference"
        onSave={(f) =>
          update((s) => ({
            ...s,
            planning: { ...s.planning, restSeconds: number(f, "seconds") },
          }))
        }
      >
        <Input
          label="Rest time (seconds)"
          name="seconds"
          type="number"
          min={10}
          value={state.planning.restSeconds}
        />
      </EntryForm>
    </div>
  );
}
