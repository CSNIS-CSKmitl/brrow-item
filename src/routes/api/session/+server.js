import { json } from "@sveltejs/kit";
import { AppError, jsonErrorResponse } from "$lib/server/error";

export async function GET({ locals }) {
  if (!locals.user) {
    return jsonErrorResponse(
      new AppError("ยังไม่ได้เข้าสู่ระบบ", { status: 401, code: "UNAUTHORIZED" }),
      { requestId: locals.requestId, scope: "api/session" },
    );
  }
  return json({ authenticated: true, user: locals.user });
}
