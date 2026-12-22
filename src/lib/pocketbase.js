import PocketBase from "pocketbase";
import { extractErrorInfo, extractErrorMessage } from "./error.js";
import {
  isValidPickupDate,
  isValidPickupSlot,
  buildPickupIsoTime,
  isValidDueDate,
} from "./pickup.js";
import {
  canBypassTeacherApproval,
  hasInvalidRoleConfiguration,
} from "./roles.js";

export { canBypassTeacherApproval, hasInvalidRoleConfiguration };

// Use the same-origin proxy in the browser, as the other production apps do.
// This avoids CORS and keeps the PocketBase host private behind the web server.
const pbUrl = "/api/db";

export const pb = new PocketBase(pbUrl);
pb.autoCancellation(false);

export async function establishServerSession(authData) {
  const response = await fetch("/api/auth/session", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: authData.token, record: authData.record }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const info = extractErrorInfo(result, "ไม่สามารถสร้างเซสชันการเข้าสู่ระบบได้");
    const err = new Error(info.message);
    err.status = response.status;
    err.code = info.code;
    err.requestId = info.requestId;
    err.response = result;
    throw err;
  }
  return result.record || authData.record;
}

export async function login(identity, password) {
  // PocketBase accepts either the username or email as the identity field.
  const authData = await pb
    .collection("users")
    .authWithPassword(identity.trim(), password);
  const record = await establishServerSession(authData);
  pb.authStore.save(authData.token, record);
  return { ...authData, record };
}

export async function loginWithOIDC(authWindow) {
  // Start PocketBase OAuth synchronously from the click handler. Fetching
  // auth methods first yields the browser's user activation and causes the
  // OAuth popup to be blocked by browsers.
  const provider = import.meta.env.VITE_POCKETBASE_OIDC_PROVIDER || "oidc";
  const authData = await pb.collection("users").authWithOAuth2({
    provider,
    urlCallback: (url) => {
      if (!authWindow || authWindow.closed) {
        throw new Error(
          "เบราว์เซอร์บล็อกหน้าต่างเข้าสู่ระบบ OIDC กรุณาอนุญาตป๊อปอัปสำหรับ req.cskmitl.com",
        );
      }
      authWindow.location.href = url;
    },
  });
  const response = await fetch("/api/auth/oidc/complete", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      token: authData.token,
      record: authData.record,
      meta: authData.meta,
    }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const info = extractErrorInfo(result, "ไม่สามารถกำหนดประเภทผู้ใช้จาก OIDC ได้");
    const err = new Error(info.message);
    err.status = response.status;
    err.code = info.code;
    err.requestId = info.requestId;
    err.response = result;
    throw err;
  }

  const record = result.record || authData.record;
  pb.authStore.save(authData.token, record);
  const sessionRecord = await establishServerSession({ ...authData, record });
  pb.authStore.save(authData.token, sessionRecord);
  return { ...authData, record: sessionRecord };
}

export async function hydrateCurrentUser(
  authData = { token: pb.authStore.token, record: pb.authStore.record },
) {
  if (!authData.record?.id) return authData;
  try {
    const record = await pb.collection("users").getOne(authData.record.id, {
      expand: "user_type",
      requestKey: null,
    });
    pb.authStore.save(authData.token || pb.authStore.token, record);
    return { ...authData, record };
  } catch (error) {
    console.warn(
      "Unable to hydrate current user; continuing with authenticated record",
      error,
    );
    return authData;
  }
}

export async function logout() {
  pb.authStore.clear();
  try {
    await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "same-origin",
    });
  } catch (err) {
    console.warn("[logout] /api/auth/logout failed:", err);
  }
}

export function getUserRoles(record = pb.authStore.record) {
  if (!record) return [];
  const roles = new Set();
  if (Array.isArray(record.roles)) {
    record.roles.forEach((r) => roles.add(String(r).toLowerCase().trim()));
  }
  const expanded = record.expand?.user_type;
  if (Array.isArray(expanded)) {
    expanded.forEach((item) => {
      if (item?.type) roles.add(item.type.toLowerCase().trim());
      if (item?.id) addIdRole(item.id, roles);
    });
  } else if (expanded && typeof expanded === "object") {
    if (expanded.type) roles.add(expanded.type.toLowerCase().trim());
    if (expanded.id) addIdRole(expanded.id, roles);
  }
  const ut = record.user_type;
  if (Array.isArray(ut)) {
    ut.forEach((item) => {
      if (typeof item === "string") {
        roles.add(item.toLowerCase().trim());
        addIdRole(item, roles);
      }
    });
  } else if (typeof ut === "string") {
    roles.add(ut.toLowerCase().trim());
    addIdRole(ut, roles);
  }
  return Array.from(roles);
}

function addIdRole(id, set) {
  if (id === "000000000000000") set.add("admin");
  if (id === "000000000000001") {
    set.add("students");
    set.add("student");
  }
  if (id === "000000000000002") {
    set.add("teachers");
    set.add("teacher");
  }
  if (id === "000000000000003") {
    set.add("guests");
    set.add("guest");
  }
  if (id === "000000000000004") set.add("staff");
  if (id === "000000000000005") set.add("head");
  if (id === "000000000000009") {
    set.add("superadmin");
    set.add("super_admin");
  }
  if (id === "000000000000010") set.add("reporter");
  if (id === "000000000000011") set.add("csnis_member");
  if (id === "000000000000012") set.add("head_csnis");
}

export function isSuperadmin(record = pb.authStore.record) {
  if (!record) return false;
  if (hasInvalidRoleConfiguration(record)) return false;
  const roles = getUserRoles(record);
  return (
    roles.includes("superadmin") ||
    roles.includes("super_admin") ||
    roles.includes("head")
  );
}

export function isAdmin(record = pb.authStore.record) {
  if (!record) return false;
  if (hasInvalidRoleConfiguration(record)) return false;
  const roles = getUserRoles(record);
  return (
    roles.includes("superadmin") ||
    roles.includes("super_admin") ||
    roles.includes("head")
  );
}

export function isTeacher(record = pb.authStore.record) {
  if (!record) return false;
  const roles = getUserRoles(record);
  return roles.includes("teachers") || roles.includes("teacher");
}

export function getUserType(record = pb.authStore.record) {
  if (!record) return "";
  const roles = getUserRoles(record);
  if (roles.includes("head")) return "head";
  if (roles.includes("super_admin") || roles.includes("superadmin"))
    return "super_admin";
  if (roles.includes("teachers") || roles.includes("teacher"))
    return "teachers";
  if (roles.includes("staff")) return "staff";
  if (roles.includes("admin")) return "admin";
  if (roles.includes("students") || roles.includes("student"))
    return "students";
  if (roles.includes("guests") || roles.includes("guest")) return "guests";
  return "user";
}

export async function getItems() {
  if (
    !import.meta.env.VITE_POCKETBASE_URL &&
    !import.meta.env.VITE_POCKETBASE_TARGET
  )
    return [];
  return pb
    .collection("items")
    .getFullList({ sort: "-created", requestKey: null });
}

export function normalizeDateTimeForPocketBase(value) {
  if (!value) return "";
  const raw = String(value).trim();
  if (!raw) return "";
  if (/(Z|[+-]\d{2}:\d{2})$/i.test(raw)) {
    const dt = new Date(raw.replace(" ", "T"));
    return Number.isNaN(dt.getTime()) ? raw : dt.toISOString();
  }
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2})?$/.test(raw)) {
    const normalized = raw.replace(" ", "T");
    const withSeconds =
      normalized.length === 16 ? `${normalized}:00` : normalized;
    const dt = new Date(withSeconds);
    return Number.isNaN(dt.getTime()) ? raw : dt.toISOString();
  }
  const dt = new Date(raw);
  return Number.isNaN(dt.getTime()) ? raw : dt.toISOString();
}

export async function createLoanRequest({
  itemIds,
  items,
  quantities,
  borrowerName,
  email,
  dueDate,
  note,
  teacher,
  pickup_date,
  pickup_slot,
  pickup_note,
}) {
  const currentUser = pb.authStore.record;
  if (hasInvalidRoleConfiguration(currentUser)) {
    throw new Error(
      "Role ของบัญชีไม่ถูกต้อง กรุณาติดต่อผู้ดูแลระบบเพื่อเพิ่มบทบาทหลักให้บัญชี",
    );
  }
  const isDirectToCaretaker = canBypassTeacherApproval(currentUser);

  if (!isDirectToCaretaker && !String(teacher || "").trim()) {
    throw new Error("กรุณาเลือกอาจารย์ผู้รับทราบคำขอ");
  }
  if (!isValidDueDate(dueDate)) {
    throw new Error("วันและเวลาที่ต้องการคืนต้องไม่เป็นวันหรือเวลาในอดีต");
  }

  const request = {
    items: items || itemIds,
    quantities:
      quantities ||
      Object.fromEntries((items || itemIds || []).map((id) => [id, 1])),
    borrowerName: currentUser?.name || borrowerName || currentUser?.email,
    email: currentUser?.email || email,
    dueDate: normalizeDateTimeForPocketBase(dueDate),
    note,
    requester: currentUser?.id,
    // เฉพาะ อาจารย์/บุคลากร/head/super_admin ที่ไม่ต้องเลือกอาจารย์ผู้รับทราบ ให้ส่งตรงไปรอ caretaker อนุมัติ
    // ยศ admin อย่างเดียว (หรือ admin + students) และนักศึกษา ต้องส่งให้อาจารย์รับทราบก่อนเสมอ
    teacher: isDirectToCaretaker ? currentUser?.id : teacher,
    status: isDirectToCaretaker ? "pending_caretaker" : "pending_teacher",
    ...(pickup_date && pickup_slot && isValidPickupDate(pickup_date) && isValidPickupSlot(pickup_slot)
      ? {
          pickup_date,
          pickup_slot,
          pickup_time: buildPickupIsoTime(pickup_date, pickup_slot),
          pickup_note: String(pickup_note || "").trim(),
          pickup_status: "pending_caretaker_confirm",
        }
      : {}),
  };

  // ทุก role ต้องรอ caretaker (superadmin) อนุมัติก่อนเสมอ ไม่มีการ auto-approve
  const created = await pb.collection("loan_requests").create(request);
  try {
    const itemArr = Array.isArray(request.items) ? request.items : [];
    for (const itemId of itemArr) {
      if (!itemId) continue;
      const qty = Number(request.quantities?.[itemId]) || 1;
      await pb.collection("loan_items").create({
        request: created.id,
        item: itemId,
        quantity: qty,
        status: created.status === "approved" ? "borrowed" : "pending",
      });
    }
  } catch (err) {
    console.warn("[loan_items] Sync failed (non-blocking):", err);
  }

  if (created?.id) {
    fetch("/api/loans/notify", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: created.id, event: "created" }),
    }).catch((err) => {
      console.warn("[createLoanRequest] notify failed:", err);
    });
  }

  return created;
}

export async function getTeachers() {
  try {
    const res = await fetch("/api/teachers");
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        return data;
      }
    } else {
      const payload = await res.json().catch(() => ({}));
      console.warn(
        "[getTeachers] /api/teachers returned non-OK:",
        res.status,
        extractErrorMessage(payload, `HTTP ${res.status}`),
      );
    }
  } catch (err) {
    console.warn("[getTeachers] /api/teachers failed, falling back to PocketBase client:", err);
  }

  const users = await pb
    .collection("users")
    .getFullList({ sort: "name", expand: "user_type", requestKey: null });
  return users.filter(
    (user) =>
      getUserRoles(user).includes("teachers") ||
      getUserRoles(user).includes("teacher"),
  );
}

export async function getLoanRequests(status = "", teacherId = null) {
  const filters = [];
  if (status) filters.push(pb.filter("status = {:status}", { status }));
  if (teacherId) filters.push(pb.filter("teacher = {:teacherId}", { teacherId }));
  const filter = filters.join(" && ");
  return pb
    .collection("loan_requests")
    .getFullList({
      filter,
      sort: "-created",
      expand: "requester,teacher,caretaker,items",
      requestKey: null,
    });
}

export async function getMyLoanRequests() {
  const userId = pb.authStore.record?.id;
  if (!userId) return [];
  return pb.collection("loan_requests").getFullList({
    filter: pb.filter("requester = {:userId}", { userId }),
    sort: "-created",
    expand: "requester,teacher,caretaker,items",
    requestKey: null,
  });
}

export async function updateLoanStatus(id, status, comment = "", options = {}) {
  if (status === "returned" && !isAdmin()) {
    throw new Error("เฉพาะผู้ดูแลระบบเท่านั้นที่บันทึกการคืนของได้");
  }
  const user = pb.authStore.record?.id;
  const data = { status, updated_by: user || undefined };
  const trimmed = comment ? comment.trim() : "";
  const isTeacherAction = Boolean(options?.asTeacher) || getUserType() === "teachers";

  // Load previous record early for stock sync & preserving borrower-selected pickup schedule on approval
  let previousRecord = null;
  if (isAdmin() && (status === "approved" || status === "returned")) {
    try {
      previousRecord = await pb.collection("loan_requests").getOne(id);
    } catch (err) {
      console.warn("[updateLoanStatus] failed to load previous record for stock sync:", err);
    }
  }

  if (isTeacherAction) {
    // อาจารย์ใส่เหตุผลเฉพาะตอนไม่รับทราบ (rejected) เท่านั้น
    // ตอนรับทราบ (pending_caretaker) ไม่ต้องมีเหตุผล และกฎ PocketBase ไม่อนุญาตให้แก้ teacherComment
    if (status === "rejected" && trimmed) {
      data.teacherComment = trimmed;
      data.rejectedAt = new Date().toISOString();
    }
  } else {
    // ผู้ดูแล/Admin:
    // ถ้าอนุมัติ -> บันทึกเลขครุภัณฑ์ / หมายเลขเครื่อง / MAC Address ลงใน asset_tags
    // ถ้าไม่อนุมัติ -> บันทึกเหตุผลลงใน adminComment
    if (status === "approved") {
      if (trimmed) data.asset_tags = trimmed;
      data.approvedAt = new Date().toISOString();
      const hasProposedPickup = Boolean(previousRecord?.pickup_date && previousRecord?.pickup_slot);
      data.pickup_status = hasProposedPickup ? "pending_caretaker_confirm" : "pending_user_select";
    } else if (status === "rejected") {
      if (trimmed) data.adminComment = trimmed;
      data.rejectedAt = new Date().toISOString();
    } else if (status === "returned") {
      data.returnedAt = new Date().toISOString();
    }

    if (status === "approved" || status === "returned") {
      if (user) data.caretaker = user;
    }
  }

  const updatedRecord = await pb
    .collection("loan_requests")
    .update(id, data, { expand: "requester,teacher,caretaker,items" });

  // Ask the server to record who made the decision in admin_actions (best-effort).
  if (status === "approved" || status === "rejected") {
    fetch("/api/admin/action", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id,
        action: status === "approved" ? "approve" : "reject",
      }),
    }).catch((err) => {
      console.warn("[updateLoanStatus] /api/admin/action failed:", err);
    });
  }

  const notifyEvent =
    status === "pending_caretaker"
      ? "teacher_approved"
      : status === "approved" || status === "rejected" || status === "returned"
        ? status
        : null;
  if (notifyEvent) {
    fetch("/api/loans/notify", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, event: notifyEvent }),
    }).catch((err) => {
      console.warn("[updateLoanStatus] /api/loans/notify failed:", err);
    });
  }

  if (isAdmin() && previousRecord) {
    const itemIdsToAdjust =
      Array.isArray(previousRecord.items) && previousRecord.items.length > 0
        ? previousRecord.items
        : Array.isArray(previousRecord.itemIds)
          ? previousRecord.itemIds
          : [];

    if (status === "approved" && previousRecord.status !== "approved") {
      for (const itemId of itemIdsToAdjust) {
        try {
          const item = await pb.collection("items").getOne(itemId);
          const quantity = Math.max(
            1,
            Number(previousRecord.quantities?.[itemId]) || 1,
          );
          const nextAvail = Math.max(
            0,
            (Number(item.available) || 0) - quantity,
          );
          await updateItem(itemId, { available: nextAvail });
        } catch (err) {
          console.warn(`[updateLoanStatus] stock decrement failed for item ${itemId}:`, err);
        }
      }
    } else if (status === "returned" && previousRecord.status !== "returned") {
      for (const itemId of itemIdsToAdjust) {
        try {
          const item = await pb.collection("items").getOne(itemId);
          const quantity = Math.max(
            1,
            Number(previousRecord.quantities?.[itemId]) || 1,
          );
          const nextAvail = Math.min(
            Number(item.total) || 1,
            (Number(item.available) || 0) + quantity,
          );
          await updateItem(itemId, { available: nextAvail });
        } catch (err) {
          console.warn(`[updateLoanStatus] stock restore failed for item ${itemId}:`, err);
        }
      }
    }
  }

  try {
    if (status === "returned") {
      const items = await pb
        .collection("loan_items")
        .getFullList({ filter: pb.filter("request = {:id}", { id }) });
      for (const it of items) {
        await pb.collection("loan_items").update(it.id, {
          status: "returned",
          returned_at: new Date().toISOString(),
        });
      }
    } else if (status === "approved") {
      const items = await pb
        .collection("loan_items")
        .getFullList({ filter: pb.filter("request = {:id}", { id }) });
      for (const it of items) {
        await pb.collection("loan_items").update(it.id, { status: "borrowed" });
      }
    } else if (status === "rejected") {
      const items = await pb
        .collection("loan_items")
        .getFullList({ filter: pb.filter("request = {:id}", { id }) });
      for (const it of items) {
        await pb.collection("loan_items").update(it.id, { status: "rejected" });
      }
    } else if (status === "cancelled") {
      const items = await pb
        .collection("loan_items")
        .getFullList({ filter: pb.filter("request = {:id}", { id }) });
      for (const it of items) {
        await pb
          .collection("loan_items")
          .update(it.id, { status: "cancelled" });
      }
    }
  } catch (err) {
    console.warn("[loan_items] Status update sync failed:", err);
  }

  return updatedRecord;
}

export async function markLoanReturned(id, comment = "") {
  return updateLoanStatus(id, "returned", comment);
}

export async function updateMyLoanRequest(
  id,
  { dueDate, note, teacher, quantities },
) {
  if (hasInvalidRoleConfiguration(pb.authStore.record)) {
    throw new Error(
      "Role ของบัญชีไม่ถูกต้อง กรุณาติดต่อผู้ดูแลระบบเพื่อเพิ่มบทบาทหลักให้บัญชี",
    );
  }
  if (!isValidDueDate(dueDate)) {
    throw new Error("วันและเวลาที่ต้องการคืนต้องไม่เป็นวันหรือเวลาในอดีต");
  }
  return pb
    .collection("loan_requests")
    .update(
      id,
      {
        dueDate: normalizeDateTimeForPocketBase(dueDate),
        note,
        teacher,
        quantities,
      },
      { expand: "requester,teacher,caretaker,items" },
    );
}

export async function cancelLoanRequest(id) {
  return updateLoanStatus(id, "cancelled");
}

function triggerLoanNotify(id, event) {
  fetch("/api/loans/notify", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, event }),
  }).catch((err) => {
    console.warn("[triggerLoanNotify] failed:", err);
  });
}

export async function proposePickupTime(
  id,
  { pickupDate, pickupSlot, pickupNote = "" },
) {
  if (!isValidPickupDate(pickupDate)) {
    throw new Error(
      "กรุณาเลือกวันทำการ (จันทร์–ศุกร์) และต้องไม่ใช่วันที่ผ่านมาแล้ว",
    );
  }
  if (!isValidPickupSlot(pickupSlot)) {
    throw new Error("กรุณาเลือกช่วงเวลาที่อยู่ในเวลาราชการ (09:00–16:00 น.)");
  }
  const pickupTime = buildPickupIsoTime(pickupDate, pickupSlot);
  const updated = await pb.collection("loan_requests").update(
    id,
    {
      pickup_date: pickupDate,
      pickup_slot: pickupSlot,
      pickup_time: pickupTime,
      pickup_note: String(pickupNote || "").trim(),
      pickup_status: "pending_caretaker_confirm",
    },
    { expand: "requester,teacher,caretaker,items" },
  );
  triggerLoanNotify(id, "pickup_proposed");
  return updated;
}

export async function confirmPickupTime(id) {
  if (!isAdmin()) {
    throw new Error("เฉพาะผู้ดูแลระบบเท่านั้นที่ยืนยันเวลานัดรับได้");
  }
  const updated = await pb.collection("loan_requests").update(
    id,
    {
      pickup_status: "confirmed",
      pickup_confirmed_at: new Date().toISOString(),
    },
    { expand: "requester,teacher,caretaker,items" },
  );
  triggerLoanNotify(id, "pickup_confirmed");
  return updated;
}

export async function requestPickupReschedule(id, note = "") {
  if (!isAdmin()) {
    throw new Error("เฉพาะผู้ดูแลระบบเท่านั้นที่ขอเปลี่ยนเวลานัดรับได้");
  }
  const trimmed = String(note || "").trim();
  if (!trimmed) {
    throw new Error("กรุณาระบุเหตุผลหรือช่วงเวลาที่สะดวกให้ผู้ยืมทราบ");
  }
  const updated = await pb.collection("loan_requests").update(
    id,
    {
      pickup_status: "reschedule_requested",
      caretaker_pickup_note: trimmed,
    },
    { expand: "requester,teacher,caretaker,items" },
  );
  triggerLoanNotify(id, "pickup_reschedule");
  return updated;
}

export async function markLoanPickedUp(id, receiverName = "") {
  if (!isAdmin()) {
    throw new Error("เฉพาะผู้ดูแลระบบเท่านั้นที่บันทึกการรับของได้");
  }
  const payload = {
    pickup_status: "picked_up",
  };
  const trimmedReceiver = String(receiverName || "").trim();
  if (trimmedReceiver) {
    payload.pickup_receiver_name = trimmedReceiver;
  }
  const updated = await pb.collection("loan_requests").update(
    id,
    payload,
    { expand: "requester,teacher,caretaker,items" },
  );
  triggerLoanNotify(id, "picked_up");
  return updated;
}

export async function updateLoanQuantities(id, quantities) {
  const updated = await pb
    .collection("loan_requests")
    .update(
      id,
      { quantities },
      { expand: "requester,teacher,caretaker,items" },
    );
  try {
    const loanItems = await pb
      .collection("loan_items")
      .getFullList({ filter: pb.filter("request = {:id}", { id }) });
    for (const [itemId, qty] of Object.entries(quantities)) {
      const match = loanItems.find((li) => li.item === itemId);
      if (match) {
        await pb
          .collection("loan_items")
          .update(match.id, { quantity: Number(qty) || 1 });
      }
    }
  } catch (err) {
    console.warn("[loan_items] Quantity sync failed:", err);
  }
  return updated;
}

async function adminItemsRequest(url, method, body) {
  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (pb.authStore.token) {
    headers["Authorization"] = `Bearer ${pb.authStore.token}`;
  }
  const res = await fetch(url, {
    method,
    credentials: "same-origin",
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    const info = extractErrorInfo(payload, `HTTP ${res.status}`);
    const err = new Error(info.message);
    err.status = res.status;
    err.code = info.code;
    err.requestId = info.requestId;
    err.response = payload;
    throw err;
  }
  return payload;
}

export async function createItem(data) {
  return adminItemsRequest("/api/admin/items", "POST", {
    is_active: true,
    ...data,
  });
}

export async function updateItem(id, data) {
  return adminItemsRequest(`/api/admin/items/${encodeURIComponent(id)}`, "PATCH", data);
}

export async function deleteItem(id) {
  return adminItemsRequest(`/api/admin/items/${encodeURIComponent(id)}`, "DELETE");
}

export async function archiveItem(id, is_active = false) {
  return updateItem(id, { is_active });
}
