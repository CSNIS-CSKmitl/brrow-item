import PocketBase from "pocketbase";
import { getPocketBaseUrl, adminPocketBase } from "#lib/server/pocketbase";
import { SESSION_COOKIE, getSessionUser, jwtUserId } from "#lib/server/session";
import {
  getUserRoles,
  hasInvalidRoleConfiguration,
  isBorrowlyAdmin,
} from "#lib/roles";
import {
  AppError,
  generateRequestId,
  createHandleError,
  jsonErrorResponse,
  logError,
} from "#lib/server/error";

function isAllowedPathForInvalidRole(pathname, method) {
  if (
    pathname === "/api/auth/logout" ||
    pathname === "/api/session/clear" ||
    pathname === "/api/auth/session" ||
    pathname === "/api/auth/oidc/complete" ||
    pathname === "/api/session"
  ) {
    return true;
  }
  if (pathname === "/api/announcements" && method === "GET") {
    return true;
  }
  if (
    /^\/api\/db\/api\/collections\/users\/(auth-refresh|auth-with-password|auth-with-oauth2|auth-methods)(?:$|\?)/.test(
      pathname,
    )
  ) {
    return true;
  }
  return false;
}

function resolveEmail(record) {
  if (record.email) return record.email;
  if (record.username) return `${record.username}@cskmitl.internal`;
  return "unknown@cskmitl.internal";
}

function resolveRole(record) {
  const roles = getUserRoles(record);
  if (roles.includes("head")) return "head";
  if (roles.includes("super_admin") || roles.includes("superadmin"))
    return "super_admin";
  if (roles.includes("admin")) return "admin";
  if (roles.includes("teachers") || roles.includes("teacher"))
    return "teachers";
  if (roles.includes("staff")) return "staff";
  if (roles.includes("students") || roles.includes("student"))
    return "students";
  return "user";
}

async function writeAccessAudit(event, status) {
  try {
    const pb = await adminPocketBase();
    const user = event.locals.user?.id;
    const sourceIp =
      event.getClientAddress?.() ||
      event.request.headers.get("x-forwarded-for") ||
      "";
    await pb.collection("service_access_logs").create({
      service: "3kzy4o7ckfcrsm9", // Borrow Item relation in services
      user: user || undefined,
      source_ip: sourceIp,
      method: event.request.method,
      path: event.url.pathname,
      action: event.url.pathname.startsWith("/api")
        ? "api_request"
        : "page_view",
      status_code: status,
      user_agent: event.request.headers.get("user-agent") || undefined,
    });
  } catch (err) {
    console.warn("[hooks] writeAccessAudit failed:", err?.message || err);
  }
}

export const handle = async ({ event, resolve }) => {
  const requestId = generateRequestId();
  event.locals.requestId = requestId;

  const pb = new PocketBase(getPocketBaseUrl());
  pb.autoCancellation(false);
  event.locals.pb = pb;

  const token =
    event.cookies.get(SESSION_COOKIE) ||
    event.request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");

  if (token) {
    pb.authStore.save(token);
    try {
      const auth = await pb
        .collection("users")
        .authRefresh({ expand: "user_type" });
      const full = auth.record;
      const hasInvalidRole = hasInvalidRoleConfiguration(full);
      event.locals.user = {
        id: full.id,
        email: resolveEmail(full),
        name: full.name || full.username,
        username: full.username,
        role: hasInvalidRole ? "invalid" : resolveRole(full),
        roles: getUserRoles(full),
        isAdmin: !hasInvalidRole && isBorrowlyAdmin(full),
        hasInvalidRole,
        token: auth.token,
      };
    } catch (err) {
      logError("hooks.authRefresh", err, {
        requestId,
        status: Number(err?.status) || 401,
        path: event.url.pathname,
      });
      pb.authStore.clear();
      event.cookies.delete(SESSION_COOKIE, { path: "/" });
      event.locals.user = null;
    }
  } else {
    event.locals.user = null;
  }

  if (
    event.locals.user?.hasInvalidRole &&
    event.url.pathname.startsWith("/api/") &&
    !isAllowedPathForInvalidRole(event.url.pathname, event.request.method)
  ) {
    const blocked = jsonErrorResponse(
      new AppError(
        "Role ของบัญชีไม่ถูกต้อง กรุณาติดต่อผู้ดูแลระบบเพื่อเพิ่มบทบาทหลักให้บัญชี",
        { status: 403, code: "INVALID_ROLE_CONFIGURATION" },
      ),
      { requestId, scope: "hooks.invalidRole" },
    );
    blocked.headers.set("x-request-id", requestId);
    return blocked;
  }

  const response = await resolve(event);
  response.headers.set("x-request-id", requestId);
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()",
  );
  response.headers.set("Content-Security-Policy", "frame-ancestors 'none'");

  if (
    !event.url.pathname.startsWith("/_app") &&
    event.url.pathname !== "/favicon.ico"
  ) {
    void writeAccessAudit(event, response.status);
  }

  return response;
};

export const handleError = createHandleError("borrowly");
