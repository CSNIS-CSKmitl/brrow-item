function nonEmptyString(value) {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed || trimmed === "[object Object]") return "";
  return trimmed;
}

function extractRawInfo(payload) {
  if (!payload) {
    return { code: null, message: "", requestId: null, details: undefined };
  }

  if (typeof payload === "string") {
    return {
      code: null,
      message: nonEmptyString(payload),
      requestId: null,
      details: undefined,
    };
  }

  if (typeof payload === "object") {
    const obj = /** @type {any} */ (payload);

    // Standardized API payload: { error: { code, message, requestId, details } }
    if (obj.error && typeof obj.error === "object") {
      const nested = obj.error;
      return {
        code: nonEmptyString(nested.code) || nonEmptyString(obj.code) || null,
        message: nonEmptyString(nested.message) || nonEmptyString(obj.message),
        requestId: nonEmptyString(nested.requestId) || nonEmptyString(obj.requestId) || null,
        details: nested.details !== undefined ? nested.details : obj.details,
      };
    }

    // Error / ClientResponseError with `.response` payload
    if (obj.response && typeof obj.response === "object") {
      const respInfo = extractRawInfo(obj.response);
      return {
        code: respInfo.code || nonEmptyString(obj.code) || null,
        message: respInfo.message || nonEmptyString(obj.message),
        requestId: respInfo.requestId || nonEmptyString(obj.requestId) || null,
        details: respInfo.details !== undefined ? respInfo.details : obj.details,
      };
    }

    // Legacy string error field: { error: "..." } or top-level { message: "..." }
    const legacyErrorStr = nonEmptyString(obj.error);
    const directMessage = nonEmptyString(obj.message);
    return {
      code: nonEmptyString(obj.code) || null,
      message: legacyErrorStr || directMessage,
      requestId: nonEmptyString(obj.requestId) || null,
      details: obj.details,
    };
  }

  return { code: null, message: "", requestId: null, details: undefined };
}

/**
 * Extracts normalized error info from standardized `{ error: { code, message, requestId, details } }`,
 * legacy `{ error: string }` / `{ message: string }`, PocketBase `ClientResponseError`, or `Error` instances.
 * Never returns `[object Object]`.
 *
 * @param {unknown} payload
 * @param {string} [fallback="เกิดข้อผิดพลาด"]
 * @returns {{ code: string | null, message: string, requestId: string | null, details: unknown }}
 */
export function extractErrorInfo(payload, fallback = "เกิดข้อผิดพลาด") {
  const safeFallback = nonEmptyString(fallback) || "เกิดข้อผิดพลาด";
  const info = extractRawInfo(payload);
  return {
    ...info,
    message: info.message || safeFallback,
  };
}

/**
 * Extracts a safe user-facing error message from any error or API payload.
 * Never returns `[object Object]`.
 *
 * @param {unknown} payload
 * @param {string} [fallback="เกิดข้อผิดพลาด"]
 * @returns {string}
 */
export function extractErrorMessage(payload, fallback = "เกิดข้อผิดพลาด") {
  return extractErrorInfo(payload, fallback).message;
}
