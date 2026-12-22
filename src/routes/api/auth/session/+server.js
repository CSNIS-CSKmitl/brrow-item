import { json } from "@sveltejs/kit";
import PocketBase from "pocketbase";
import { adminPocketBase, getPocketBaseUrl } from "#lib/server/pocketbase";
import {
  isAdminOrSuperadmin,
  syncMissingStaffNames,
} from "#lib/server/iam-staff-sync";
import { AppError, jsonErrorResponse } from "#lib/server/error";
import {
  SESSION_COOKIE,
  cacheSessionUser,
} from "#lib/server/session";

export async function POST({ request, cookies, url, locals }) {
  try {
    const payload = await request.json().catch(() => null);
    if (!payload?.token || !payload?.record?.id) {
      return jsonErrorResponse(
        new AppError("ข้อมูลเซสชันไม่ถูกต้อง", { status: 400, code: "INVALID_SESSION_PAYLOAD" }),
        { requestId: locals.requestId, scope: "api/auth/session" },
      );
    }

    const pb = new PocketBase(getPocketBaseUrl());
    pb.autoCancellation(false);
    pb.authStore.save(payload.token);

    let user;
    let authRecord = payload.record;
    try {
      const auth = await pb
        .collection("users")
        .authRefresh({ expand: "user_type" });
      authRecord = auth.record || payload.record;
      user = cacheSessionUser(payload.token, authRecord);
    } catch (err) {
      return jsonErrorResponse(
        new AppError("โทเคนเซสชันไม่ถูกต้องหรือหมดอายุ", {
          status: 401,
          code: "INVALID_SESSION_TOKEN",
          cause: err,
        }),
        { requestId: locals.requestId, scope: "api/auth/session" },
      );
    }

    if (!user) {
      return jsonErrorResponse(
        new AppError("โทเคนเซสชันไม่ถูกต้องหรือหมดอายุ", {
          status: 401,
          code: "INVALID_SESSION_TOKEN",
        }),
        { requestId: locals.requestId, scope: "api/auth/session" },
      );
    }

    cookies.set(SESSION_COOKIE, payload.token, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: url.protocol === "https:",
      maxAge: 60 * 60 * 24 * 7,
    });

    if (isAdminOrSuperadmin(authRecord)) {
      void syncMissingStaffNames(adminPocketBase);
    }

    return json({ ok: true, record: user });
  } catch (err) {
    return jsonErrorResponse(err, {
      status: 500,
      code: "SESSION_ESTABLISH_FAILED",
      message: "ไม่สามารถสร้างเซสชันการเข้าสู่ระบบได้",
      requestId: locals.requestId,
      scope: "api/auth/session",
    });
  }
}
