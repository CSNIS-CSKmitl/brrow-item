import { json } from "@sveltejs/kit";
import { adminPocketBase } from "#lib/server/pocketbase";
import { AppError, jsonErrorResponse } from "#lib/server/error";
import { isBorrowlyAdmin } from "#lib/roles";

export async function POST({ request, locals }) {
  if (!isBorrowlyAdmin(locals.user)) {
    return jsonErrorResponse(
      new AppError("ไม่มีสิทธิ์บันทึกการดำเนินการผู้ดูแล", { status: 403, code: "FORBIDDEN" }),
      { requestId: locals.requestId, scope: "api/admin/action" },
    );
  }

  try {
    const body = await request.json().catch(() => null);
    const id = body?.id;
    const action = body?.action;
    if (!id || (action !== "approve" && action !== "reject")) {
      return jsonErrorResponse(
        new AppError("ข้อมูลคำขอไม่ถูกต้อง", { status: 400, code: "INVALID_PAYLOAD" }),
        { requestId: locals.requestId, scope: "api/admin/action" },
      );
    }

    const pb = await adminPocketBase();
    const record = await pb.collection("loan_requests").getOne(id);
    const confirmed =
      (action === "approve" && record.status === "approved") ||
      (action === "reject" && record.status === "rejected");

    if (!confirmed) {
      return jsonErrorResponse(
        new AppError("สถานะคำขอยังไม่ตรงกับการดำเนินการ", {
          status: 409,
          code: "ACTION_STATE_CONFLICT",
        }),
        { requestId: locals.requestId, scope: "api/admin/action" },
      );
    }

    await pb.collection("admin_actions").create({
      service: "3kzy4o7ckfcrsm9", // Borrow Item relation in services
      action,
      actor: locals.user.id,
      target_collection: "loan_requests",
      target_id: id,
      target_label: String(record.borrowerName || "").slice(0, 256),
      metadata: { status: record.status },
    });

    return json({ ok: true, recorded: true });
  } catch (error) {
    return jsonErrorResponse(error, {
      status: 500,
      code: "ADMIN_ACTION_FAILED",
      message: "บันทึกประวัติการดำเนินการไม่สำเร็จ",
      requestId: locals.requestId,
      scope: "api/admin/action",
    });
  }
}
