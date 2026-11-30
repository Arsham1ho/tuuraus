import type { IncomingMessage, ServerResponse } from "node:http";
import { newDb } from "pg-mem";
import { fromPool, setDatabase } from "./db.js";

/**
 * Runs the real /api handlers inside the Vite dev or preview server, backed by an
 * in-memory Postgres. `npm run dev:api` gives the full stack locally without a database account.
 */
export async function createDevApi() {
  const mem = newDb();
  const { Pool } = mem.adapters.createPg();
  setDatabase(fromPool(new Pool()));

  type Handler = (req: never, res: never) => unknown;
  const routes: Record<string, Handler> = {
    "/api/state": (await import("../api/state.js")).default,
    "/api/command": (await import("../api/command.js")).default,
    "/api/reset": (await import("../api/reset.js")).default,
    "/api/send": (await import("../api/send.js")).default,
    "/api/health": (await import("../api/health.js")).default,
    "/api/inbound-sms": (await import("../api/inbound-sms.js")).default,
    "/api/deliver": (await import("../api/deliver.js")).default,
    "/api/link": (await import("../api/link.js")).default,
  };

  return async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const path = (req.url ?? "").split("?")[0];
    const handler = routes[path];
    if (!handler) return next();
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const body = raw ? JSON.parse(raw) : undefined;
    const vres = {
      setHeader: (k: string, v: string) => res.setHeader(k, v),
      status(code: number) { res.statusCode = code; return vres; },
      json(data: unknown) { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(data)); return vres; },
    };
    await handler(Object.assign(req, { body }) as never, vres as never);
  };
}
