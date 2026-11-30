import { useCallback, useEffect, useRef, useState } from "react";
import { deliverEvents } from "../integrations/erp.js";
import type { Connection } from "../integrations/sms.js";
import { erpGateway, gateway, sendWithRetry } from "../integrations/sms.js";
import { api } from "./api.js";
import { localToken, withLinks } from "./links.js";
import { initialState, reducer, type Action, type Message, type State } from "./reducer.js";

export * from "./reducer.js";

export const KEY = "tuuraus-demo-v5";

/** "server": saved in Postgres through the API. "local": browser only (no API, e.g. `npm run dev`). */
export type SyncMode = "connecting" | "server" | "local";
export type SyncStatus = "idle" | "saving" | "error";

/** Actions that only change the view or are handled by a dedicated endpoint, never sent as commands. */
const LOCAL_ONLY = new Set<Action["type"]>(["msgUpdate", "outboxUpdate", "clearError", "reset", "inboundSms"]);

/** The browser-only reducer: the same rules, plus local customer links. */
export const localReduce = (s: State, a: Action): State => withLinks(s, reducer(s, a), localToken);

export function loadLocal(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const st = JSON.parse(raw) as State;
      return { ...st, outbox: st.outbox ?? [], inbox: st.inbox ?? [], messages: st.messages.map((m) => (m.status === "sending" ? { ...m, status: "failed" } : m)) };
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
  const delivering = useRef(false);
  const [erpBusy, setErpBusy] = useState(false);
  /** The waiting events last tried, so a run that changed nothing (e.g. the server is unreachable) is not repeated in a loop. */
  const lastTried = useRef("");


  /** Runs a server call after the ones before it, then adopts the server's answer when nothing else is waiting. */
  const enqueue = useCallback((job: () => Promise<State>): Promise<unknown> => {
    pending.current++;
    setSync("saving");
    return queue.current = queue.current.then(job).then(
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
          enqueue(() => api.command(a, key));
        }
      })
      .catch(() => { early.current = []; if (alive) setMode("local"); });
    return () => { alive = false; };
  }, [set, enqueue]);

  useEffect(() => {
    if (mode !== "server") localStorage.setItem(KEY, JSON.stringify({ ...state, undo: undefined }));
  }, [state, mode]);

  // Browser-only demo: a customer answering in another tab updates this one.
  useEffect(() => {
    if (mode !== "local") return;
    const onStorage = (e: StorageEvent) => { if (e.key === KEY && e.newValue) set(loadLocal()); };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [mode, set]);

  // With the API: while a customer link is unanswered, look for the answer now and then and when the tab gets focus.
  const awaiting = state.messages.some((m) => m.link && !m.reply);
  useEffect(() => {
    if (mode !== "server") return;
    const tick = () => {
      if (pending.current > 0 || document.visibilityState !== "visible") return;
      api.load().then((s) => {
        if (pending.current > 0 || s.log[0]?.id === current.current.log[0]?.id) return;
        confirmed.current = s;
        set(s);
      }).catch(() => undefined);
    };
    const id = awaiting ? window.setInterval(tick, 4000) : undefined;
    window.addEventListener("focus", tick);
    return () => { window.clearInterval(id); window.removeEventListener("focus", tick); };
  }, [mode, awaiting, set]);

  const dispatch = useCallback((a: Action) => {
    if (mode === "connecting") {
      if (a.type !== "inboundSms") early.current.push(a);
      set(reducer(current.current, a));
      return;
    }
    if (mode !== "server") {
      if (a.type === "reset") { gateway.forget(); erpGateway.forget(); }
      if (a.type === "outboxRetry") lastTried.current = "";
      set(localReduce(current.current, a));
      return;
    }
    if (a.type === "reset") { enqueue(() => api.reset()); return; }
    if (a.type === "outboxRetry") lastTried.current = "";
    set(reducer(current.current, a));
    const key = crypto.randomUUID();
    if (a.type === "inboundSms") enqueue(() => api.inbound(a.from, a.text, key));
    else if (!LOCAL_ONLY.has(a.type)) enqueue(() => api.command(a, key));
  }, [mode, set, enqueue]);

  /** Delivers waiting outbox events to the ERP: on the server when there is one, otherwise in the browser. */
  const deliver = useCallback(async (connection: Connection) => {
    const waiting = current.current.outbox.filter((e) => e.status === "pending");
    const sig = `${connection}:${waiting.map((e) => e.id).join(",")}`;
    if (delivering.current || mode === "connecting" || !waiting.length || sig === lastTried.current) return;
    delivering.current = true;
    lastTried.current = sig;
    setErpBusy(true);
    try {
      if (mode === "server") {
        await enqueue(() => api.deliver(connection));
      } else {
        erpGateway.connection = connection;
        erpGateway.latencyMs = 150;
        const updates = await deliverEvents(current.current.outbox, erpGateway, {
          key: (e) => `evt-${e.id}`, baseDelayMs: 300,
          onUpdate: (u) => set(reducer(current.current, u)),
        });
        const summary = updates.find((u) => u.ev);
        if (summary) set(reducer(current.current, summary));
      }
    } finally {
      delivering.current = false;
      setErpBusy(false);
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

  return [state, dispatch, { mode, sync, send, deliver, erpBusy }] as const;
}
