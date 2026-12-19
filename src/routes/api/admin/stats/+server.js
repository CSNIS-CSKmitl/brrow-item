import { json } from "@sveltejs/kit";
import { adminPocketBase } from "#lib/server/pocketbase";
import { AppError, jsonErrorResponse } from "#lib/server/error";
import { isBorrowlyAdmin } from "#lib/roles";
import { computeAdminStats } from "#lib/admin-stats.js";

export async function GET({ url, locals }) {
  if (!isBorrowlyAdmin(locals.user)) {
    return jsonErrorResponse(
      new AppError("ไม่มีสิทธิ์เข้าถึงข้อมูลสถิติ", { status: 403, code: "FORBIDDEN" }),
      { requestId: locals.requestId, scope: "api/admin/stats" },
    );
  }

  const range = url.searchParams.get("range") || "all";
  try {
    const pb = await adminPocketBase();
    const [items, requests] = await Promise.all([
      pb
        .collection("items")
        .getFullList({ fields: "id,name,category,total,available" }),
      pb.collection("loan_requests").getFullList({
        fields:
          "id,status,dueDate,returnedAt,approvedAt,created,updated,email,items,asset_tags,adminComment,borrowerName",
      }),
    ]);
    const stats = computeAdminStats({
      items,
      requests,
      range,
      now: new Date(),
    });
    return json(stats);
  } catch (error) {
    return jsonErrorResponse(error, {
      status: 500,
      code: "ADMIN_STATS_FAILED",
      message: "ไม่สามารถโหลดข้อมูลสถิติได้",
      requestId: locals.requestId,
      scope: "api/admin/stats",
      context: { range },
    });
  }
}
