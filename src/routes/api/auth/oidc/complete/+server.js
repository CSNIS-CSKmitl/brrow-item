import { json } from "@sveltejs/kit";
import PocketBase from "pocketbase";
import { env } from "$env/dynamic/private";
import { getPocketBaseUrl } from "$lib/server/pocketbase";
import { AppError, jsonErrorResponse } from "$lib/server/error";
import { SESSION_COOKIE, cacheSessionUser } from "$lib/server/session";

const DEFAULT_USER_TYPE_ID = "000000000000001";
const ROLE_MAP = {
  student: "000000000000001",
  students: "000000000000001",
  teacher: "000000000000002",
  teachers: "000000000000002",
  guest: "000000000000003",
  guests: "000000000000003",
  staff: "000000000000004",
};

export async function POST({ request, cookies, url, locals }) {
  try {
    const payload = await request.json().catch(() => null);
    if (
      !payload?.token ||
      !payload?.record?.id ||
      !payload?.meta?.accessToken
    ) {
      return jsonErrorResponse(
        new AppError("ข้อมูล OAuth ไม่ถูกต้อง", { status: 400, code: "INVALID_OAUTH_PAYLOAD" }),
        { requestId: locals.requestId, scope: "api/auth/oidc/complete" },
      );
    }

    const userInfoUrl =
      env.OIDC_USERINFO_URL ||
      "https://openidconnect.googleapis.com/v1/userinfo";
    const userInfoResponse = await fetch(userInfoUrl, {
      headers: { Authorization: `Bearer ${payload.meta.accessToken}` },
    });
    if (!userInfoResponse.ok) {
      return jsonErrorResponse(
        new AppError("ไม่สามารถตรวจสอบตัวตนจาก OIDC ได้", {
          status: 401,
          code: "OIDC_VERIFY_FAILED",
        }),
        { requestId: locals.requestId, scope: "api/auth/oidc/complete" },
      );
    }
    const identity = await userInfoResponse.json();
    const identityEmail = String(identity.email || "")
      .trim()
      .toLowerCase();
    if (!identityEmail || identity.email_verified === false) {
      return jsonErrorResponse(
        new AppError("บัญชี OIDC ไม่มีอีเมลที่ได้รับการยืนยัน", {
          status: 401,
          code: "OIDC_UNVERIFIED_EMAIL",
        }),
        { requestId: locals.requestId, scope: "api/auth/oidc/complete" },
      );
    }

    const pb = new PocketBase(getPocketBaseUrl());
    pb.autoCancellation(false);
    pb.authStore.save(payload.token, payload.record);

    let authData;
    try {
      authData = await pb.collection("users").authRefresh();
    } catch (err) {
      return jsonErrorResponse(
        new AppError("ไม่สามารถยืนยันเซสชัน PocketBase ได้", {
          status: 401,
          code: "PB_SESSION_INVALID",
          cause: err,
        }),
        { requestId: locals.requestId, scope: "api/auth/oidc/complete" },
      );
    }

    const record = authData.record;
    if (
      record.id !== payload.record.id ||
      String(record.email || "")
        .trim()
        .toLowerCase() !== identityEmail
    ) {
      return jsonErrorResponse(
        new AppError("ข้อมูลบัญชี OIDC ไม่ตรงกับบัญชี PocketBase", {
          status: 403,
          code: "OIDC_ACCOUNT_MISMATCH",
        }),
        { requestId: locals.requestId, scope: "api/auth/oidc/complete" },
      );
    }

    const hasNoRole =
      !record.user_type ||
      (Array.isArray(record.user_type) && record.user_type.length === 0);
    if (hasNoRole) {
      if (!env.PB_ADMIN_EMAIL || !env.PB_ADMIN_PASSWORD) {
        return jsonErrorResponse(
          new AppError("ยังไม่ได้ตั้งค่าการกำหนดสิทธิ์ OIDC บนเซิร์ฟเวอร์", {
            status: 503,
            code: "OIDC_ROLE_CONFIG_MISSING",
          }),
          { requestId: locals.requestId, scope: "api/auth/oidc/complete" },
        );
      }

      const claimedRole = identity.profile?.role ?? identity.role;
      const normalizedRole =
        typeof claimedRole === "string" ? claimedRole.trim().toLowerCase() : "";
      const userTypeId = ROLE_MAP[normalizedRole] || DEFAULT_USER_TYPE_ID;

      const admin = new PocketBase(getPocketBaseUrl());
      admin.autoCancellation(false);
      await admin
        .collection("_superusers")
        .authWithPassword(env.PB_ADMIN_EMAIL, env.PB_ADMIN_PASSWORD);
      const updated = await admin
        .collection("users")
        .update(record.id, { user_type: userTypeId });

      cookies.set(SESSION_COOKIE, authData.token, {
        path: "/",
        httpOnly: true,
        sameSite: "lax",
        secure: url.protocol === "https:",
        maxAge: 60 * 60 * 24 * 7,
      });
      cacheSessionUser(authData.token, updated);
      return json({ ok: true, record: updated });
    }

    cookies.set(SESSION_COOKIE, authData.token, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: url.protocol === "https:",
      maxAge: 60 * 60 * 24 * 7,
    });
    cacheSessionUser(authData.token, record);
    return json({ ok: true, record });
  } catch (error) {
    const status = Number(error?.status) || 500;
    return jsonErrorResponse(error, {
      status,
      code: "OIDC_COMPLETE_FAILED",
      message:
        status >= 500
          ? "ไม่สามารถดำเนินการเข้าสู่ระบบด้วย OIDC ได้"
          : error?.message || "ไม่สามารถดำเนินการเข้าสู่ระบบด้วย OIDC ได้",
      requestId: locals.requestId,
      scope: "api/auth/oidc/complete",
    });
  }
}
