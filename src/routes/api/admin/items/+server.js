import { json } from "@sveltejs/kit";
import { adminPocketBase } from "$lib/server/pocketbase";
import { AppError, jsonErrorResponse } from "$lib/server/error";
import { isBorrowlyAdmin } from "$lib/roles";

const ALLOWED_FIELDS = [
  "name",
  "category",
  "description",
  "image",
  "total",
  "available",
  "location",
  "is_active",
];

function pickItemFields(body) {
  const data = {};
  for (const key of ALLOWED_FIELDS) {
    if (body[key] !== undefined) {
      data[key] = body[key];
    }
  }
  return data;
}

function isValidHttpUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function formatPocketBaseError(err, fallback) {
  const fieldErrors = err?.response?.data;
  if (fieldErrors && typeof fieldErrors === "object") {
    const details = Object.entries(fieldErrors)
      .map(([field, info]) => `${field}: ${info?.message || "invalid"}`)
      .filter(Boolean);
    if (details.length > 0) {
      return `${err?.response?.message || fallback} (${details.join(", ")})`;
    }
  }
  return err?.response?.message || err?.message || fallback;
}

export async function POST({ request, locals }) {
  if (!locals.user) {
    return jsonErrorResponse(
      new AppError("กรุณาเข้าสู่ระบบก่อนดำเนินการ", { status: 401, code: "UNAUTHORIZED" }),
      { requestId: locals.requestId, scope: "api/admin/items" },
    );
  }
  if (!isBorrowlyAdmin(locals.user)) {
    return jsonErrorResponse(
      new AppError("ไม่มีสิทธิ์เพิ่มอุปกรณ์", { status: 403, code: "FORBIDDEN" }),
      { requestId: locals.requestId, scope: "api/admin/items" },
    );
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return jsonErrorResponse(
      new AppError("ข้อมูลไม่ถูกต้อง", { status: 400, code: "INVALID_PAYLOAD" }),
      { requestId: locals.requestId, scope: "api/admin/items" },
    );
  }

  const payload = {
    is_active: true,
    ...pickItemFields(body),
    created_by: locals.user.id,
    updated_by: locals.user.id,
  };

  if (!String(payload.name || "").trim()) {
    return jsonErrorResponse(
      new AppError("กรุณาระบุชื่ออุปกรณ์", { status: 400, code: "VALIDATION_ERROR" }),
      { requestId: locals.requestId, scope: "api/admin/items" },
    );
  }

  const imageUrl = String(payload.image || "").trim();
  if (imageUrl && !isValidHttpUrl(imageUrl)) {
    return jsonErrorResponse(
      new AppError(
        "URL รูปภาพไม่ถูกต้อง (ต้องขึ้นต้นด้วย http:// หรือ https:// หรือเว้นว่างไว้)",
        { status: 400, code: "VALIDATION_ERROR" },
      ),
      { requestId: locals.requestId, scope: "api/admin/items" },
    );
  }
  payload.image = imageUrl;

  try {
    const pb = await adminPocketBase();
    const created = await pb.collection("items").create(payload);
    return json(created, { status: 201 });
  } catch (err) {
    const status = err?.status && err.status >= 400 && err.status < 600 ? err.status : 500;
    const message =
      status >= 500
        ? "เพิ่มอุปกรณ์ไม่สำเร็จ"
        : formatPocketBaseError(err, "เพิ่มอุปกรณ์ไม่สำเร็จ");
    return jsonErrorResponse(
      new AppError(message, {
        status,
        code: status >= 500 ? "ITEM_CREATE_FAILED" : "ITEM_VALIDATION_ERROR",
        cause: err,
      }),
      { requestId: locals.requestId, scope: "api/admin/items" },
    );
  }
}
