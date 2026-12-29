"use client";
import { uid, restock, shiftDate, type State } from "@routine/core";
import {
  EntryForm,
  Input,
  Choice,
  value,
  number,
  type Update,
} from "./components";
export default function Pantry({
  state,
  update,
  today,
}: {
  state: State;
  update: Update;
  today: string;
}) {
  return (
    <div className="module-extension">
      <div className="section-title spaced">
        <h2>Pantry & recurring essentials</h2>
      </div>
      <EntryForm
        title="Keep a staple in mind"
        onSave={(f) =>
          update((s) => ({
            ...s,
            planning: {
              ...s.planning,
              pantry: [
                ...s.planning.pantry,
                {
                  id: uid(),
                  name: value(f, "name"),
                  quantity: number(f, "quantity"),
                  unit: value(f, "unit"),
                  category: value(f, "category"),
                  cadenceDays: number(f, "cadence"),
                  lastBought: value(f, "last"),
                  low: false,
                },
              ],
            },
          }))
        }
      >
        <Input label="Staple name" name="name" />
        <Input
          label="On hand quantity"
          name="quantity"
          type="number"
          value={1}
        />
        <Input label="Staple unit" name="unit" value="each" />
        <Input
          label="Restock every (days)"
          name="cadence"
          type="number"
          min={1}
          value={7}
        />
        <Input label="Last bought" name="last" type="date" value={today} />
        <Choice
          label="Staple category"
          name="category"
          values={[
            "Produce",
            "Dairy",
            "Pantry",
            "Frozen",
            "Household",
            "Other",
          ]}
        />
      </EntryForm>
      <section className="card padded">
        {state.planning.pantry.map((p) => (
          <div className="list-row" key={p.id}>
            <div className="grow">
              <strong>{p.name}</strong>
              <p>
                {p.quantity} {p.unit} · next{" "}
                {shiftDate(p.lastBought, p.cadenceDays)}{" "}
                {p.low ? "· Running low" : ""}
              </p>
            </div>
            <button
              className="text-button"
              onClick={() =>
                update((s) => {
                  const item = s.planning.pantry.find((x) => x.id === p.id)!;
                  item.low = !item.low;
                  return s;
                })
              }
            >
              Toggle low
            </button>
            <button
              className="text-button"
              onClick={() =>
                update((s) => {
                  const item = s.planning.pantry.find((x) => x.id === p.id)!;
                  item.low = false;
                  item.lastBought = today;
                  return s;
                })
              }
            >
              Restocked
            </button>
            <button
              className="text-button"
              onClick={() =>
                update((s) => ({
                  ...s,
                  planning: {
                    ...s.planning,
                    pantry: s.planning.pantry.filter((x) => x.id !== p.id),
                  },
                }))
              }
            >
              Remove
            </button>
          </div>
        ))}
      </section>
      {!!state.lists.length && (
        <EntryForm
          title="Restock what’s due"
          button="Add due staples"
          onSave={(f) =>
            update((s) =>
              restock(
                s,
                today,
                state.lists.find((l) => l.name === value(f, "list"))!.id,
              ),
            )
          }
        >
          <Choice
            label="Restock grocery list"
            name="list"
            values={state.lists.map((l) => l.name)}
          />
        </EntryForm>
      )}
    </div>
  );
}
