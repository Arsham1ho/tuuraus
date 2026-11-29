import { useCallback, useEffect, useRef, useState } from "react";
import type { Connection } from "../integrations/sms.js";
import { gateway, sendWithRetry } from "../integrations/sms.js";
import { api } from "./api.js";
import { initialState, reducer, type Action, type Message, type State } from "./reducer.js";

export * from "./reducer.js";

const KEY = "tuuraus-demo-v4";

/** "server": saved in Postgres through the API. "local": browser only (no API, e.g. `npm run dev`). */
export type SyncMode = "connecting" | "server" | "local";
export type SyncStatus = "idle" | "saving" | "error";

/** Actions that only change the view or are handled by a dedicated endpoint, never sent as commands. */
const LOCAL_ONLY = new Set<Action["type"]>(["msgUpdate", "clearError", "reset"]);

function loadLocal(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const st = JSON.parse(raw) as State;
      return { ...st, messages: st.messages.map((m) => (m.status === "sending" ? { ...m, status: "failed" } : m)) };
    }
  } catch {
    /* broken or missing saved state: start fresh */
  }
  return initialState();
}

/**
 * App state. With the API available, every change is shown at once (optimistic)
 * and saved as a command in order; if saving fails the view returns to the last
 * saved state. Without the API the same reducer runs in the browser only.
 */
export function useStore() {
  const [state, setState] = useState<State>(loadLocal);
  const [mode, setMode] = useState<SyncMode>("connecting");
  const [sync, setSync] = useState<SyncStatus>("idle");
  const current = useRef(state);
  const confirmed = useRef<State | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const pending = useRef(0);
  /** Actions made while still connecting; replayed on top of the server state once it arrives. */
  const early = useRef<Action[]>([]);

  const set = useCallback((s: State) => { current.current = s; setState(s); }, []);

  useEffect(() => {
    let alive = true;
    api.load()
      .then((s) => {
        if (!alive) return;
        confirmed.current = s;
        const replay = early.current.filter((a) => !LOCAL_ONLY.has(a.type));
        early.current = [];
        set(replay.reduce(reducer, s));
        setMode("server");
        for (const a of replay) {
          const key = crypto.randomUUID();
          enqueueRef.current?.(() => api.command(a, key));
        }
      })
      .catch(() => { early.current = []; if (alive) setMode("local"); });
    return () => { alive = false; };
  }, [set]);

  useEffect(() => {
    if (mode !== "server") localStorage.setItem(KEY, JSON.stringify({ ...state, undo: undefined }));
  }, [state, mode]);

  /** Runs a server call after the ones before it, then adopts the server's answer when nothing else is waiting. */
  const enqueue = useCallback((job: () => Promise<State>) => {
    pending.current++;
    setSync("saving");
    queue.current = queue.current.then(job).then(
      (s) => {
        confirmed.current = s;
        pending.current--;
        if (pending.current === 0) { set(s); setSync("idle"); }
      },
      () => {
        pending.current--;
        if (confirmed.current) set({ ...confirmed.current, error: { k: "saveFailed" } });
        setSync("error");
      },
    );
  }, [set]);

  const enqueueRef = useRef(enqueue);
  enqueueRef.current = enqueue;

  const dispatch = useCallback((a: Action) => {
    if (mode === "connecting") { early.current.push(a); set(reducer(current.current, a)); return; }
    if (mode !== "server") { set(reducer(current.current, a)); return; }
    if (a.type === "reset") { enqueue(() => api.reset()); return; }
    set(reducer(current.current, a));
    if (!LOCAL_ONLY.has(a.type)) {
      const key = crypto.randomUUID();
      enqueue(() => api.command(a, key));
    }
  }, [mode, set, enqueue]);

  /** Sends one customer message: through the API's provider, or the in-browser one when offline. */
  const send = useCallback(async (m: Message, connection: Connection) => {
    set(reducer(current.current, { type: "msgUpdate", id: m.id, status: "sending", attempts: 1 }));
    if (mode === "server") { enqueue(() => api.send(m.id, connection)); return; }
    const customer = m.data.customer;
    gateway.connection = connection;
    const r = await sendWithRetry(gateway, m.id, {
      onAttempt: (n, res) => {
        if (!res.ok && n < 3) set(reducer(current.current, { type: "msgUpdate", id: m.id, status: "sending", attempts: n + 1, ev: { k: "smsRetry", customer, attempt: n, error: res.error ?? "?" } }));
      },
    });
    set(reducer(current.current, r.ok
      ? { type: "msgUpdate", id: m.id, status: "sent", attempts: r.attempts, ev: r.duplicate ? { k: "smsDuplicate", customer } : { k: "smsSent", customer, attempts: r.attempts } }
      : { type: "msgUpdate", id: m.id, status: "failed", attempts: r.attempts, ev: { k: "smsGaveUp", customer, attempts: r.attempts } }));
  }, [mode, set, enqueue]);

  return [state, dispatch, { mode, sync, send }] as const;
}
