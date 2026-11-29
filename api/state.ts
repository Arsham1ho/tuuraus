import { route } from "../server/http.js";
import { getState } from "../server/service.js";

/** GET /api/state – the planner state of this demo session. */
export default route("GET", ({ db, sid }) => getState(db, sid));
