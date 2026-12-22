import { json } from "@sveltejs/kit";
import { env } from "node:process";
import { adminPocketBase } from "#lib/server/pocketbase";
import { AppError, jsonErrorResponse } from "#lib/server/error";
import { isBorrowlyAdmin } from "#lib/roles";
import {
  resolveBorrowerEmail,
  resolveLoanRecipients,
  sendBorrowerStatusEmail,
  sendLoanNotificationEmail,
} from "#lib/server/notification";

const ALLOWED_EVENTS = new Set([
  "created",
  "teacher_approved",
  "approved",
  "rejected",
  "returned",
  "pickup_proposed",
  "pickup_confirmed",
  "pickup_reschedule",
  "picked_up",
]);

const recentNotifications = new Map();
const NOTIFY_DEDUP_MS = 60 * 1000;
const userNotifyLimit = new Map();

function checkNotifyThrottle(userId, id, event) {
  const now = Date.now();
  const dedupKey = `${id}:${event}`;
  const lastSent = recentNotifications.get(dedupKey) || 0;
  if (now - lastSent < NOTIFY_DEDUP_MS) {
    return { allowed: false, duplicate: true };
  }
  const rate = userNotifyLimit.get(userId);
  if (!rate || now > rate.resetAt) {
    userNotifyLimit.set(userId, { count: 1, resetAt: now + 60_000 });
  } else if (rate.count >= 20) {
    return { allowed: false, duplicate: false };
  } else {
    rate.count += 1;
  }
  if (recentNotifications.size > 2000) {
    for (const [k, ts] of recentNotifications) {
      if (now - ts >= NOTIFY_DEDUP_MS) recentNotifications.delete(k);
    }
  }
  recentNotifications.set(dedupKey, now);
  return { allowed: true, duplicate: false };
}

export async function POST({ request, locals }) {
  if (!locals.user?.id) {
    return jsonErrorResponse(
      new AppError("กรุณาเข้าสู่ระบบก่อนดำเนินการ", { status: 401, code: "UNAUTHORIZED" }),
      { requestId: locals.requestId, scope: "api/loans/notify" },
    );
  }

  try {
    const body = await request.json().catch(() => null);
    const id = String(body?.id || "").trim();
    const event = String(body?.event || "").trim();

    if (!id || !ALLOWED_EVENTS.has(event)) {
      return jsonErrorResponse(
        new AppError("ข้อมูลการแจ้งเตือนไม่ถูกต้อง", { status: 400, code: "INVALID_PAYLOAD" }),
        { requestId: locals.requestId, scope: "api/loans/notify" },
      );
    }

    const pb = await adminPocketBase();
    const record = await pb.collection("loan_requests").getOne(id, {
      expand: "requester,teacher,items",
      requestKey: null,
    });

    const isRequester = record.requester === locals.user.id;
    const isAssignedTeacher = record.teacher === locals.user.id;
    const isAdm = isBorrowlyAdmin(locals.user);

    if (
      (event === "created" || event === "pickup_proposed") &&
      !isRequester &&
      !isAdm
    ) {
      return jsonErrorResponse(
        new AppError("ไม่มีสิทธิ์ส่งการแจ้งเตือนสำหรับคำขอนี้", { status: 403, code: "FORBIDDEN" }),
        { requestId: locals.requestId, scope: "api/loans/notify" },
      );
    }
    if (event === "teacher_approved" && !isAssignedTeacher && !isAdm) {
      return jsonErrorResponse(
        new AppError("ไม่มีสิทธิ์ส่งการแจ้งเตือนสำหรับคำขอนี้", { status: 403, code: "FORBIDDEN" }),
        { requestId: locals.requestId, scope: "api/loans/notify" },
      );
    }
    if (event === "rejected" && !isAssignedTeacher && !isAdm) {
      return jsonErrorResponse(
        new AppError("ไม่มีสิทธิ์ส่งการแจ้งเตือนสำหรับคำขอนี้", { status: 403, code: "FORBIDDEN" }),
        { requestId: locals.requestId, scope: "api/loans/notify" },
      );
    }
    if (
      (event === "approved" ||
        event === "returned" ||
        event === "pickup_confirmed" ||
        event === "pickup_reschedule" ||
        event === "picked_up") &&
      !isAdm
    ) {
      return jsonErrorResponse(
        new AppError("ไม่มีสิทธิ์ส่งการแจ้งเตือนสำหรับคำขอนี้", { status: 403, code: "FORBIDDEN" }),
        { requestId: locals.requestId, scope: "api/loans/notify" },
      );
    }

    const stateConflict = () =>
      jsonErrorResponse(
        new AppError("สถานะคำขอไม่สอดคล้องกับการแจ้งเตือน", {
          status: 409,
          code: "LOAN_STATE_CONFLICT",
        }),
        { requestId: locals.requestId, scope: "api/loans/notify", context: { id, event } },
      );

    if (
      event === "created" &&
      !["pending_teacher", "pending_caretaker", "approved"].includes(
        record.status,
      )
    ) {
      return stateConflict();
    }
    if (event === "teacher_approved" && record.status !== "pending_caretaker") {
      return stateConflict();
    }
    if (
      (event === "approved" || event === "rejected" || event === "returned") &&
      record.status !== event
    ) {
      return stateConflict();
    }
    if (
      event === "pickup_proposed" &&
      (record.status !== "approved" ||
        record.pickup_status !== "pending_caretaker_confirm")
    ) {
      return stateConflict();
    }
    if (
      event === "pickup_confirmed" &&
      (record.status !== "approved" || record.pickup_status !== "confirmed")
    ) {
      return stateConflict();
    }
    if (
      event === "pickup_reschedule" &&
      (record.status !== "approved" ||
        record.pickup_status !== "reschedule_requested")
    ) {
      return stateConflict();
    }
    if (
      event === "picked_up" &&
      (record.status !== "approved" || record.pickup_status !== "picked_up")
    ) {
      return stateConflict();
    }

    const throttle = checkNotifyThrottle(locals.user.id, id, event);
    if (!throttle.allowed) {
      if (throttle.duplicate) {
        return json({
          ok: true,
          sent: false,
          skipped: true,
          message: "Notification recently sent",
        });
      }
      return jsonErrorResponse(
        new AppError("ส่งคำขอแจ้งเตือนถี่เกินไป กรุณารอสักครู่", {
          status: 429,
          code: "RATE_LIMITED",
        }),
        { requestId: locals.requestId, scope: "api/loans/notify" },
      );
    }

    const borrower = record.expand?.requester || locals.user;
    const borrowerEmail = resolveBorrowerEmail(record, borrower);
    const expandedItems = Array.isArray(record.expand?.items)
      ? record.expand.items
      : [];
    const itemSummaries = expandedItems.map((item) => {
      const qty = Number(record.quantities?.[item.id]) || 1;
      return `${item.name || item.id} x${qty}`;
    });
    const actorName = locals.user.name || locals.user.email || "";

    let approversSent = false;
    let recipientsCount = 0;

    if (
      event === "created" ||
      event === "teacher_approved" ||
      event === "pickup_proposed"
    ) {
      const teacherEmail = record.expand?.teacher?.email || "";
      const recipients = await resolveLoanRecipients(pb, {
        event,
        borrower,
        teacherEmail,
        actorEmail: event === "teacher_approved" ? locals.user.email : undefined,
      });
      recipientsCount = recipients.length;
      if (recipients.length > 0) {
        approversSent = await sendLoanNotificationEmail(
          {
            to: recipients,
            event,
            requestRecord: record,
            itemSummaries,
            actorName,
          },
          env,
        );
      }
    }

    const borrowerSent = borrowerEmail
      ? await sendBorrowerStatusEmail(
          {
            to: borrowerEmail,
            event,
            requestRecord: record,
            itemSummaries,
            actorName,
          },
          env,
        )
      : false;

    return json({
      ok: true,
      sent: approversSent || borrowerSent,
      approversSent,
      borrowerSent,
      recipientsCount,
    });
  } catch (err) {
    return jsonErrorResponse(err, {
      status: 500,
      code: "LOAN_NOTIFY_FAILED",
      message: "ส่งการแจ้งเตือนไม่สำเร็จ",
      requestId: locals.requestId,
      scope: "api/loans/notify",
    });
  }
}
