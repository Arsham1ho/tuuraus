import { route } from "../server/http.js";
import { resetSession } from "../server/service.js";

/** POST /api/reset – fresh sample data for this session. */
export default route("POST", ({ db, sid }) => resetSession(db, sid));
