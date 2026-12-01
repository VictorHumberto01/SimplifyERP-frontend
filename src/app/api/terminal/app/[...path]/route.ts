import { createApiProxy } from "@/lib/api-proxy";
import { TERMINAL_SESSION_COOKIE } from "@/lib/session";

// Proxy do terminal: só o que as telas operacionais dos módulos usam.
const forward = createApiProxy({
  sessionCookie: TERMINAL_SESSION_COOKIE,
  allowedPrefixes: ["kitchen", "pos", "inventory"],
});

export const GET = forward;
export const POST = forward;
export const PATCH = forward;
