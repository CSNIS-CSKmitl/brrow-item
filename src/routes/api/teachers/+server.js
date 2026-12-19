import { json } from "@sveltejs/kit";
import { adminPocketBase, getPocketBaseUrl } from "#lib/server/pocketbase";
import { AppError, jsonErrorResponse } from "#lib/server/error";
import { getUserRoles } from "#lib/roles";
import PocketBase from "pocketbase";

export async function GET({ locals }) {
  if (!locals.user) {
    return jsonErrorResponse(
      new AppError("กรุณาเข้าสู่ระบบก่อน", { status: 401, code: "UNAUTHORIZED" }),
      { requestId: locals.requestId, scope: "api/teachers" },
    );
  }
  try {
    let pb;
    try {
      pb = await adminPocketBase();
    } catch (e) {
      console.warn("[api/teachers] admin auth failed, trying unauthenticated fallback:", e);
      pb = new PocketBase(getPocketBaseUrl());
      pb.autoCancellation(false);
    }

    const records = await pb.collection("users").getFullList({
      sort: "name",
      expand: "user_type",
      requestKey: null,
    });

    const teachers = records
      .filter((u) => {
        const roles = getUserRoles(u);
        return roles.includes("teachers") || roles.includes("teacher");
      })
      .map((u) => ({
        id: u.id,
        name: String(u.name || u.username || "อาจารย์"),
        email: u.email || "",
      }));

    return json(teachers);
  } catch (err) {
    return jsonErrorResponse(err, {
      status: 500,
      code: "TEACHERS_LOAD_FAILED",
      message: "ไม่สามารถโหลดรายชื่ออาจารย์ได้",
      requestId: locals.requestId,
      scope: "api/teachers",
    });
  }
}
