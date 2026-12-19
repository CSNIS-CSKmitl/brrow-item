import { json } from "@sveltejs/kit";
import { randomUUID } from "node:crypto";

export const SERVICE_NAME = "borrowly";

const STATUS_CODE_MAP = {
  400: "BAD_REQUEST",
  401: "UNAUTHORIZED",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
  405: "METHOD_NOT_ALLOWED",
  409: "CONFLICT",
  422: "VALIDATION_ERROR",
  429: "RATE_LIMITED",
  500: "INTERNAL_ERROR",
  502: "BAD_GATEWAY",
  503: "SERVICE_UNAVAILABLE",
  504: "GATEWAY_TIMEOUT",
};

function defaultCodeForStatus(status) {
  return STATUS_CODE_MAP[status] || (status >= 500 ? "INTERNAL_ERROR" : "REQUEST_ERROR");
}

function normalizeStatus(status, fallback = 500) {
  const num = Number(status);
  if (Number.isInteger(num) && num >= 400 && num < 600) {
    return num;
  }
  return fallback;
}

export class AppError extends Error {
  /**
   * @param {string} message
   * @param {{ status?: number, code?: string, details?: unknown, cause?: unknown }} [options]
   */
  constructor(message, { status = 500, code, details = undefined, cause = undefined } = {}) {
    super(message, cause !== undefined ? { cause } : undefined);
    this.name = "AppError";
    this.status = normalizeStatus(status, 500);
    this.code = code || defaultCodeForStatus(this.status);
    this.details = details;
    if (cause !== undefined) {
      this.cause = cause;
    }
  }
}

export function generateRequestId() {
  return `req_${randomUUID().slice(0, 12)}`;
}

function serializeError(err) {
  if (!err) return { message: "Unknown error" };
  if (err instanceof Error) {
    const anyErr = /** @type {any} */ (err);
    return {
      name: err.name,
      message: err.message,
      status: anyErr.status,
      code: anyErr.code,
      stack: err.stack,
      ...(anyErr.cause !== undefined ? { cause: serializeError(anyErr.cause) } : {}),
    };
  }
  if (typeof err === "object") {
    const anyErr = /** @type {any} */ (err);
    return {
      message: anyErr.message || String(err),
      status: anyErr.status,
      code: anyErr.code,
    };
  }
  return { message: String(err) };
}

export function logError(scope, err, context = {}) {
  const serialized = serializeError(err);
  const status = Number(context.status ?? serialized.status ?? 500);
  const entry = {
    timestamp: new Date().toISOString(),
    service: context.service || SERVICE_NAME,
    scope: scope || "app",
    requestId: context.requestId || undefined,
    status,
    code: context.code || serialized.code || defaultCodeForStatus(status),
    error: serialized,
    ...context,
  };
  if (status >= 500) {
    console.error(`[${entry.service}:${entry.scope}]`, JSON.stringify(entry));
  } else {
    console.warn(`[${entry.service}:${entry.scope}]`, JSON.stringify(entry));
  }
}

export function jsonErrorResponse(err, fallback = {}) {
  const requestId = fallback.requestId || generateRequestId();
  const isAppErr = err instanceof AppError;
  const fallbackStatus = normalizeStatus(fallback.status, 500);
  const errAny = /** @type {any} */ (err);
  const status = isAppErr
    ? err.status
    : normalizeStatus(errAny?.status, fallbackStatus);
  const code =
    (isAppErr && err.code) ||
    fallback.code ||
    (typeof errAny?.code === "string" && errAny.code) ||
    defaultCodeForStatus(status);

  let message;
  if (isAppErr) {
    message = err.message;
  } else if (status >= 500) {
    message = fallback.message || "เกิดข้อผิดพลาดภายในระบบ";
  } else {
    message = fallback.message || errAny?.response?.message || errAny?.message || "คำขอไม่ถูกต้อง";
  }

  const details = isAppErr ? err.details : fallback.details;

  if (fallback.log !== false && (status >= 500 || fallback.scope)) {
    logError(fallback.scope || "api", err, {
      requestId,
      status,
      code,
      ...(fallback.context || {}),
    });
  }

  const errorBody = {
    code,
    message,
    requestId,
    ...(details !== undefined ? { details } : {}),
  };

  return json(
    { error: errorBody },
    {
      status,
      headers: {
        "x-request-id": requestId,
        ...(fallback.headers || {}),
      },
    },
  );
}

export function createHandleError(serviceName = SERVICE_NAME) {
  return ({ error, event, kind }) => {
    const requestId = event?.locals?.requestId || generateRequestId();
    if (event?.locals && !event.locals.requestId) {
      event.locals.requestId = requestId;
    }
    const isAppErr = error instanceof AppError;
    const errAny = /** @type {any} */ (error);
    const resolvedStatus = isAppErr
      ? error.status
      : kind === "framework" || kind === "validation"
        ? normalizeStatus(errAny?.status, 500)
        : normalizeStatus(errAny?.status, 500);
    const message =
      kind === "framework" || kind === "validation" || kind === "app"
        ? errAny?.message
        : errAny?.message;
    const code =
      (isAppErr && error.code) ||
      (typeof errAny?.code === "string" && errAny.code) ||
      defaultCodeForStatus(resolvedStatus);

    logError("handleError", error, {
      service: serviceName,
      requestId,
      status: resolvedStatus,
      code,
      method: event?.request?.method,
      path: event?.url?.pathname,
      userId: event?.locals?.user?.id,
    });

    const safeMessage =
      resolvedStatus >= 500
        ? "เกิดข้อผิดพลาดภายในระบบ กรุณาลองใหม่อีกครั้ง"
        : (isAppErr ? error.message : null) ||
          (typeof message === "string" && message.trim()) ||
          "เกิดข้อผิดพลาด";

    return {
      message: safeMessage,
      code,
      requestId,
    };
  };
}
