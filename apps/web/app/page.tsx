"use client";
import { useEffect, useRef, useState } from "react";
import GymPlanner from "./gym-planner";
import MealPlanner from "./meal-planner";
import FoodSearch from "./food-search";
import Pantry from "./pantry";
import RecordSyncPanel from "./record-sync";
import SharedGroceries from "./shared-groceries";
import ReminderSettings from "./reminder-settings";
import Challenges from "./challenges";
import PublicSharing from "./public-sharing";
import TrackerHistory from "./tracker-history";
import CheckinSharing from "./checkin-sharing";
import {
  WardrobePlanner,
  FinancePlanner,
  TravelPlanner,
  ReviewDetails,
  RoutinePreferences,
} from "./life-planners";
import {
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowRight,
  BarChart3,
  Bell,
  BookOpen,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Dumbbell,
  Flame,
  GlassWater,
  Grid2X2,
  Home,
  Leaf,
  MapPin,
  MoreHorizontal,
  Plus,
  Settings,
  Shirt,
  ShoppingBasket,
  Sparkles,
  Target,
  Trash2,
  Users,
  Wallet,
  X,
  Download,
  Play,
  Pause,
  Search,
  CheckCheck,
  ShieldCheck,
} from "lucide-react";
import {
  initialState,
  uid,
  dayKey,
  generateDay,
  generatedTasks,
  logWear,
  starterTemplates,
  workoutFromTemplate,
  weeklyStreak,
  weekProgress,
  progress,
  streak,
  reconcileDay,
  awardCompletion,
  settleMissedDays,
  repairDay,
  workoutVolume,
  estimated1RM,
  trackerProgress,
  trackerBlockComplete,
  plates,
  nextOccurrence,
  zonedDateTime,
  convertWorkoutUnits,
  importZeroHour,
  workspaceCSV,
  currencyTotals,
  exercises,
  modules,
  type State,
  type Module,
  type Block,
  type Workout,
  type Grant,
} from "@routine/core";
import RoutineEditor from "./routine-editor";
import TrackerBuilder from "./tracker-builder";
import CloudCircles from "./cloud-circles";
import CloudBackup from "./cloud-backup";
import { parseWorkspace, type Tracker } from "@routine/core";
import { createBackend, pauseDeviceSync } from "@routine/api-client";

type AppState = State & { trackers: Tracker[]; milestones: number[] };
const names: Record<Module, string> = {
  gym: "Gym",
  meals: "Meals",
  groceries: "Groceries",
  wardrobe: "Wardrobe",
  events: "Events",
  finance: "Finance",
  travel: "Travel",
  custom: "Personal",
};
const icons = {
  gym: Dumbbell,
  meals: Leaf,
  groceries: ShoppingBasket,
  wardrobe: Shirt,
  events: CalendarDays,
  finance: Wallet,
  travel: Compass,
  custom: BookOpen,
};
const navigation = [
  ["today", "Today", Home],
  ["routines", "My routines", Grid2X2],
  ["trackers", "My trackers", Activity],
  ["gym", "Gym", Dumbbell],
  ["meals", "Meals & water", Leaf],
  ["groceries", "Groceries", ShoppingBasket],
  ["wardrobe", "Wardrobe", Shirt],
  ["events", "Events", CalendarDays],
  ["finance", "Finance", Wallet],
  ["travel", "Travel", Compass],
  ["circles", "Circles", Users],
  ["review", "Weekly review", BarChart3],
] as const;
const fresh = (): AppState => ({
  ...initialState(),
  trackers: [],
  milestones: [],
});
const storageKey = "routine-builder:v1";
function Button({
  children,
  onClick,
  secondary = false,
  type = "button",
}: {
  children: React.ReactNode;
  onClick?: () => void;
  secondary?: boolean;
  type?: "button" | "submit";
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      className={secondary ? "button secondary" : "button"}
    >
      {children}
    </button>
  );
}
function Empty({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <Sparkles size={24} />
      </div>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}
function Field({
  label,
  name,
  type = "text",
  value,
  required = true,
  placeholder,
  min,
}: {
  label: string;
  name: string;
  type?: string;
  value?: string | number;
  required?: boolean;
  placeholder?: string;
  min?: number;
}) {
  return (
    <label className="field">
      {label}
      <input
        name={name}
        type={type}
        defaultValue={value}
        required={required}
        placeholder={placeholder}
        min={min ?? (type === "number" ? 0 : undefined)}
        step={type === "number" ? "any" : undefined}
      />
    </label>
  );
}
function Select({
  label,
  name,
  options,
  value,
}: {
  label: string;
  name: string;
  options: string[];
  value?: string;
}) {
  return (
    <label className="field">
      {label}
      <select name={name} aria-label={label} defaultValue={value}>
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </label>
  );
}
function Form({
  children,
  onSubmit,
  submit = "Save",
}: {
  children: React.ReactNode;
  onSubmit: (f: FormData) => void;
  submit?: string;
}) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(new FormData(e.currentTarget));
      }}
    >
      <div className="form-grid">{children}</div>
      <Button type="submit">
        {submit}
        <Check size={16} />
      </Button>
    </form>
  );
}
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const num = (f: FormData, k: string) => Number(f.get(k) ?? 0);
export default function Page() {
  const [state, setState] = useState<AppState>(fresh),
    [ready, setReady] = useState(false),
    [tab, setTab] = useState("today"),
    [modal, setModal] = useState<string | null>(null),
    [toast, setToast] = useState(""),
    [search, setSearch] = useState(""),
    [now, setNow] = useState(new Date()),
    [timer, setTimer] = useState(0),
    [running, setRunning] = useState(false),
    [selectedList, setSelectedList] = useState("weekly"),
    [selectedTracker, setSelectedTracker] = useState(""),
    [selectedCircle, setSelectedCircle] = useState(""),
    [sessionEmail, setSessionEmail] = useState(""),
    [authStatus, setAuthStatus] = useState("Local workspace"),
    [storageError, setStorageError] = useState("");
  const backend = useRef<ReturnType<typeof createBackend> | null>(null);
  const storageBlocked = useRef(false);
  const recoveryRaw = useRef<string | null>(null);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const s = parseWorkspace(JSON.parse(raw));
        if (s.version === 1)
          setState({
            ...fresh(),
            ...s,
            profile: { ...fresh().profile, ...s.profile },
          });
      }
    } catch {
      storageBlocked.current = true;
      recoveryRaw.current = localStorage.getItem(storageKey);
      setStorageError(
        "Your saved data could not be opened. Export or recover it before clearing this browser.",
      );
    }
    setReady(true);
    const id = setInterval(() => setNow(new Date()), 1000);
    if ("serviceWorker" in navigator)
      navigator.serviceWorker
        .register("/sw.js")
        .then(() => navigator.serviceWorker.ready)
        .then((registration) => {
          const urls = Array.from(
            document.querySelectorAll<HTMLScriptElement | HTMLLinkElement>(
              'script[src],link[rel="stylesheet"]',
            ),
          ).map((el) => (el instanceof HTMLScriptElement ? el.src : el.href));
          registration.active?.postMessage({ type: "CACHE_ASSETS", urls });
        })
        .catch(() => {});
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (ready && !storageBlocked.current)
      try {
        localStorage.setItem(storageKey, JSON.stringify(state));
      } catch {
        setStorageError(
          "Browser storage is full. Export your data to keep a backup.",
        );
      }
  }, [state, ready]);
  useEffect(() => {
    const listener = (event: StorageEvent) => {
      if (event.key === storageKey && event.newValue) {
        storageBlocked.current = true;
        setStorageError(
          "Another tab changed this workspace. Export this view before reloading to use the other tab’s changes. Saving is paused to protect both versions.",
        );
      }
    };
    window.addEventListener("storage", listener);
    return () => window.removeEventListener("storage", listener);
  }, []);
  useEffect(() => {
    if (!modal) return;
    const previous = document.activeElement as HTMLElement | null;
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
    const focusable = () =>
      Array.from(
        dialog?.querySelectorAll<HTMLElement>(
          "button:not(:disabled),input,select,textarea,a[href]",
        ) ?? [],
      );
    focusable()[0]?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setModal(null);
      if (e.key === "Tab") {
        const all = focusable(),
          first = all[0],
          last = all.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      previous?.focus();
    };
  }, [modal]);
  function restore(data: AppState) {
    storageBlocked.current = false;
    recoveryRaw.current = null;
    setStorageError("");
    setState(data);
  }
  useEffect(() => {
    if (!ready) return;
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
      key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) return;
    backend.current = createBackend(url, key);
    backend.current.auth.getSession().then(({ data }) => {
      if (data.session) {
        setSessionEmail(data.session.user.email ?? "");
        setAuthStatus("Signed in · local data");
      }
    });
    const { data } = backend.current.auth.onAuthStateChange(
      (_event, session) => {
        setSessionEmail(session?.user.email ?? "");
        setAuthStatus(session ? "Signed in · local data" : "Local workspace");
      },
    );
    return () => data.subscription.unsubscribe();
  }, [ready]);
  const today = dayKey(now, state.profile.timezone, state.profile.boundary);
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("screen");
    if (
      requested &&
      [
        "today",
        "gym",
        "meals",
        "groceries",
        "wardrobe",
        "events",
        "finance",
        "travel",
        "circles",
        "trackers",
        "routines",
        "review",
        "settings",
      ].includes(requested)
    )
      setTab(requested);
  }, []);
  useEffect(() => {
    if (!ready || !state.planning.followDeviceTimezone) return;
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (zone && zone !== state.profile.timezone)
      setState((s) => ({ ...s, profile: { ...s.profile, timezone: zone } }));
  }, [
    ready,
    now.getMinutes(),
    state.planning.followDeviceTimezone,
    state.profile.timezone,
  ]);
  useEffect(() => {
    if (!ready) return;
    setState((s) => {
      if (s.days[today]) return s;
      const next = settleMissedDays(s, today) as AppState;
      return {
        ...next,
        days: {
          ...next.days,
          [today]: generateDay(
            today,
            next.blocks.filter((b) => next.profile.enabled.includes(b.module)),
            next.restDays,
          ),
        },
      };
    });
  }, [today, ready]);
  useEffect(() => {
    if (!running || timer <= 0) return;
    const id = setTimeout(() => setTimer((t) => t - 1), 1000);
    return () => clearTimeout(id);
  }, [timer, running]);
  useEffect(() => {
    if (timer === 0 && running) {
      setRunning(false);
      notify("Rest complete. Ready for your next set.");
      if ("Notification" in window && Notification.permission === "granted")
        new Notification("Rest complete", { body: "Ready for your next set." });
    }
  }, [timer, running]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(""), 4500);
    return () => clearTimeout(id);
  }, [toast]);
  const notify = (message: string) => setToast(message);
  function update(fn: (s: AppState) => AppState) {
    setState((s) => {
      const next = reconcileDay(fn(structuredClone(s)), today) as AppState;
      return awardCompletion(next, today);
    });
  }
  function close(message = "Saved. One less thing on your mind.") {
    setModal(null);
    notify(message);
  }
  const day = state.days[today] ?? generateDay(today, state.blocks),
    pct = progress(day),
    flame = streak(state.days, today),
    meals = state.meals.filter((m) => m.date === today),
    kcal = meals.reduce((s, m) => s + m.kcal, 0),
    protein = meals.reduce((s, m) => s + m.protein, 0),
    water = state.water[today] ?? 0;
  const upcoming = state.events
    .map((e) => ({ ...e, next: nextOccurrence(e, now) }))
    .filter((e) => e.next >= now)
    .sort((a, b) => +a.next - +b.next);
  const open = (key: string) => setModal(key);
  function startWorkout(name = "Freestyle session") {
    if (state.activeWorkout) {
      setTab("gym");
      return;
    }
    update((s) => ({
      ...s,
      activeWorkout: starterTemplates.some((t) => t.name === name)
        ? workoutFromTemplate(
            starterTemplates.find((t) => t.name === name)!,
            today,
            s.workouts,
          )
        : {
            id: uid(),
            name,
            date: today,
            startedAt: new Date().toISOString(),
            exercises: [],
          },
    }));
    setTab("gym");
    notify("Session started. Make it yours.");
  }
  function finishWorkout() {
    if (
      !state.activeWorkout?.exercises.some((e) => e.sets.some((s) => s.done))
    ) {
      notify("Complete at least one set before finishing.");
      return;
    }
    update((s) => ({
      ...s,
      workouts: [
        { ...s.activeWorkout!, finishedAt: new Date().toISOString() },
        ...s.workouts,
      ],
      activeWorkout: undefined,
    }));
    notify("Workout saved. That effort adds up.");
  }
  function exportData() {
    const url = URL.createObjectURL(
      new Blob([recoveryRaw.current ?? JSON.stringify(state, null, 2)], {
        type: "application/json",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `routine-builder-${today}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }
  function checkin(f: FormData) {
    const precision = str(f, "precision") as "area" | "exact" | "label";
    const save = (coords?: GeolocationCoordinates) => {
      update((s) => ({
        ...s,
        checkins: [
          {
            id: uid(),
            at: now.toISOString(),
            label: str(f, "label"),
            note: str(f, "note"),
            precision,
            lat:
              precision === "exact"
                ? coords?.latitude
                : precision === "area" && coords
                  ? Math.round(coords.latitude * 10) / 10
                  : undefined,
            lng:
              precision === "exact"
                ? coords?.longitude
                : precision === "area" && coords
                  ? Math.round(coords.longitude * 10) / 10
                  : undefined,
            expiresAt: new Date(+now + num(f, "hours") * 3600000).toISOString(),
            audience: [],
          },
          ...s.checkins,
        ],
      }));
      close("Private check-in saved. Sharing requires a connected circle.");
    };
    if (precision === "label") save();
    else if (navigator.geolocation)
      navigator.geolocation.getCurrentPosition(
        (p) => save(p.coords),
        () =>
          notify(
            "Location unavailable. Choose label only to check in without GPS.",
          ),
        {
          enableHighAccuracy: precision === "exact",
          timeout: 10000,
          maximumAge: 0,
        },
      );
    else notify("Geolocation is unavailable. Choose label only.");
  }
  if (!ready)
    return (
      <div className="loading">
        <Leaf /> Making room for your day…
      </div>
    );
  return (
    <div className="app">
      <aside className="sidebar" inert={!!modal}>
        <a className="brand" href="/" aria-label="Routine Builder home">
          <span className="brand-mark">
            <Leaf size={23} />
          </span>
          routine<span className="brand-dot">.</span>
        </a>
        <div className="workspace">
          <span className="avatar">S</span>
          <div>
            My personal space<small>Room to grow</small>
          </div>
          <ChevronRight size={14} />
        </div>
        <span className="nav-label">YOUR EVERYDAY</span>
        <nav>
          {navigation
            .filter(
              ([id]) =>
                !modules.includes(id as Module) ||
                state.profile.enabled.includes(id as Module),
            )
            .map(([id, label, Icon]) => (
              <button
                key={id}
                aria-label={label}
                className={tab === id ? "nav-item active" : "nav-item"}
                onClick={() => setTab(id)}
              >
                <Icon size={18} />
                <span>{label}</span>
                {id === "today" && <span className="tiny-dot" />}
              </button>
            ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="private-note">
            <ShieldCheck size={17} />
            <span>
              Just yours, by default.<small>You choose what to share.</small>
            </span>
          </div>
          <button
            className={"nav-item " + (tab === "settings" ? "active" : "")}
            onClick={() => setTab("settings")}
          >
            <Settings size={18} />
            Settings
          </button>
          <button className="account" onClick={() => open("account")}>
            <span className="avatar">{state.profile.name[0]}</span>
            <div>
              {state.profile.name}
              <small>{authStatus}</small>
            </div>
            <MoreHorizontal size={17} />
          </button>
        </div>
      </aside>
      <main inert={!!modal}>
        <header className="topbar">
          <div className="breadcrumb">
            My space <span>/</span>{" "}
            <strong>
              {navigation.find((x) => x[0] === tab)?.[1] ?? "Settings"}
            </strong>
          </div>
          <div className="top-actions">
            <span className="local-badge">
              <span />
              Saved on this device
            </span>
            <button
              className="icon-button"
              aria-label="Notification settings"
              onClick={() => open("notifications")}
            >
              <Bell size={18} />
            </button>
            <span className="avatar small">{state.profile.name[0]}</span>
          </div>
        </header>
        <div className="content">
          {storageError && <div className="notice">{storageError}</div>}
          {tab === "today" && (
            <>
              <div className="page-heading">
                <div>
                  <div className="eyebrow">
                    {now.toLocaleDateString("en-US", {
                      weekday: "long",
                      month: "long",
                      day: "numeric",
                      timeZone: state.profile.timezone,
                    })}
                    <span>YOUR DAY, AT YOUR PACE</span>
                  </div>
                  <h1>
                    A little better, every day
                    <span className="heading-dot">.</span>
                  </h1>
                  <p>
                    Good things grow from small routines. Let’s make room for
                    yours.
                  </p>
                </div>
                <Button secondary onClick={() => setTab("routines")}>
                  <Grid2X2 size={16} />
                  Edit routine
                </Button>
              </div>
              <div className="overview">
                <section className="hero card">
                  <div className="hero-copy">
                    <span className="eyebrow">
                      <span className="live-dot" /> TODAY’S MOMENTUM
                    </span>
                    <h2>
                      {pct === 100
                        ? "Look at you go."
                        : pct > 0
                          ? "You’re showing up."
                          : "A fresh start awaits."}
                      <br />
                      <span>
                        {pct === 100
                          ? "Your day is complete."
                          : "That’s what counts."}
                      </span>
                    </h2>
                    <p>
                      {day.rest
                        ? "A slower day is part of the rhythm. Enjoy your rest."
                        : `${day.blocks.filter((b) => b.status === "done").length} little wins down. Your next one is right here.`}
                    </p>
                    <div className="hero-meta">
                      <span>
                        <Flame size={17} />
                        {flame} day streak
                      </span>
                      <i />
                      <span>{state.freezeBank} freezes saved</span>
                    </div>
                  </div>
                  <div className="progress-orbit">
                    <svg viewBox="0 0 160 160">
                      <circle cx="80" cy="80" r="67" className="ring-track" />
                      <circle
                        cx="80"
                        cy="80"
                        r="67"
                        className="ring-fill"
                        strokeDasharray={`${pct * 4.21} 421`}
                      />
                    </svg>
                    <div>
                      <strong>
                        {pct}
                        <span>%</span>
                      </strong>
                      <small>of your day</small>
                    </div>
                  </div>
                  <div className="hero-sprout">✳</div>
                </section>
                <section className="card rhythm">
                  <div className="section-label">
                    <span>
                      <Flame size={16} /> YOUR RHYTHM
                    </span>
                    <span className="muted">This week</span>
                  </div>
                  <div className="week-dots">
                    {Array.from({ length: 7 }, (_, i) => {
                      const d = new Date(today + "T12:00:00");
                      d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + i);
                      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`,
                        done =
                          state.days[key] && progress(state.days[key]) === 100;
                      return (
                        <div key={key}>
                          <small>
                            {["M", "T", "W", "T", "F", "S", "S"][i]}
                          </small>
                          <span
                            className={
                              done ? "done" : key === today ? "current" : ""
                            }
                          >
                            {done ? <Check size={15} /> : d.getDate()}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  <div className="rhythm-footer">
                    <Leaf size={20} />
                    <p>
                      Consistency, with a little kindness.
                      <small>
                        Rest days count. Fresh starts are always welcome.
                      </small>
                    </p>
                  </div>
                </section>
              </div>
              <div className="dashboard-grid">
                <div>
                  <section className="section">
                    <div className="section-title">
                      <h2>
                        Your daily rhythm <span>{day.blocks.length}</span>
                      </h2>
                      <button
                        className="text-button"
                        onClick={() => open("today-block")}
                      >
                        <Plus size={15} />
                        Add a block
                      </button>
                    </div>
                    <div className="timeline">
                      {day.rest && (
                        <div className="notice">
                          Rest day. Nothing to catch up on.
                        </div>
                      )}
                      {day.blocks.length === 0 ? (
                        <Empty
                          title="A day with possibility"
                          description="Add a routine block, or take a well-earned rest."
                        />
                      ) : (
                        day.blocks.map((b, i) => {
                          const Icon = icons[b.module];
                          return (
                            <div
                              className={
                                "routine-row " +
                                (b.status === "done" ? "completed" : "")
                              }
                              key={b.id}
                            >
                              <div className="time">
                                {b.time}
                                <span>
                                  {i === 0
                                    ? "MORNING"
                                    : Number(b.time.slice(0, 2)) < 17
                                      ? "DAYTIME"
                                      : "EVENING"}
                                </span>
                              </div>
                              <div className={"module-icon " + b.module}>
                                <Icon size={21} />
                              </div>
                              <button
                                className="routine-info"
                                onClick={() =>
                                  b.module === "custom"
                                    ? update((s) => {
                                        const block = s.days[today].blocks.find(
                                          (x) => x.id === b.id,
                                        )!;
                                        block.status =
                                          block.status === "done"
                                            ? "pending"
                                            : "done";
                                        return s;
                                      })
                                    : setTab(b.module)
                                }
                              >
                                <strong>{b.title}</strong>
                                <small>
                                  {names[b.module]}
                                  <span>·</span>
                                  {b.required
                                    ? "Part of your routine"
                                    : "A little extra"}
                                  {b.status === "done" && <em>Completed</em>}
                                </small>
                              </button>
                              <button
                                className={
                                  "checkbox " +
                                  (b.status === "done" ? "checked" : "")
                                }
                                aria-label={`${b.status === "done" ? "Undo" : "Complete"} ${b.title}`}
                                onClick={() =>
                                  update((s) => {
                                    const block = s.days[today].blocks.find(
                                      (x) => x.id === b.id,
                                    )!;
                                    block.status =
                                      block.status === "done"
                                        ? "pending"
                                        : "done";
                                    return s;
                                  })
                                }
                              >
                                {b.status === "done" && <Check size={15} />}
                              </button>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </section>
                  <section className="section">
                    <div className="section-title">
                      <h2>A little check-in</h2>
                      <span className="muted">
                        Small actions. Less friction.
                      </span>
                    </div>
                    <div className="quick-grid">
                      {[
                        ["Start workout", "Make some moves", Dumbbell, "gym"],
                        ["Log a meal", "Fuel your day", Leaf, "meal"],
                        [
                          "Add water",
                          "A refreshing reset",
                          GlassWater,
                          "water",
                        ],
                        ["Update location", "Let them know", MapPin, "checkin"],
                      ].map(([title, sub, Icon, key]) => {
                        const I = Icon as typeof Dumbbell;
                        return (
                          <button
                            className="quick-card card"
                            key={String(key)}
                            onClick={() =>
                              key === "gym"
                                ? startWorkout()
                                : key === "water"
                                  ? (update((s) => ({
                                      ...s,
                                      water: {
                                        ...s.water,
                                        [today]: (s.water[today] ?? 0) + 250,
                                      },
                                    })),
                                    notify(
                                      "250 ml added. A refreshing little win.",
                                    ))
                                  : open(String(key))
                            }
                          >
                            <I size={21} />
                            <strong>{String(title)}</strong>
                            <small>{String(sub)}</small>
                            <Plus size={14} className="quick-plus" />
                          </button>
                        );
                      })}
                    </div>
                  </section>
                  <section className="card personal-banner">
                    <span className="module-icon custom">
                      <Activity size={22} />
                    </span>
                    <div>
                      <h3>A routine as individual as you.</h3>
                      <p>
                        Sleep, study, mood, plants. Make a tracker for whatever
                        matters.
                      </p>
                    </div>
                    <button
                      className="icon-button"
                      aria-label="Create a personal tracker"
                      onClick={() => open("tracker")}
                    >
                      <ArrowRight size={20} />
                    </button>
                  </section>
                </div>
                <div className="right-column">
                  <section className="card nutrition">
                    <div className="section-title">
                      <h3>A little nourishment</h3>
                      <Leaf size={18} />
                    </div>
                    <div className="nutrition-top">
                      <strong>
                        {kcal.toLocaleString()}{" "}
                        <small>
                          / {state.profile.kcal.toLocaleString()} kcal
                        </small>
                      </strong>
                      <span>Today</span>
                    </div>
                    <div className="bar">
                      <i
                        style={{
                          width: `${Math.min(100, (kcal / state.profile.kcal) * 100)}%`,
                        }}
                      />
                    </div>
                    <div className="macro-row">
                      <span>
                        <i />
                        Protein
                      </span>
                      <strong>
                        {protein} <small>/ {state.profile.protein} g</small>
                      </strong>
                    </div>
                    <div className="bar thin">
                      <i
                        style={{
                          width: `${Math.min(100, (protein / state.profile.protein) * 100)}%`,
                        }}
                      />
                    </div>
                    <div className="water-row">
                      <GlassWater size={18} />
                      <span>
                        Stay a little hydrated
                        <small>
                          {(water / 1000).toFixed(2)} /{" "}
                          {(state.profile.water / 1000).toFixed(1)} L
                        </small>
                      </span>
                      <button
                        onClick={() =>
                          update((s) => ({
                            ...s,
                            water: { ...s.water, [today]: water + 250 },
                          }))
                        }
                        aria-label="Add 250 ml water"
                      >
                        <Plus size={16} />
                      </button>
                    </div>
                  </section>
                  <section className="card next-event">
                    <div className="section-label">
                      <span>
                        <CalendarDays size={16} /> SOMETHING TO LOOK FORWARD TO
                      </span>
                    </div>
                    {upcoming[0] ? (
                      <>
                        <div className="event-count">
                          {Math.ceil((+upcoming[0].next - +now) / 86400000)}
                          <span>days to go</span>
                        </div>
                        <h3>{upcoming[0].title}</h3>
                        <p>
                          {upcoming[0].next.toLocaleDateString("en-US", {
                            month: "long",
                            day: "numeric",
                            timeZone: upcoming[0].timezone,
                          })}
                        </p>
                        <button
                          className="text-button"
                          onClick={() => setTab("events")}
                        >
                          A moment worth keeping <ArrowRight size={14} />
                        </button>
                      </>
                    ) : (
                      <>
                        <div className="event-illustration">✧</div>
                        <h3>Good things are on the horizon.</h3>
                        <p>
                          Keep birthdays, trips and little milestones close.
                        </p>
                        <button
                          className="text-button"
                          onClick={() => open("event")}
                        >
                          Add something to look forward to <Plus size={14} />
                        </button>
                      </>
                    )}
                  </section>
                  <section className="gentle-note">
                    <span>“</span>
                    <p>
                      You don’t have to do it all.
                      <br />
                      Just the next small thing.
                    </p>
                    <small>A GENTLE REMINDER</small>
                  </section>
                </div>
              </div>
            </>
          )}
          {tab !== "today" && (
            <div className="page-heading">
              <div>
                <div className="eyebrow">YOUR PERSONAL SPACE</div>
                <h1>
                  {navigation.find((x) => x[0] === tab)?.[1] ??
                    "Make yourself at home"}
                  <span className="heading-dot">.</span>
                </h1>
                <p>
                  {
                    (
                      {
                        routines:
                          "Build a rhythm that fits your life. Adjust it whenever life changes.",
                        trackers:
                          "Anything that matters to you deserves a place here.",
                        gym: "Show up. Get stronger. Keep a record of the little wins.",
                        meals: "A simple record of what keeps you going.",
                        groceries: "A clear list. A calmer trip to the store.",
                        wardrobe:
                          "Wear what you love. Take care of what you have.",
                        events: "Keep the moments that matter close.",
                        finance: "A little clarity for your everyday money.",
                        travel:
                          "Places, journeys and a check-in when you choose.",
                        circles:
                          "Connection on your terms. Every share is a choice.",
                        review: "A pause to see how far you’ve come.",
                        settings: "Your preferences. Your pace. Your data.",
                      } as Record<string, string>
                    )[tab]
                  }
                </p>
              </div>
              {!["settings", "review", "gym"].includes(tab) && (
                <Button
                  onClick={() =>
                    open(
                      (
                        {
                          routines: "block",
                          trackers: "tracker",
                          meals: "meal",
                          groceries: "list",
                          wardrobe: "garment",
                          events: "event",
                          finance: "transaction",
                          travel: "trip",
                          circles: "circle",
                        } as Record<string, string>
                      )[tab],
                    )
                  }
                >
                  <Plus size={17} />
                  Add{" "}
                  {
                    (
                      {
                        routines: "block",
                        trackers: "tracker",
                        meals: "meal",
                        groceries: "list",
                        wardrobe: "item",
                        events: "event",
                        finance: "entry",
                        travel: "trip",
                        circles: "circle",
                      } as Record<string, string>
                    )[tab]
                  }
                </Button>
              )}
            </div>
          )}
          {tab === "routines" && (
            <>
              <div className="card padded">
                <div className="section-title">
                  <h3>Your weekly rhythm</h3>
                  <span className="muted">Changes apply to future days</span>
                </div>
                <div className="week-editor">
                  {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(
                    (d, i) => (
                      <button
                        key={d}
                        onClick={() =>
                          update((s) => ({
                            ...s,
                            restDays: s.restDays.includes(i)
                              ? s.restDays.filter((x) => x !== i)
                              : [...s.restDays, i],
                          }))
                        }
                        className={state.restDays.includes(i) ? "rest-day" : ""}
                      >
                        <strong>{d}</strong>
                        <small>
                          {state.restDays.includes(i)
                            ? "Rest day"
                            : `${state.blocks.filter((b) => b.days.includes(i)).length} blocks`}
                        </small>
                      </button>
                    ),
                  )}
                </div>
              </div>
              <div className="section-title spaced">
                <h2>Routine blocks</h2>
                <Button secondary onClick={() => open("templates")}>
                  Starter routines
                  <Sparkles size={16} />
                </Button>
              </div>
              {state.blocks.map((b) => {
                const I = icons[b.module];
                return (
                  <div className="card list-row" key={b.id}>
                    <span className={"module-icon " + b.module}>
                      <I size={19} />
                    </span>
                    <div className="grow">
                      <h3>{b.title}</h3>
                      <p>
                        {b.time} ·{" "}
                        {b.days
                          .map(
                            (d) =>
                              ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"][d],
                          )
                          .join(", ")}{" "}
                        · {b.required ? "Required" : "Optional"}
                      </p>
                    </div>
                    <button
                      className="text-button"
                      onClick={() => open("block:" + b.id)}
                    >
                      Edit
                    </button>
                    <button
                      className="text-button"
                      onClick={() =>
                        update((s) => ({
                          ...s,
                          blocks: s.blocks.map((x) =>
                            x.id === b.id ? { ...x, required: !x.required } : x,
                          ),
                        }))
                      }
                    >
                      {b.required ? "Make optional" : "Make required"}
                    </button>
                    <button
                      className="icon-button"
                      aria-label={`Delete ${b.title}`}
                      onClick={() =>
                        update((s) => ({
                          ...s,
                          blocks: s.blocks.filter((x) => x.id !== b.id),
                        }))
                      }
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                );
              })}
            </>
          )}
          {tab === "trackers" && (
            <>
              <div className="notice">
                <ShieldCheck size={17} />
                No AI needed. Define your own fields, log your progress, keep
                your history.
              </div>
              {state.trackers.length === 0 ? (
                <Empty
                  title="Your life doesn’t fit in a dropdown."
                  description="Create a tracker for sleep, medication, reading, mood, plant care, or something entirely your own."
                  action={
                    <Button onClick={() => open("tracker")}>
                      <Plus size={16} />
                      Create your first tracker
                    </Button>
                  }
                />
              ) : (
                <div className="cards-grid">
                  {state.trackers.map((t) => (
                    <section className="card padded" key={t.id}>
                      <div className="section-title">
                        <span className="module-icon custom">
                          <Activity size={20} />
                        </span>
                        <button
                          className="text-button"
                          onClick={() => {
                            setSelectedTracker(t.id);
                            open("edit-tracker");
                          }}
                        >
                          Edit
                        </button>
                        <button
                          className="icon-button"
                          aria-label={`Delete ${t.name}`}
                          onClick={() => {
                            if (confirm("Delete this tracker and its history?"))
                              update((s) => ({
                                ...s,
                                trackers: s.trackers.filter(
                                  (x) => x.id !== t.id,
                                ),
                              }));
                          }}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                      <h2>{t.name}</h2>
                      <TrackerHistory tracker={t} today={today} />
                      <p>
                        {t.fields
                          .map((f) => f.name + (f.unit ? ` (${f.unit})` : ""))
                          .join(" · ")}
                      </p>
                      <strong className="big-number">
                        {t.entries.length}
                        <small> entries</small>
                      </strong>
                      <p>
                        {t.goal
                          ? `Daily goal: ${t.goal} ${t.fields[0]?.unit}`
                          : "Every little entry tells your story."}
                      </p>
                      <Button
                        onClick={() => {
                          setSelectedTracker(t.id);
                          open("tracker-entry");
                        }}
                      >
                        <Plus size={16} />
                        Log an entry
                      </Button>
                      <div className="tracker-history">
                        {t.entries.slice(0, 7).map((e) => (
                          <div key={e.id}>
                            <small>{e.date}</small>
                            <span>
                              {t.fields
                                .map(
                                  (f) =>
                                    `${f.name}: ${e.values[f.id] || "—"} ${f.unit}`,
                                )
                                .join(" · ")}
                            </span>
                          </div>
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              )}
            </>
          )}
          {tab === "gym" && (
            <>
              {state.activeWorkout ? (
                <section className="card padded">
                  <div className="section-title">
                    <div>
                      <div className="eyebrow">SESSION IN PROGRESS</div>
                      <h2>{state.activeWorkout.name}</h2>
                    </div>
                    <Button onClick={finishWorkout}>
                      Finish workout
                      <CheckCheck size={17} />
                    </Button>
                  </div>
                  <div className="workout-toolbar">
                    <span>
                      <Clock size={16} />
                      {Math.floor(
                        (+now - Date.parse(state.activeWorkout.startedAt)) /
                          60000,
                      )}{" "}
                      min
                    </span>
                    <span>
                      {workoutVolume(state.activeWorkout).toLocaleString()}{" "}
                      {state.profile.units} volume
                    </span>
                    <button
                      className="text-button"
                      onClick={() => {
                        setTimer(state.planning.restSeconds);
                        setRunning(true);
                      }}
                    >
                      <Clock size={16} />
                      Rest timer{" "}
                      {timer > 0 &&
                        `${Math.floor(timer / 60)}:${String(timer % 60).padStart(2, "0")}`}
                    </button>
                    {timer > 0 && (
                      <button
                        className="icon-button"
                        aria-label="Pause or resume rest"
                        onClick={() => setRunning(!running)}
                      >
                        {running ? <Pause size={15} /> : <Play size={15} />}
                      </button>
                    )}
                  </div>
                  {state.activeWorkout.exercises.map((e, ei) => (
                    <div className="exercise" key={e.id}>
                      <div className="section-title">
                        <h3>{e.name}</h3>
                        <button
                          className="icon-button"
                          aria-label={`Remove ${e.name}`}
                          onClick={() =>
                            update((s) => {
                              s.activeWorkout!.exercises.splice(ei, 1);
                              return s;
                            })
                          }
                        >
                          <X size={16} />
                        </button>
                      </div>
                      <div className="sets-header">
                        <span>SET</span>
                        <span>{state.profile.units.toUpperCase()}</span>
                        <span>REPS</span>
                        <span>WARM-UP</span>
                        <span>DONE</span>
                      </div>
                      {e.sets.map((set, si) => (
                        <div className="set-row" key={set.id}>
                          <span>{si + 1}</span>
                          <input
                            aria-label={`${e.name} set ${si + 1} weight`}
                            type="number"
                            min="0"
                            step="0.5"
                            value={set.weight}
                            onChange={(ev) =>
                              update((s) => {
                                s.activeWorkout!.exercises[ei].sets[si].weight =
                                  Number(ev.target.value);
                                return s;
                              })
                            }
                          />
                          <input
                            aria-label={`${e.name} set ${si + 1} reps`}
                            type="number"
                            min="0"
                            value={set.reps}
                            onChange={(ev) =>
                              update((s) => {
                                s.activeWorkout!.exercises[ei].sets[si].reps =
                                  Number(ev.target.value);
                                return s;
                              })
                            }
                          />
                          <input
                            aria-label="Warm-up set"
                            type="checkbox"
                            checked={set.warmup}
                            onChange={(ev) =>
                              update((s) => {
                                s.activeWorkout!.exercises[ei].sets[si].warmup =
                                  ev.target.checked;
                                return s;
                              })
                            }
                          />
                          <button
                            className={
                              "checkbox " + (set.done ? "checked" : "")
                            }
                            aria-label="Mark set complete"
                            onClick={() => {
                              update((s) => {
                                s.activeWorkout!.exercises[ei].sets[si].done =
                                  !set.done;
                                return s;
                              });
                              if (!set.done) {
                                setTimer(
                                  e.restSeconds ?? state.planning.restSeconds,
                                );
                                setRunning(true);
                              }
                            }}
                          >
                            {set.done && <Check size={15} />}
                          </button>
                        </div>
                      ))}
                      <button
                        className="text-button"
                        onClick={() =>
                          update((s) => {
                            s.activeWorkout!.exercises[ei].sets.push({
                              id: uid(),
                              weight: e.sets.at(-1)?.weight ?? 0,
                              reps: e.sets.at(-1)?.reps ?? 8,
                              done: false,
                              warmup: false,
                            });
                            return s;
                          })
                        }
                      >
                        <Plus size={15} />
                        Add set
                      </button>
                    </div>
                  ))}
                  <Button secondary onClick={() => open("exercise")}>
                    <Plus size={16} />
                    Add exercise
                  </Button>
                </section>
              ) : (
                <section className="card start-workout">
                  <span className="module-icon gym">
                    <Dumbbell size={28} />
                  </span>
                  <h2>Your next little breakthrough.</h2>
                  <p>Start fresh, or follow a familiar rhythm.</p>
                  <div className="button-row">
                    <Button onClick={() => startWorkout()}>
                      <Play size={16} />
                      Start workout
                    </Button>
                    <Button secondary onClick={() => startWorkout("Push Day")}>
                      Push Day
                    </Button>
                    <Button secondary onClick={() => startWorkout("Pull Day")}>
                      Pull Day
                    </Button>
                    <Button secondary onClick={() => startWorkout("Leg Day")}>
                      Leg Day
                    </Button>
                  </div>
                </section>
              )}
              <div className="section-title spaced">
                <h2>Your training story</h2>
                <button className="text-button" onClick={() => open("plates")}>
                  Plate calculator
                  <ArrowRight size={15} />
                </button>
              </div>
              {state.workouts.length === 0 ? (
                <Empty
                  title="Your first session is a new beginning."
                  description="Finished workouts, volume and personal bests will find a home here."
                />
              ) : (
                state.workouts.map((w) => (
                  <section className="card padded" key={w.id}>
                    <div className="section-title">
                      <h3>{w.name}</h3>
                      <span>{w.date}</span>
                    </div>
                    <div className="stats-inline">
                      <span>
                        <strong>{w.exercises.length}</strong> exercises
                      </span>
                      <span>
                        <strong>{workoutVolume(w).toLocaleString()}</strong>{" "}
                        {state.profile.units} volume
                      </span>
                      <span>
                        <strong>
                          {Math.round(
                            (Date.parse(w.finishedAt!) -
                              Date.parse(w.startedAt)) /
                              60000,
                          )}
                        </strong>{" "}
                        minutes
                      </span>
                    </div>
                    {w.exercises.map((e) => (
                      <p key={e.id}>
                        {e.name} · {e.sets.filter((x) => x.done).length} sets ·
                        best estimated 1RM{" "}
                        {Math.max(
                          ...e.sets
                            .filter((x) => x.done && !x.warmup)
                            .map((x) => estimated1RM(x.weight, x.reps)),
                          0,
                        ).toFixed(1)}{" "}
                        {state.profile.units}
                      </p>
                    ))}
                  </section>
                ))
              )}
            </>
          )}
          {tab === "meals" && (
            <>
              <div className="metrics">
                <Metric
                  label="Energy"
                  value={`${kcal} / ${state.profile.kcal}`}
                  suffix="kcal"
                />
                <Metric
                  label="Protein"
                  value={`${protein} / ${state.profile.protein}`}
                  suffix="g"
                />
                <Metric
                  label="Water"
                  value={`${water} / ${state.profile.water}`}
                  suffix="ml"
                  action={() =>
                    update((s) => ({
                      ...s,
                      water: { ...s.water, [today]: water + 250 },
                    }))
                  }
                />
              </div>
              {["Breakfast", "Lunch", "Dinner", "Snack"].map((type) => (
                <section className="card padded" key={type}>
                  <div className="section-title">
                    <h3>{type}</h3>
                    <button
                      className="text-button"
                      onClick={() => open("meal")}
                    >
                      <Plus size={15} />
                      Log food
                    </button>
                  </div>
                  {meals.filter((m) => m.type === type).length === 0 ? (
                    <p className="muted">A little space for your next meal.</p>
                  ) : (
                    meals
                      .filter((m) => m.type === type)
                      .map((m) => (
                        <div className="list-row" key={m.id}>
                          <div className="grow">
                            <strong>{m.name}</strong>
                            <p>
                              {m.protein} g protein · {m.carbs} g carbs ·{" "}
                              {m.fat} g fat
                            </p>
                          </div>
                          <span>{m.kcal} kcal</span>
                          <button
                            className="icon-button"
                            aria-label={`Remove ${m.name}`}
                            onClick={() =>
                              update((s) => ({
                                ...s,
                                meals: s.meals.filter((x) => x.id !== m.id),
                              }))
                            }
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      ))
                  )}
                </section>
              ))}
            </>
          )}
          {tab === "groceries" && (
            <>
              <div className="tabs">
                {state.lists.map((l) => (
                  <button
                    key={l.id}
                    className={selectedList === l.id ? "selected" : ""}
                    onClick={() => setSelectedList(l.id)}
                  >
                    {l.name}
                    <span>{l.items.filter((i) => !i.checked).length}</span>
                  </button>
                ))}
              </div>
              {(() => {
                const list =
                  state.lists.find((l) => l.id === selectedList) ??
                  state.lists[0];
                if (!list)
                  return (
                    <Empty
                      title="A fresh list"
                      description="Create your first grocery list."
                    />
                  );
                return (
                  <section className="card padded">
                    <div className="section-title">
                      <h2>{list.name}</h2>
                      <Button
                        secondary
                        onClick={() => {
                          setSelectedList(list.id);
                          open("grocery");
                        }}
                      >
                        <Plus size={16} />
                        Add item
                      </Button>
                    </div>
                    {list.items.length === 0 ? (
                      <Empty
                        title="Room for the essentials"
                        description="Add what you need. Check it off as you go."
                      />
                    ) : (
                      list.items.map((item) => (
                        <div className="list-row" key={item.id}>
                          <button
                            className={
                              "checkbox " + (item.checked ? "checked" : "")
                            }
                            aria-label={`Check ${item.name}`}
                            onClick={() =>
                              update((s) => {
                                const i = s.lists
                                  .find((l) => l.id === list.id)!
                                  .items.find((i) => i.id === item.id)!;
                                i.checked = !i.checked;
                                return s;
                              })
                            }
                          >
                            {item.checked && <Check size={15} />}
                          </button>
                          <div className="grow">
                            <strong className={item.checked ? "strike" : ""}>
                              {item.name}
                            </strong>
                            <p>
                              {item.quantity} · {item.category}
                            </p>
                          </div>
                          <button
                            className="icon-button"
                            aria-label={`Delete ${item.name}`}
                            onClick={() =>
                              update((s) => {
                                const l = s.lists.find(
                                  (x) => x.id === list.id,
                                )!;
                                l.items = l.items.filter(
                                  (x) => x.id !== item.id,
                                );
                                return s;
                              })
                            }
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      ))
                    )}
                    <div className="button-row">
                      <Button
                        onClick={() => {
                          update((s) => {
                            s.lists.find((x) => x.id === list.id)!.completedAt =
                              today;
                            return s;
                          });
                          notify("Shopping complete. Want to log the spend?");
                          open("transaction");
                        }}
                      >
                        <CheckCheck size={16} />
                        Finish shopping
                      </Button>
                    </div>
                  </section>
                );
              })()}
            </>
          )}
          {tab === "wardrobe" && (
            <>
              <div className="notice">
                Pick pieces for today’s outfit. Laundry items stay out of the
                way.
              </div>
              <div className="cards-grid">
                {state.wardrobe.map((g) => (
                  <section className="card garment" key={g.id}>
                    <div
                      className="garment-art"
                      style={{ background: g.color + "22", color: g.color }}
                    >
                      <Shirt size={60} />
                    </div>
                    <h3>{g.name}</h3>
                    <p>
                      {g.category} · worn {g.wears} times
                    </p>
                    <div className="button-row">
                      <Button
                        secondary
                        onClick={() =>
                          update((s) => {
                            const ids = s.outfits[today] ?? [];
                            s.outfits[today] = ids.includes(g.id)
                              ? ids.filter((x) => x !== g.id)
                              : [...ids, g.id];
                            return s;
                          })
                        }
                      >
                        {state.outfits[today]?.includes(g.id)
                          ? "✓ Picked"
                          : "Pick outfit"}
                      </Button>
                      <button
                        className="text-button"
                        onClick={() =>
                          update((s) => {
                            const item = s.wardrobe.find((x) => x.id === g.id)!;
                            item.laundry = !item.laundry;
                            return s;
                          })
                        }
                      >
                        {g.laundry ? "Mark clean" : "To laundry"}
                      </button>
                    </div>
                  </section>
                ))}
              </div>
              {state.wardrobe.length === 0 && (
                <Empty
                  title="A wardrobe with a little intention."
                  description="Add your favourite pieces, plan outfits and keep laundry simple."
                />
              )}
              {!!state.outfits[today]?.length && (
                <Button
                  onClick={() => {
                    update((s) => logWear(s, today));
                    notify("Outfit worn. Looking like you.");
                  }}
                >
                  Log today’s wear
                  <Check size={16} />
                </Button>
              )}
            </>
          )}
          {tab === "events" && (
            <div className="cards-grid">
              {state.events.length === 0 ? (
                <Empty
                  title="Something good to look forward to."
                  description="Birthdays, anniversaries, trips and everyday milestones."
                />
              ) : (
                state.events.map((e) => {
                  const next = nextOccurrence(e, now);
                  return (
                    <section className="card padded event-tile" key={e.id}>
                      <div className="section-title">
                        <span className="pill">{e.category}</span>
                        <button
                          className="icon-button"
                          aria-label={`Delete ${e.title}`}
                          onClick={() =>
                            update((s) => ({
                              ...s,
                              events: s.events.filter((x) => x.id !== e.id),
                            }))
                          }
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                      <div className="big-number">
                        {Math.abs(Math.ceil((+next - +now) / 86400000))}
                        <small> days {next < now ? "since" : "to go"}</small>
                      </div>
                      <h2>{e.title}</h2>
                      <p>
                        {next.toLocaleString("en-US", { timeZone: e.timezone })}
                      </p>
                      <small>
                        {e.timezone} · {e.recurrence} · Private
                      </small>
                      <p className="muted">
                        Reminder rules saved:{" "}
                        {e.reminders.map((n) => `${n / 1440}d`).join(", ")}.
                        Delivery needs backend setup.
                      </p>
                    </section>
                  );
                })
              )}
            </div>
          )}
          {tab === "finance" && (
            <>
              {currencyTotals(state.transactions, today.slice(0, 7)).map(
                (t) => (
                  <div key={t.currency}>
                    <div className="section-title">
                      <h3>{t.currency} · This month</h3>
                      <span className="muted">Currencies kept separate</span>
                    </div>
                    <div className="metrics">
                      <Metric
                        label="Coming in"
                        value={t.income.toLocaleString()}
                        suffix={t.currency}
                      />
                      <Metric
                        label="Going out"
                        value={t.expense.toLocaleString()}
                        suffix={t.currency}
                      />
                      <Metric
                        label="Set aside"
                        value={t.saving.toLocaleString()}
                        suffix={t.currency}
                      />
                    </div>
                  </div>
                ),
              )}
              <div className="section-title spaced">
                <h2>Little goals, bigger possibilities</h2>
                <button className="text-button" onClick={() => open("goal")}>
                  <Plus size={15} />
                  Savings goal
                </button>
              </div>
              <div className="cards-grid">
                {state.goals.map((g) => (
                  <section className="card padded" key={g.id}>
                    <h3>{g.name}</h3>
                    <p>
                      {g.current.toLocaleString()} / {g.target.toLocaleString()}{" "}
                      {g.currency}
                    </p>
                    <div className="bar">
                      <i
                        style={{
                          width: `${Math.min(100, (g.current / g.target) * 100)}%`,
                        }}
                      />
                    </div>
                    <Button
                      secondary
                      onClick={() => open("contribute:" + g.id)}
                    >
                      Add to savings
                      <Plus size={15} />
                    </Button>
                  </section>
                ))}
              </div>
              <div className="section-title spaced">
                <h2>Recent entries</h2>
              </div>
              <section className="card padded">
                {state.transactions.length === 0 ? (
                  <p className="muted">Your first entry is a little clarity.</p>
                ) : (
                  state.transactions
                    .slice()
                    .reverse()
                    .map((t) => (
                      <div className="list-row" key={t.id}>
                        <span
                          className={
                            "module-icon " +
                            (t.kind === "expense" ? "finance" : "meals")
                          }
                        >
                          {t.kind === "expense" ? (
                            <ArrowUpRight size={19} />
                          ) : (
                            <ArrowDownLeft size={19} />
                          )}
                        </span>
                        <div className="grow">
                          <strong>{t.name}</strong>
                          <p>
                            {t.date} · {t.category} · {t.kind}
                          </p>
                        </div>
                        <strong>
                          {t.amount.toLocaleString()} {t.currency}
                        </strong>
                        <button
                          className="icon-button"
                          aria-label={`Delete ${t.name}`}
                          onClick={() =>
                            update((s) => ({
                              ...s,
                              transactions: s.transactions.filter(
                                (x) => x.id !== t.id,
                              ),
                            }))
                          }
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    ))
                )}
              </section>
            </>
          )}
          {tab === "travel" && (
            <>
              <section className="card padded">
                <div className="section-title">
                  <div>
                    <h2>A check-in, on your terms.</h2>
                    <p>
                      We only get your location when you tap Update. Never in
                      the background.
                    </p>
                  </div>
                  <Button onClick={() => open("checkin")}>
                    <MapPin size={16} />
                    Update location
                  </Button>
                </div>
                {state.checkins
                  .filter((c) => Date.parse(c.expiresAt) > +now)
                  .map((c) => (
                    <div className="list-row" key={c.id}>
                      <MapPin size={18} />
                      <div className="grow">
                        <strong>{c.label}</strong>
                        <p>
                          {c.note} · {c.precision} · Private · expires{" "}
                          {new Date(c.expiresAt).toLocaleTimeString()}
                        </p>
                      </div>
                      <button
                        className="text-button"
                        onClick={() =>
                          update((s) => ({
                            ...s,
                            checkins: s.checkins.filter((x) => x.id !== c.id),
                          }))
                        }
                      >
                        Remove
                      </button>
                    </div>
                  ))}
              </section>
              <div className="section-title spaced">
                <h2>Trips & little escapes</h2>
              </div>
              <div className="cards-grid">
                {state.trips.map((t) => (
                  <section className="card padded" key={t.id}>
                    <span className="module-icon travel">
                      <Compass size={22} />
                    </span>
                    <h2>{t.title}</h2>
                    <p>{t.places}</p>
                    <small>
                      {t.start} → {t.end}
                    </small>
                    <p>{t.notes}</p>
                  </section>
                ))}
              </div>
              <div className="section-title spaced">
                <h2>On the road</h2>
                <div className="button-row">
                  <Button secondary onClick={() => open("vehicle")}>
                    Add vehicle
                    <Plus size={15} />
                  </Button>
                  <Button secondary onClick={() => open("drive")}>
                    Log drive
                    <Plus size={15} />
                  </Button>
                </div>
              </div>
              {state.vehicles.map((v) => (
                <div className="card list-row" key={v.id}>
                  <Compass size={20} />
                  <div className="grow">
                    <h3>{v.name}</h3>
                    <p>
                      {v.kind} · {v.odometer} km odometer
                    </p>
                  </div>
                </div>
              ))}
              {state.drives.map((d) => (
                <div className="card list-row" key={d.id}>
                  <MapPin size={18} />
                  <div className="grow">
                    <h3>
                      {d.from} → {d.to}
                    </h3>
                    <p>
                      {d.date} · {d.km} km · {d.minutes} min · {d.cost}{" "}
                      {d.currency}
                    </p>
                  </div>
                </div>
              ))}
            </>
          )}
          {tab === "circles" && (
            <>
              <CloudCircles
                backend={backend.current}
                workouts={state.workouts}
                notify={notify}
              />
              <div className="notice">
                <ShieldCheck size={18} />
                Circles grant nothing by default. These are local drafts;
                invites and shared feeds need the connected backend.
              </div>
              {state.circles.length === 0 ? (
                <Empty
                  title="A little support goes a long way."
                  description="Create a circle for family, friends or gym buddies. Decide exactly what to share."
                  action={
                    <Button onClick={() => open("circle")}>
                      Create a circle
                      <Plus size={15} />
                    </Button>
                  }
                />
              ) : (
                state.circles.map((c) => (
                  <section className="card padded" key={c.id}>
                    <div className="section-title">
                      <div>
                        <h2>{c.name}</h2>
                        <p>{c.description}</p>
                      </div>
                      <span className="pill">Private draft</span>
                    </div>
                    <h3>Your sharing choices</h3>
                    <div className="sharing-matrix">
                      {state.profile.enabled
                        .filter((m) => m !== "custom")
                        .map((m) => {
                          const grant = state.grants.find(
                            (g) =>
                              g.circle === c.id && g.module === m && !g.revoked,
                          );
                          const I = icons[m];
                          return (
                            <div className="list-row" key={m}>
                              <span className={"module-icon " + m}>
                                <I size={18} />
                              </span>
                              <div className="grow">
                                <strong>{names[m]}</strong>
                                <p>
                                  {grant
                                    ? `${grant.level} · ${grant.detail} only`
                                    : "Only you. Nothing shared."}
                                </p>
                              </div>
                              {grant ? (
                                <button
                                  className="text-button"
                                  onClick={() => {
                                    update((s) => ({
                                      ...s,
                                      grants: s.grants.map((g) =>
                                        g.id === grant.id
                                          ? { ...g, revoked: true }
                                          : g,
                                      ),
                                    }));
                                    notify("Sharing revoked.");
                                  }}
                                >
                                  Revoke
                                </button>
                              ) : (
                                <button
                                  className="text-button"
                                  onClick={() => {
                                    setSelectedCircle(c.id);
                                    open("grant:" + m);
                                  }}
                                >
                                  Choose access
                                  <Plus size={14} />
                                </button>
                              )}
                            </div>
                          );
                        })}
                    </div>
                  </section>
                ))
              )}
            </>
          )}
          {tab === "review" && (
            <>
              <div className="metrics">
                <Metric
                  label="Workouts this week"
                  value={String(
                    state.workouts.filter(
                      (w) =>
                        Date.parse(w.date) >= Date.parse(today) - 6 * 86400000,
                    ).length,
                  )}
                  suffix="sessions"
                />
                <Metric
                  label="Routine streak"
                  value={String(flame)}
                  suffix="days"
                />
                <Metric
                  label="Personal check-ins"
                  value={String(
                    state.trackers.reduce(
                      (n, t) =>
                        n +
                        t.entries.filter(
                          (e) =>
                            Date.parse(e.date) >=
                            Date.parse(today) - 6 * 86400000,
                        ).length,
                      0,
                    ),
                  )}
                  suffix="entries"
                />
              </div>
              <section className="card padded">
                <h2>Progress has many shapes.</h2>
                <p>
                  Your logs are a record, not a grade. Notice what worked. Make
                  room for what’s next.
                </p>
                <div className="week-editor">
                  {Array.from({ length: 7 }, (_, i) => {
                    const d = new Date(today + "T12:00Z");
                    d.setUTCDate(d.getUTCDate() - 6 + i);
                    const date = d.toISOString().slice(0, 10),
                      day = state.days[date];
                    return (
                      <div key={date}>
                        <strong>
                          {d.toLocaleDateString("en-US", { weekday: "short" })}
                        </strong>
                        <span className="big-number">
                          {day ? progress(day) : 0}
                          <small>%</small>
                        </span>
                      </div>
                    );
                  })}
                </div>
                <Button
                  secondary
                  onClick={() => {
                    const date = Object.keys(state.days)
                      .sort()
                      .reverse()
                      .find(
                        (d) =>
                          d < today &&
                          !state.days[d].repaired &&
                          progress(state.days[d]) < 100,
                      );
                    if (!date) {
                      notify("No missed day to repair.");
                      return;
                    }
                    const next = repairDay(state, date, today) as AppState;
                    if (next === state)
                      notify(
                        "Repair needs today’s required blocks plus one bonus, within 48 hours. One free repair per month.",
                      );
                    else {
                      setState(next);
                      notify("Streak repaired. Welcome back.");
                    }
                  }}
                >
                  Use a gentle repair
                  <Leaf size={16} />
                </Button>
              </section>
            </>
          )}
          {tab === "settings" && (
            <>
              <section className="card padded">
                <h2>Make it feel like you.</h2>
                <Form
                  onSubmit={(f) => {
                    try {
                      new Intl.DateTimeFormat("en", {
                        timeZone: str(f, "timezone"),
                      }).format();
                    } catch {
                      notify("Please enter a valid IANA timezone.");
                      return;
                    }
                    update((s) => ({
                      ...convertWorkoutUnits(s, str(f, "units") as "kg" | "lb"),
                      profile: {
                        ...s.profile,
                        name: str(f, "name"),
                        timezone: str(f, "timezone"),
                        boundary: num(f, "boundary"),
                        units: str(f, "units") as "kg" | "lb",
                        kcal: num(f, "kcal"),
                        protein: num(f, "protein"),
                        water: num(f, "water"),
                        quietStart: str(f, "quietStart"),
                        quietEnd: str(f, "quietEnd"),
                      },
                    }));
                    notify("Preferences saved.");
                  }}
                >
                  <Field
                    name="name"
                    label="Your name"
                    value={state.profile.name}
                  />
                  <Field
                    name="timezone"
                    label="Timezone"
                    value={state.profile.timezone}
                  />
                  <Select
                    name="boundary"
                    label="New day begins at"
                    value={String(state.profile.boundary)}
                    options={Array.from({ length: 7 }, (_, i) => String(i))}
                  />
                  <Select
                    name="units"
                    label="Workout units"
                    value={state.profile.units}
                    options={["kg", "lb"]}
                  />
                  <Field
                    name="kcal"
                    label="Daily calorie target"
                    type="number"
                    min={1}
                    value={state.profile.kcal}
                  />
                  <Field
                    name="protein"
                    label="Daily protein target (g)"
                    type="number"
                    min={1}
                    value={state.profile.protein}
                  />
                  <Field
                    name="water"
                    label="Daily water target (ml)"
                    type="number"
                    min={1}
                    value={state.profile.water}
                  />
                  <Field
                    name="quietStart"
                    label="Quiet hours start"
                    type="time"
                    value={state.profile.quietStart}
                  />
                  <Field
                    name="quietEnd"
                    label="Quiet hours end"
                    type="time"
                    value={state.profile.quietEnd}
                  />
                </Form>
              </section>
              <section className="card padded">
                <h2>Keep what serves you.</h2>
                <p>
                  Disabled modules disappear from navigation and future
                  routines.
                </p>
                <div className="module-toggles">
                  {modules.map((m) => (
                    <button
                      className={
                        state.profile.enabled.includes(m) ? "enabled" : ""
                      }
                      key={m}
                      onClick={() =>
                        update((s) => ({
                          ...s,
                          profile: {
                            ...s.profile,
                            enabled: s.profile.enabled.includes(m)
                              ? s.profile.enabled.filter((x) => x !== m)
                              : [...s.profile.enabled, m],
                          },
                        }))
                      }
                    >
                      {names[m]}
                      {state.profile.enabled.includes(m) && <Check size={14} />}
                    </button>
                  ))}
                </div>
              </section>
              <section className="card padded">
                <h2>Your data belongs to you.</h2>
                <CloudBackup
                  backend={backend.current}
                  state={state}
                  onRestore={(data) => {
                    void pauseDeviceSync()
                      .then(() => restore(data))
                      .catch((e) => notify(e.message));
                  }}
                  notify={notify}
                />
                <p>
                  Logs are saved on this device. Cloud backups are explicit and
                  manual. Automatic private sync uploads only after you enable
                  it.
                </p>
                <div className="button-row">
                  <label className="button secondary">
                    Import ZeroHour events
                    <input
                      hidden
                      type="file"
                      accept="application/json"
                      onChange={async (ev) => {
                        const file = ev.target.files?.[0];
                        if (!file) return;
                        try {
                          const events = importZeroHour(
                            JSON.parse(await file.text()),
                            state.profile.timezone,
                          );
                          update((s) => ({
                            ...s,
                            events: [
                              ...s.events,
                              ...events.filter(
                                (e) => !s.events.some((old) => old.id === e.id),
                              ),
                            ],
                          }));
                          notify(
                            `${events.length} ZeroHour events imported privately. Original data is unchanged.`,
                          );
                        } catch (error) {
                          notify(
                            error instanceof Error
                              ? error.message
                              : "Could not import ZeroHour events.",
                          );
                        }
                      }}
                    />
                  </label>
                  <Button secondary onClick={exportData}>
                    <Download size={16} />
                    Export all data
                  </Button>
                  <Button
                    secondary
                    onClick={() => {
                      const url = URL.createObjectURL(
                          new Blob([workspaceCSV(state)], {
                            type: "text/csv;charset=utf-8",
                          }),
                        ),
                        a = document.createElement("a");
                      a.href = url;
                      a.download = "routine-builder-" + today + ".csv";
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                  >
                    Export CSV
                  </Button>
                  <label className="button secondary">
                    Import backup
                    <input
                      type="file"
                      accept="application/json"
                      hidden
                      onChange={async (ev) => {
                        const file = ev.target.files?.[0];
                        if (!file) return;
                        try {
                          const data = parseWorkspace(
                            JSON.parse(await file.text()),
                          );
                          if (
                            data.version !== 1 ||
                            !Array.isArray(data.blocks) ||
                            !data.profile ||
                            !data.days ||
                            !Array.isArray(data.workouts)
                          )
                            throw Error();
                          if (
                            confirm(
                              "Replace this device’s data with this backup?",
                            )
                          ) {
                            await pauseDeviceSync();
                            restore({ ...fresh(), ...data });
                            notify("Backup restored.");
                          }
                        } catch {
                          notify(
                            "That backup is not a valid Routine Builder file.",
                          );
                        }
                      }}
                    />
                  </label>
                  <Button
                    secondary
                    onClick={async () => {
                      if (
                        confirm(
                          "Delete all data on this device? Export a backup first.",
                        )
                      ) {
                        await pauseDeviceSync();
                        restore(fresh());
                        notify("Local workspace cleared.");
                      }
                    }}
                  >
                    Delete local data
                    <Trash2 size={16} />
                  </Button>
                </div>
              </section>
              <section className="card padded">
                <h2>Data sources & licences</h2>
                <p>
                  Exercise text: free-exercise-db, Unlicense (public domain).
                  Images are excluded. Nutrition values are entered by you.
                  Dataset source, licence and checksum are included with the
                  app.
                </p>
              </section>
            </>
          )}
          {tab === "gym" && (
            <GymPlanner state={state} update={update} today={today} />
          )}
          {tab === "meals" && (
            <MealPlanner state={state} update={update} today={today} />
          )}
          {tab === "meals" && <FoodSearch update={update} today={today} />}
          {tab === "groceries" && (
            <Pantry state={state} update={update} today={today} />
          )}
          {tab === "wardrobe" && (
            <WardrobePlanner state={state} update={update} today={today} />
          )}
          {tab === "finance" && (
            <FinancePlanner state={state} update={update} today={today} />
          )}
          {tab === "travel" && (
            <TravelPlanner state={state} update={update} today={today} />
          )}
          {tab === "review" && <ReviewDetails state={state} today={today} />}
          {tab === "circles" && (
            <Challenges backend={backend.current} state={state} today={today} />
          )}
          {(tab === "settings" || tab === "routines") && (
            <RoutinePreferences state={state} update={update} />
          )}
          {tab === "settings" && (
            <PublicSharing backend={backend.current} state={state} />
          )}
          {tab === "today" && state.planning.streakMode === "weekly" && (
            <section className="card padded">
              <h3>Your weekly rhythm</h3>
              <p>
                {
                  weekProgress(state.days, today, state.planning.weeklyGoal)
                    .completed
                }{" "}
                / {state.planning.weeklyGoal} complete days this week ·{" "}
                {weeklyStreak(state.days, today, state.planning.weeklyGoal)}{" "}
                week streak
              </p>
            </section>
          )}
          <div hidden={tab !== "settings"}>
            <RecordSyncPanel
              backend={backend.current}
              state={state}
              onRestore={restore}
            />
          </div>
          <div hidden={tab !== "groceries"}>
            <SharedGroceries backend={backend.current} state={state} />
          </div>
          <ReminderSettings
            backend={backend.current}
            state={state}
            update={update}
            visible={tab === "settings"}
          />
          {(tab === "circles" || tab === "travel") && (
            <CheckinSharing backend={backend.current} state={state} />
          )}
          <footer>
            <Leaf size={13} />
            <span>A little structure. A lot of room to be you.</span>
            <span>Routine Builder · Local-first preview</span>
          </footer>
        </div>
      </main>
      {modal && (
        <div className="modal-backdrop" onClick={() => setModal(null)}>
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="section-title">
              <h2 id="modal-title">
                {(
                  {
                    block: "Make room for something",
                    tracker: "A tracker, made by you",
                    "tracker-entry": "A little check-in",
                    meal: "Fuel for your day",
                    list: "A fresh list",
                    grocery: "Add an essential",
                    garment: "A piece of your wardrobe",
                    event: "Something to look forward to",
                    transaction: "A little money clarity",
                    goal: "Something to save for",
                    trip: "Your next little journey",
                    vehicle: "Your wheels",
                    drive: "A little road log",
                    circle: "Your people, your circle",
                    checkin: "A check-in, on your terms",
                    exercise: "Make your next move",
                    plates: "Plate calculator",
                    templates: "Find your starting rhythm",
                    account: "Your personal space",
                    notifications: "Thoughtful reminders",
                  } as Record<string, string>
                )[modal] ??
                  (modal.startsWith("grant:")
                    ? "Choose exactly what to share"
                    : "Add a little to your goal")}
              </h2>
              <button
                className="icon-button"
                aria-label="Close dialog"
                onClick={() => setModal(null)}
              >
                <X size={20} />
              </button>
            </div>
            {(modal === "block" ||
              modal === "today-block" ||
              modal.startsWith("block:")) && (
              <RoutineEditor
                oneOff={modal === "today-block"}
                existing={state.blocks.find(
                  (b) => b.id === modal.split(":")[1],
                )}
                enabled={state.profile.enabled}
                trackers={state.trackers}
                onSave={(block) => {
                  if (!block.days.length) {
                    notify("Choose at least one day.");
                    return;
                  }
                  update((s) => {
                    if (modal === "today-block")
                      s.days[today].blocks.push({
                        ...block,
                        status: "pending",
                      });
                    else {
                      const i = s.blocks.findIndex((b) => b.id === block.id);
                      if (i >= 0) s.blocks[i] = block;
                      else s.blocks.push(block);
                    }
                    return s;
                  });
                  close(
                    modal === "today-block"
                      ? "A little room made in today’s rhythm."
                      : "Your future rhythm is updated.",
                  );
                }}
              />
            )}
            {modal === "tracker" && (
              <TrackerBuilder
                onSave={(tracker, addRoutine) => {
                  update((s) => ({
                    ...s,
                    trackers: [...s.trackers, tracker],
                    blocks: addRoutine
                      ? [
                          ...s.blocks,
                          {
                            id: uid(),
                            title: tracker.name,
                            module: "custom",
                            time: "09:00",
                            required: false,
                            days: [0, 1, 2, 3, 4, 5, 6],
                            trackerId: tracker.id,
                            fieldId: tracker.fields[0].id,
                            target: tracker.goal || 1,
                          },
                        ]
                      : s.blocks,
                  }));
                  close();
                  setTab("trackers");
                }}
              />
            )}
            {modal === "edit-tracker" && (
              <TrackerBuilder
                existing={state.trackers.find((t) => t.id === selectedTracker)}
                onSave={(tracker, addRoutine) => {
                  update((s) => ({
                    ...s,
                    trackers: s.trackers.map((t) =>
                      t.id === tracker.id ? tracker : t,
                    ),
                    blocks: addRoutine
                      ? [
                          ...s.blocks,
                          {
                            id: uid(),
                            title: tracker.name,
                            module: "custom",
                            time: "09:00",
                            required: false,
                            days: [0, 1, 2, 3, 4, 5, 6],
                            trackerId: tracker.id,
                            fieldId: tracker.fields[0].id,
                            target: tracker.goal || 1,
                          },
                        ]
                      : s.blocks,
                  }));
                  close();
                }}
              />
            )}
            {modal === "tracker-entry" &&
              (() => {
                const t = state.trackers.find((x) => x.id === selectedTracker);
                return (
                  t && (
                    <Form
                      onSubmit={(f) => {
                        update((s) => {
                          s.trackers
                            .find((x) => x.id === t.id)!
                            .entries.unshift({
                              id: uid(),
                              date: today,
                              values: Object.fromEntries(
                                t.fields.map((field) => [
                                  field.id,
                                  str(f, field.id),
                                ]),
                              ),
                            });
                          return s;
                        });
                        close();
                      }}
                    >
                      {t.fields.map((field) =>
                        field.type === "boolean" ? (
                          <Select
                            key={field.id}
                            name={field.id}
                            label={field.name}
                            options={["Yes", "No"]}
                          />
                        ) : (
                          <Field
                            key={field.id}
                            name={field.id}
                            label={
                              field.name +
                              (field.unit ? ` (${field.unit})` : "")
                            }
                            type={field.type === "number" ? "number" : "text"}
                          />
                        ),
                      )}
                    </Form>
                  )
                );
              })()}
            {modal === "meal" && (
              <Form
                onSubmit={(f) => {
                  update((s) => ({
                    ...s,
                    meals: [
                      ...s.meals,
                      {
                        id: uid(),
                        date: today,
                        name: str(f, "name"),
                        type: str(f, "type"),
                        kcal: num(f, "kcal"),
                        protein: num(f, "protein"),
                        carbs: num(f, "carbs"),
                        fat: num(f, "fat"),
                      },
                    ],
                  }));
                  close();
                }}
              >
                <Field
                  name="name"
                  label="What’s on your plate?"
                  placeholder="Dal, rice and a little comfort"
                />
                <Select
                  name="type"
                  label="Meal"
                  options={["Breakfast", "Lunch", "Dinner", "Snack"]}
                />
                <Field name="kcal" label="Calories (kcal)" type="number" />
                <Field name="protein" label="Protein (g)" type="number" />
                <Field name="carbs" label="Carbs (g)" type="number" value={0} />
                <Field name="fat" label="Fat (g)" type="number" value={0} />
              </Form>
            )}
            {modal === "list" && (
              <Form
                onSubmit={(f) => {
                  const id = uid();
                  update((s) => ({
                    ...s,
                    lists: [
                      ...s.lists,
                      { id, name: str(f, "name"), items: [] },
                    ],
                  }));
                  setSelectedList(id);
                  close();
                }}
              >
                <Field
                  name="name"
                  label="List name"
                  placeholder="Weekly essentials"
                />
              </Form>
            )}
            {modal === "grocery" && (
              <Form
                onSubmit={(f) => {
                  update((s) => {
                    s.lists
                      .find((l) => l.id === selectedList)!
                      .items.push({
                        id: uid(),
                        name: str(f, "name"),
                        quantity: str(f, "quantity"),
                        category: str(f, "category"),
                        checked: false,
                      });
                    return s;
                  });
                  close();
                }}
              >
                <Field name="name" label="What do you need?" />
                <Field name="quantity" label="Quantity" value="1" />
                <Select
                  name="category"
                  label="Aisle"
                  options={[
                    "Produce",
                    "Dairy",
                    "Pantry",
                    "Frozen",
                    "Household",
                    "Other",
                  ]}
                />
              </Form>
            )}
            {modal === "garment" && (
              <Form
                onSubmit={(f) => {
                  update((s) => ({
                    ...s,
                    wardrobe: [
                      ...s.wardrobe,
                      {
                        id: uid(),
                        name: str(f, "name"),
                        category: str(f, "category"),
                        color: str(f, "color"),
                        wears: 0,
                        laundry: false,
                      },
                    ],
                  }));
                  close();
                }}
              >
                <Field name="name" label="Piece name" />
                <Select
                  name="category"
                  label="Category"
                  options={["Top", "Bottom", "Shoes", "Outerwear", "Accessory"]}
                />
                <Field
                  name="color"
                  label="Color"
                  type="color"
                  value="#bea1de"
                />
              </Form>
            )}
            {modal === "event" && (
              <Form
                onSubmit={(f) => {
                  let at: Date;
                  try {
                    at = zonedDateTime(str(f, "at"), str(f, "timezone"));
                  } catch (error) {
                    notify(
                      error instanceof Error
                        ? error.message
                        : "Choose a valid date and timezone.",
                    );
                    return;
                  }
                  if (!Number.isFinite(+at)) {
                    notify("Choose a valid date.");
                    return;
                  }
                  update((s) => ({
                    ...s,
                    events: [
                      ...s.events,
                      {
                        id: uid(),
                        title: str(f, "title"),
                        at: at.toISOString(),
                        timezone: str(f, "timezone"),
                        category: str(f, "category"),
                        recurrence: str(f, "recurrence") as "none",
                        visibility: "private",
                        reminders: [10080, 1440, 0],
                      },
                    ],
                  }));
                  close();
                }}
              >
                <Field name="title" label="What are you looking forward to?" />
                <Field
                  name="at"
                  label="When (in the event timezone)"
                  type="datetime-local"
                />
                <Field
                  name="timezone"
                  label="Event timezone"
                  value={state.profile.timezone}
                />
                <Select
                  name="category"
                  label="A kind of moment"
                  options={[
                    "Birthday",
                    "Anniversary",
                    "Trip",
                    "Movie",
                    "Exam",
                    "Custom",
                  ]}
                />
                <Select
                  name="recurrence"
                  label="Repeat"
                  options={["none", "yearly", "monthly", "weekly"]}
                />
                <p className="field full">
                  Private by default. Reminder offsets are saved for 7 days, 1
                  day and day-of; delivery requires service configuration.
                </p>
              </Form>
            )}
            {modal === "transaction" && (
              <Form
                onSubmit={(f) => {
                  update((s) => ({
                    ...s,
                    transactions: [
                      ...s.transactions,
                      {
                        id: uid(),
                        date: today,
                        name: str(f, "name"),
                        amount: num(f, "amount"),
                        currency: str(f, "currency") as "USD",
                        kind: str(f, "kind") as "expense",
                        category: str(f, "category"),
                      },
                    ],
                  }));
                  close();
                }}
              >
                <Field name="name" label="A little note" />
                <Field name="amount" label="Amount" type="number" min={0.01} />
                <Select
                  name="currency"
                  label="Currency"
                  options={["USD", "INR"]}
                />
                <Select
                  name="kind"
                  label="Entry type"
                  options={["expense", "income", "saving"]}
                />
                <Select
                  name="category"
                  label="Category"
                  options={[
                    "Groceries",
                    "Food out",
                    "Transport",
                    "Gym",
                    "Shopping",
                    "Rent",
                    "Salary",
                    "Savings",
                    "Other",
                  ]}
                />
              </Form>
            )}
            {modal === "goal" && (
              <Form
                onSubmit={(f) => {
                  update((s) => ({
                    ...s,
                    goals: [
                      ...s.goals,
                      {
                        id: uid(),
                        name: str(f, "name"),
                        target: num(f, "target"),
                        current: 0,
                        currency: str(f, "currency") as "USD",
                      },
                    ],
                  }));
                  close();
                }}
              >
                <Field name="name" label="What are you saving for?" />
                <Field
                  name="target"
                  label="Target amount"
                  type="number"
                  min={1}
                />
                <Select
                  name="currency"
                  label="Currency"
                  options={["USD", "INR"]}
                />
              </Form>
            )}
            {modal.startsWith("contribute:") && (
              <Form
                onSubmit={(f) => {
                  update((s) => {
                    const g = s.goals.find(
                      (x) => x.id === modal.split(":")[1],
                    )!;
                    g.current += num(f, "amount");
                    s.transactions.push({
                      id: uid(),
                      date: today,
                      name: g.name,
                      amount: num(f, "amount"),
                      currency: g.currency,
                      kind: "saving",
                      category: "Savings",
                    });
                    return s;
                  });
                  close();
                }}
              >
                <Field
                  name="amount"
                  label="Amount to set aside"
                  type="number"
                  min={0.01}
                />
              </Form>
            )}
            {modal === "trip" && (
              <Form
                onSubmit={(f) => {
                  if (str(f, "end") < str(f, "start")) {
                    notify("End date should be after the start.");
                    return;
                  }
                  update((s) => ({
                    ...s,
                    trips: [
                      ...s.trips,
                      {
                        id: uid(),
                        title: str(f, "title"),
                        start: str(f, "start"),
                        end: str(f, "end"),
                        places: str(f, "places"),
                        notes: str(f, "notes"),
                      },
                    ],
                  }));
                  close();
                }}
              >
                <Field name="title" label="Trip name" />
                <Field name="places" label="Places" />
                <Field name="start" label="Starts" type="date" />
                <Field name="end" label="Ends" type="date" />
                <Field name="notes" label="Notes" required={false} />
              </Form>
            )}
            {modal === "vehicle" && (
              <Form
                onSubmit={(f) => {
                  update((s) => ({
                    ...s,
                    vehicles: [
                      ...s.vehicles,
                      {
                        id: uid(),
                        name: str(f, "name"),
                        kind: str(f, "kind") as "car",
                        odometer: num(f, "odometer"),
                      },
                    ],
                  }));
                  close();
                }}
              >
                <Field name="name" label="Vehicle name" />
                <Select name="kind" label="Kind" options={["car", "bike"]} />
                <Field
                  name="odometer"
                  label="Odometer (km)"
                  type="number"
                  value={0}
                />
              </Form>
            )}
            {modal === "drive" &&
              (state.vehicles.length === 0 ? (
                <Empty
                  title="Add your wheels first."
                  description="A vehicle keeps your driving history together."
                  action={
                    <Button onClick={() => open("vehicle")}>Add vehicle</Button>
                  }
                />
              ) : (
                <Form
                  onSubmit={(f) => {
                    update((s) => {
                      const v = s.vehicles.find(
                        (v) => v.name === str(f, "vehicle"),
                      )!;
                      v.odometer += num(f, "km");
                      s.drives.push({
                        id: uid(),
                        date: today,
                        vehicleId: v.id,
                        from: str(f, "from"),
                        to: str(f, "to"),
                        km: num(f, "km"),
                        minutes: num(f, "minutes"),
                        cost: num(f, "cost"),
                        currency: str(f, "currency") as "USD",
                      });
                      if (num(f, "cost") > 0)
                        s.transactions.push({
                          id: uid(),
                          date: today,
                          name: `Drive: ${str(f, "from")} → ${str(f, "to")}`,
                          amount: num(f, "cost"),
                          currency: str(f, "currency") as "USD",
                          kind: "expense",
                          category: "Transport",
                        });
                      return s;
                    });
                    close();
                  }}
                >
                  <Select
                    name="vehicle"
                    label="Vehicle"
                    options={state.vehicles.map((v) => v.name)}
                  />
                  <Field name="from" label="From" />
                  <Field name="to" label="To" />
                  <Field name="km" label="Distance (km)" type="number" />
                  <Field
                    name="minutes"
                    label="Duration (minutes)"
                    type="number"
                  />
                  <Field
                    name="cost"
                    label="Fuel / charge cost"
                    type="number"
                    value={0}
                  />
                  <Select
                    name="currency"
                    label="Currency"
                    options={["USD", "INR"]}
                  />
                </Form>
              ))}
            {modal === "checkin" && (
              <>
                <p className="notice">
                  We only get your location when you tap Update. We never track
                  you in the background. This check-in stays private.
                </p>
                <Form onSubmit={checkin} submit="Update location">
                  <Field
                    name="label"
                    label="Place label"
                    placeholder="At home, at the gym, landed safely…"
                  />
                  <Field name="note" label="A little note" required={false} />
                  <Select
                    name="precision"
                    label="Precision"
                    value="area"
                    options={["area", "label", "exact"]}
                  />
                  <Select
                    name="hours"
                    label="Expires in (hours)"
                    value="4"
                    options={["1", "4", "24"]}
                  />
                </Form>
              </>
            )}
            {modal === "circle" && (
              <Form
                onSubmit={(f) => {
                  update((s) => ({
                    ...s,
                    circles: [
                      ...s.circles,
                      {
                        id: uid(),
                        name: str(f, "name"),
                        description: str(f, "description"),
                        members: [],
                      },
                    ],
                  }));
                  close("Circle draft saved. Nothing is shared by default.");
                }}
              >
                <Field
                  name="name"
                  label="Circle name"
                  placeholder="Family, gym buddies, roommates…"
                />
                <Field
                  name="description"
                  label="A few words"
                  required={false}
                />
              </Form>
            )}
            {modal.startsWith("grant:") && (
              <>
                <p className="notice">
                  {state.circles.find((c) => c.id === selectedCircle)?.name}{" "}
                  will be allowed access only to{" "}
                  {names[modal.split(":")[1] as Module]}. Other modules stay
                  private. This is a draft until cloud sharing is enabled.
                </p>
                <Form
                  onSubmit={(f) => {
                    const module = modal.split(":")[1] as Module;
                    if (
                      module === "finance" &&
                      str(f, "detail") === "full" &&
                      !confirm(
                        "Full finance sharing exposes individual transactions. Save this explicit permission?",
                      )
                    )
                      return;
                    update((s) => ({
                      ...s,
                      grants: [
                        ...s.grants,
                        {
                          id: uid(),
                          owner: "local",
                          circle: selectedCircle,
                          module,
                          level: str(f, "level") as Grant["level"],
                          detail: str(f, "detail") as Grant["detail"],
                        },
                      ],
                    }));
                    close();
                  }}
                >
                  <Select
                    name="level"
                    label="Access level"
                    options={["view", "nudge", "edit"]}
                  />
                  <Select
                    name="detail"
                    label="Detail shared"
                    options={["summary", "full"]}
                  />
                </Form>
              </>
            )}
            {modal === "exercise" && (
              <>
                <div className="search-field">
                  <Search size={17} />
                  <input
                    placeholder="Find your exercise"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
                <div className="exercise-picker">
                  {exercises
                    .filter((e) =>
                      (e.name + " " + e.muscle)
                        .toLowerCase()
                        .includes(search.toLowerCase()),
                    )
                    .map((e) => (
                      <button
                        key={e.name}
                        onClick={() => {
                          update((s) => {
                            const previous = s.workouts
                              .flatMap((w) => w.exercises)
                              .find((x) => x.name === e.name);
                            s.activeWorkout!.exercises.push({
                              id: uid(),
                              name: e.name,
                              muscle: e.muscle,
                              sets: previous
                                ? previous.sets.map((x) => ({
                                    ...x,
                                    id: uid(),
                                    done: false,
                                  }))
                                : Array.from({ length: 3 }, () => ({
                                    id: uid(),
                                    weight: 0,
                                    reps: 8,
                                    done: false,
                                    warmup: false,
                                  })),
                            });
                            return s;
                          });
                          setSearch("");
                          close("Exercise added.");
                        }}
                      >
                        <span className="module-icon gym">
                          <Dumbbell size={17} />
                        </span>
                        <span>
                          <strong>{e.name}</strong>
                          <small>
                            {e.muscle} · {e.equipment}
                          </small>
                        </span>
                        <Plus size={17} />
                      </button>
                    ))}
                </div>
                <Form
                  onSubmit={(f) => {
                    update((s) => {
                      s.activeWorkout!.exercises.push({
                        id: uid(),
                        name: str(f, "name"),
                        muscle: "Custom",
                        sets: [
                          {
                            id: uid(),
                            weight: 0,
                            reps: 8,
                            done: false,
                            warmup: false,
                          },
                        ],
                      });
                      return s;
                    });
                    close();
                  }}
                  submit="Add custom exercise"
                >
                  <Field name="name" label="Or add your own exercise" />
                </Form>
              </>
            )}
            {modal === "plates" && <PlateCalculator />}
            {modal === "templates" && (
              <div className="template-list">
                {[
                  "Student Week",
                  "Push / Pull / Legs",
                  "Sunday Reset",
                  "Sleep & Study",
                ].map((name, i) => (
                  <button
                    className="card padded"
                    key={name}
                    onClick={() => {
                      update((s) => ({
                        ...s,
                        blocks: [
                          ...s.blocks,
                          {
                            id: uid(),
                            title: [
                              "Read something that matters",
                              "Make time to train",
                              "Reset your space",
                              "Wind down without a screen",
                            ][i],
                            module: i === 1 ? "gym" : "custom",
                            time: i === 3 ? "22:00" : "18:00",
                            required: true,
                            days: i === 2 ? [0] : [1, 2, 3, 4, 5],
                          },
                        ],
                      }));
                      close(
                        "Starter block added. Adjust the rhythm to fit your life.",
                      );
                    }}
                  >
                    <h3>{name}</h3>
                    <p>An original starting point. Yours to change.</p>
                    <ArrowRight size={18} />
                  </button>
                ))}
              </div>
            )}
            {modal === "account" && (
              <>
                <p>
                  Local workspace works without an account. Sign-in needs your
                  account connection. Private record sync can be enabled in
                  Settings.
                </p>
                {sessionEmail ? (
                  <>
                    <p>Signed in as {sessionEmail}</p>
                    <Button
                      secondary
                      onClick={async () => {
                        await backend.current?.auth.signOut();
                        close("Signed out. Local data remains on this device.");
                      }}
                    >
                      Sign out
                    </Button>
                    <Button
                      secondary
                      onClick={async () => {
                        if (
                          prompt(
                            "This deletes your hosted account and all cloud records. Export a backup first. Type DELETE to continue:",
                          ) !== "DELETE"
                        )
                          return;
                        const session =
                          await backend.current?.auth.getSession();
                        const token = session?.data.session?.access_token;
                        if (!token) {
                          notify("Sign in again first.");
                          return;
                        }
                        const result = await fetch("/api/account", {
                          method: "DELETE",
                          headers: {
                            Authorization: `Bearer ${token}`,
                            "Content-Type": "application/json",
                          },
                          body: JSON.stringify({ confirmation: "DELETE" }),
                        });
                        const data = await result.json();
                        if (!result.ok) {
                          notify(data.error);
                          return;
                        }
                        await backend.current?.auth.signOut();
                        close(
                          "Hosted account deleted. Local data remains available for export or deletion in Settings.",
                        );
                      }}
                    >
                      Delete hosted account
                    </Button>
                  </>
                ) : (
                  <Form
                    submit="Email me a sign-in link"
                    onSubmit={async (f) => {
                      if (!backend.current) {
                        notify(
                          "Set the Supabase URL and anon key in apps/web/.env.local first.",
                        );
                        return;
                      }
                      const { error } =
                        await backend.current.auth.signInWithOtp({
                          email: str(f, "email"),
                          options: { emailRedirectTo: location.origin },
                        });
                      if (error) notify(error.message);
                      else
                        close("Check your email for your secure sign-in link.");
                    }}
                  >
                    <Field name="email" type="email" label="Email" />
                  </Form>
                )}
                {!sessionEmail && (
                  <div className="button-row">
                    {(["google", "apple"] as const).map((provider) => (
                      <Button
                        key={provider}
                        secondary
                        onClick={async () => {
                          if (!backend.current) {
                            notify("Connect your account backend first.");
                            return;
                          }
                          const result =
                            await backend.current.auth.signInWithOAuth({
                              provider,
                              options: { redirectTo: location.origin },
                            });
                          if (result.error) notify(result.error.message);
                        }}
                      >
                        Continue with{" "}
                        {provider === "google" ? "Google" : "Apple"}
                      </Button>
                    ))}
                  </div>
                )}
              </>
            )}
            {modal === "notifications" && (
              <>
                <p>
                  Quiet hours: {state.profile.quietStart}–
                  {state.profile.quietEnd} in {state.profile.timezone}. Local
                  rest-timer notifications work while the app is open. Scheduled
                  push and email delivery need backend configuration.
                </p>
                <Button
                  onClick={async () => {
                    if (!("Notification" in window)) {
                      notify("This browser does not support notifications.");
                      return;
                    }
                    const result = await Notification.requestPermission();
                    notify(
                      result === "granted"
                        ? "Rest-timer notifications enabled."
                        : "Notifications remain off.",
                    );
                  }}
                >
                  <Bell size={16} />
                  Enable rest-timer alerts
                </Button>
              </>
            )}
          </section>
        </div>
      )}
      {toast && (
        <div className="toast" role="status">
          <Check size={17} />
          {toast}
        </div>
      )}
    </div>
  );
}
function Metric({
  label,
  value,
  suffix,
  action,
}: {
  label: string;
  value: string;
  suffix: string;
  action?: () => void;
}) {
  return (
    <section className="card metric">
      <span>{label}</span>
      <strong>
        {value}
        <small>{suffix}</small>
      </strong>
      {action && (
        <button className="text-button" onClick={action}>
          <Plus size={14} />
          250 ml
        </button>
      )}
    </section>
  );
}
function PlateCalculator() {
  const [weight, setWeight] = useState(60),
    [bar, setBar] = useState(20);
  const result = plates(weight, bar);
  return (
    <>
      <div className="form-grid">
        <label className="field">
          Target weight (kg)
          <input
            type="number"
            min={0}
            value={weight}
            onChange={(e) => setWeight(Number(e.target.value))}
          />
        </label>

        <label className="field">
          Bar weight (kg)
          <input
            type="number"
            min={0}
            value={bar}
            onChange={(e) => setBar(Number(e.target.value))}
          />
        </label>
      </div>
      <h3>Each side of the bar</h3>
      <div className="plate-display">
        {result.plates.map((p) => (
          <span key={p.weight}>
            {p.count} × {p.weight} kg
          </span>
        ))}
      </div>
      {result.remainder > 0 && (
        <p>{result.remainder} kg cannot be loaded with standard plates.</p>
      )}
      {weight < bar && <p>Target is below the bar weight.</p>}
    </>
  );
}
