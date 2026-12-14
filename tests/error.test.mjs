import test from "node:test";
import assert from "node:assert/strict";
import { extractErrorInfo, extractErrorMessage } from "../src/lib/error.js";
import {
  AppError,
  generateRequestId,
  jsonErrorResponse,
  createHandleError,
} from "../src/lib/server/error.js";

test("extractErrorInfo handles standardized API error payload", () => {
  const payload = {
    error: {
      code: "FORBIDDEN",
      message: "ไม่มีสิทธิ์เข้าถึง",
      requestId: "req_1234567890ab",
      details: { field: "role" },
    },
  };
  assert.deepEqual(extractErrorInfo(payload, "fallback"), {
    code: "FORBIDDEN",
    message: "ไม่มีสิทธิ์เข้าถึง",
    requestId: "req_1234567890ab",
    details: { field: "role" },
  });
  assert.equal(extractErrorMessage(payload, "fallback"), "ไม่มีสิทธิ์เข้าถึง");
});

test("extractErrorInfo handles legacy payloads, Error instances, and avoids [object Object]", () => {
  assert.equal(extractErrorMessage({ error: "legacy error" }, "fallback"), "legacy error");
  assert.equal(extractErrorMessage({ message: "top message" }, "fallback"), "top message");
  assert.equal(
    extractErrorMessage({ response: { message: "pb error" }, message: "wrapper" }, "fallback"),
    "pb error",
  );
  assert.equal(extractErrorMessage({ response: {} }, "custom fallback"), "custom fallback");
  assert.equal(extractErrorMessage({ error: {} }, "custom fallback"), "custom fallback");
  assert.equal(extractErrorMessage("[object Object]", "custom fallback"), "custom fallback");
  assert.equal(extractErrorMessage(null, "custom fallback"), "custom fallback");
});

test("generateRequestId returns req_ prefixed 12-char id", () => {
  const id = generateRequestId();
  assert.match(id, /^req_[0-9a-f-]{12}$/);
});

test("jsonErrorResponse formats standard payload and x-request-id header", async () => {
  const err = new AppError("ข้อมูลไม่ถูกต้อง", {
    status: 400,
    code: "INVALID_PAYLOAD",
    details: { field: "name" },
  });
  const res = jsonErrorResponse(err, { requestId: "req_abc123def456", log: false });
  assert.equal(res.status, 400);
  assert.equal(res.headers.get("x-request-id"), "req_abc123def456");
  const body = await res.json();
  assert.deepEqual(body, {
    error: {
      code: "INVALID_PAYLOAD",
      message: "ข้อมูลไม่ถูกต้อง",
      requestId: "req_abc123def456",
      details: { field: "name" },
    },
  });
});

test("jsonErrorResponse hides raw 500 error messages behind safe fallback", async () => {
  const res = jsonErrorResponse(new Error("ECONNREFUSED 127.0.0.1:8090"), {
    status: 500,
    code: "INTERNAL_ERROR",
    message: "ไม่สามารถเชื่อมต่อได้",
    requestId: "req_500000000001",
    log: false,
  });
  assert.equal(res.status, 500);
  const body = await res.json();
  assert.equal(body.error.code, "INTERNAL_ERROR");
  assert.equal(body.error.message, "ไม่สามารถเชื่อมต่อได้");
  assert.equal(body.error.requestId, "req_500000000001");
});

test("createHandleError returns structured error with requestId and code", () => {
  const handleError = createHandleError("borrowly");
  const event = {
    locals: { requestId: "req_hook12345678" },
    request: new Request("http://localhost/test"),
    url: new URL("http://localhost/test"),
  };
  const result = handleError({
    error: new Error("Boom"),
    event,
    status: 500,
    message: "Internal Error",
  });
  assert.equal(result.code, "INTERNAL_ERROR");
  assert.equal(result.requestId, "req_hook12345678");
  assert.equal(result.message, "เกิดข้อผิดพลาดภายในระบบ กรุณาลองใหม่อีกครั้ง");
});
