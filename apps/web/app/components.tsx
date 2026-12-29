"use client";
import { useState } from "react";
export type Update = (
  fn: (state: import("@routine/core").State) => import("@routine/core").State,
) => void;
export function Input({
  label,
  name,
  type = "text",
  value,
  required = true,
  min,
  step,
  placeholder,
}: {
  label: string;
  name: string;
  type?: string;
  value?: string | number;
  required?: boolean;
  min?: number;
  step?: number;
  placeholder?: string;
}) {
  return (
    <label className="field">
      {label}
      <input
        aria-label={label}
        name={name}
        type={type}
        defaultValue={value}
        required={required}
        min={min ?? (type === "number" ? 0 : undefined)}
        step={step ?? "any"}
        placeholder={placeholder}
      />
    </label>
  );
}
export function Choice({
  label,
  name,
  values,
  value,
}: {
  label: string;
  name: string;
  values: string[];
  value?: string;
}) {
  return (
    <label className="field">
      {label}
      <select aria-label={label} name={name} defaultValue={value}>
        {values.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    </label>
  );
}
export function EntryForm({
  title,
  children,
  onSave,
  button = "Save",
}: {
  title: string;
  children: React.ReactNode;
  onSave: (f: FormData) => void | Promise<void>;
  button?: string;
}) {
  const [error, setError] = useState("");
  return (
    <form
      className="card padded entry-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        try {
          await onSave(new FormData(form));
          setError("");
          form.reset();
        } catch (error) {
          setError(
            error instanceof Error
              ? error.message
              : ((error as { message?: string })?.message ??
                  "Check these values."),
          );
        }
      }}
    >
      <h3>{title}</h3>
      <div className="form-grid">{children}</div>
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      <button className="button" type="submit">
        {button}
      </button>
    </form>
  );
}
export const value = (f: FormData, key: string) =>
  String(f.get(key) ?? "").trim();
export const number = (f: FormData, key: string) => Number(f.get(key) ?? 0);
export function PhotoInput({
  label = "Add photo",
  onPhoto,
}: {
  label?: string;
  onPhoto: (url: string) => void;
}) {
  const [error, setError] = useState("");
  return (
    <label className="button secondary">
      {label}
      <input
        hidden
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          if (file.size > 8 * 1024 * 1024) {
            setError("Choose a photo smaller than 8 MB.");
            return;
          }
          try {
            const bitmap = await createImageBitmap(file),
              scale = Math.min(1, 700 / Math.max(bitmap.width, bitmap.height)),
              canvas = document.createElement("canvas");
            canvas.width = Math.round(bitmap.width * scale);
            canvas.height = Math.round(bitmap.height * scale);
            canvas
              .getContext("2d")!
              .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
            onPhoto(canvas.toDataURL("image/jpeg", 0.7));
            bitmap.close();
            setError("");
          } catch {
            setError("Could not open that photo.");
          }
        }}
      />
      {error && <span role="alert">{error}</span>}
    </label>
  );
}
export function Sparkline({
  values,
  label,
}: {
  values: number[];
  label: string;
}) {
  if (!values.length)
    return <p className="muted">Log a few entries to see your trend.</p>;
  const max = Math.max(...values),
    min = Math.min(...values),
    range = max - min || 1,
    points = values
      .map(
        (v, i) =>
          `${values.length === 1 ? 50 : (i / (values.length - 1)) * 100},${35 - ((v - min) / range) * 28}`,
      )
      .join(" ");
  return (
    <svg
      className="sparkline"
      viewBox="0 0 100 40"
      role="img"
      aria-label={label}
    >
      <polyline
        points={points}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      {values.length === 1 && (
        <circle cx="50" cy="35" r="2" fill="currentColor" />
      )}
    </svg>
  );
}
