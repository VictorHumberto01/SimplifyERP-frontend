import { createApiProxy } from "@/lib/api-proxy";
import { SESSION_COOKIE } from "@/lib/session";

// Proxy do painel (sessão de e-mail/senha).
const forward = createApiProxy({
  sessionCookie: SESSION_COOKIE,
  allowedPrefixes: ["menu", "tables", "kitchen", "pos", "inventory", "establishment/team", "establishment/workstations", "establishment/modules", "admin"],
});

export const GET = forward;
export const POST = forward;
export const PUT = forward;
export const PATCH = forward;
export const DELETE = forward;
