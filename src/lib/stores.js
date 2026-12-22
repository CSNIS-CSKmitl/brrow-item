import { writable, derived, get } from "svelte/store";
import { extractErrorMessage } from "./error.js";
import { items as mockItems } from "./mock-data.js";
import {
  pb,
  getUserType,
  isSuperadmin,
  isAdmin,
  isTeacher,
  getItems,
  getTeachers,
  createLoanRequest,
  establishServerSession,
  logout as pbLogout,
} from "./pocketbase.js";

const hasPb = Boolean(
  import.meta.env.VITE_POCKETBASE_URL || import.meta.env.VITE_POCKETBASE_TARGET,
);

// Auth state
export const user = writable(pb.authStore.record);
// Distinguish "still restoring the session" from "confirmed signed out".
export const authReady = writable(false);
export const userType = derived(user, ($user) => getUserType($user));
export const canAdmin = derived(user, ($user) => isAdmin($user));
export const canApprove = derived(user, ($user) => isTeacher($user));
export const isTeacherOrAdmin = derived(
  user,
  ($user) => isAdmin($user) || isTeacher($user),
);
export const isSuperadminUser = derived(user, ($user) => isSuperadmin($user));

// Shared Items & Loan Cart
export const items = writable(hasPb ? [] : mockItems);
export const itemsLoading = writable(hasPb);
export const itemsLoaded = writable(!hasPb);
export const selectedItems = writable([]);
export const panelOpen = writable(false);
export const teachers = writable([]);

// Global Toasts / Feedback
export const toastMessage = writable({ type: "", text: "" });

let unsubscribeRealtime = null;
let isRefreshingSession = false;
let initializedUserId = null;
let bootstrapPromise = null;

export async function loadItems() {
  itemsLoading.set(true);
  try {
    const list = await getItems();
    if (hasPb) items.set(list);
    else if (list.length) items.set(list);
  } catch (e) {
    console.error("Load items failed", e);
  } finally {
    itemsLoaded.set(true);
    itemsLoading.set(false);
  }
}

export async function loadTeachersList() {
  try {
    const result = await getTeachers();
    teachers.set(result);
  } catch (e) {
    console.warn("Load teachers failed", e);
    teachers.set([]);
  }
}

export function toggleItem(item) {
  let added = false;
  selectedItems.update((list) => {
    const exists = list.some((selected) => selected.id === item.id);
    added = !exists;
    return exists
      ? list.filter((selected) => selected.id !== item.id)
      : [...list, item];
  });
  toastMessage.set({
    type: "success",
    text: added
      ? `เพิ่ม "${item.name}" ลงรายการยืมแล้ว`
      : `นำ "${item.name}" ออกจากรายการยืมแล้ว`,
  });
}

export async function submitLoan(form) {
  let selected = [];
  selectedItems.subscribe((val) => (selected = val))();

  try {
    const ids = selected.map((i) => i.id);
    await createLoanRequest({
      ...form,
      itemIds: ids,
      items: ids,
      quantities:
        form.quantities || Object.fromEntries(ids.map((id) => [id, 1])),
    });
    selectedItems.set([]);
    panelOpen.set(false);
    toastMessage.set({ type: "success", text: "ส่งคำขอเรียบร้อยแล้ว" });
    return true;
  } catch (error) {
    const msg = extractErrorMessage(
      error,
      "ส่งคำขอไม่สำเร็จ กรุณาตรวจสอบสิทธิ์ PocketBase",
    );
    toastMessage.set({ type: "error", text: msg });
    throw error;
  }
}

export async function startRealtime() {
  if (unsubscribeRealtime || !pb.authStore.isValid) return;
  try {
    unsubscribeRealtime = await pb
      .collection("loan_requests")
      .subscribe("*", () => {
        // triggers realtime notifications
      });
  } catch (e) {
    console.error("Realtime connection failed", e);
  }
}

export async function stopRealtime() {
  if (unsubscribeRealtime) {
    const unsub = unsubscribeRealtime;
    unsubscribeRealtime = null;
    await unsub();
  }
}

export async function handleLogout() {
  initializedUserId = null;
  await stopRealtime().catch(() => {});
  await pbLogout();
  user.set(null);
  authReady.set(true);
  window.location.href = "/login";
}

export function loadAll({ force = false } = {}) {
  if (!pb.authStore.isValid) {
    initializedUserId = null;
    user.set(null);
    authReady.set(true);
    return Promise.resolve();
  }
  const currentRecordId = pb.authStore.record?.id || null;
  if (
    !force &&
    get(authReady) &&
    initializedUserId &&
    currentRecordId === initializedUserId
  ) {
    return Promise.resolve();
  }
  if (!bootstrapPromise) {
    bootstrapPromise = refreshAndLoad().finally(() => {
      bootstrapPromise = null;
    });
  }
  return bootstrapPromise;
}

async function refreshAndLoad() {
  if (isRefreshingSession) return;
  isRefreshingSession = true;
  try {
    const authData = await pb.collection("users").authRefresh({
      expand: "user_type",
      requestKey: null,
    });
    initializedUserId = authData?.record?.id || pb.authStore.record?.id || null;
    user.set(pb.authStore.record);
    await establishServerSession({
      token: pb.authStore.token,
      record: pb.authStore.record,
    }).catch((err) => {
      console.warn("Server session sync failed:", err);
    });
  } catch (error) {
    const status = Number(error?.status || 0);
    if (status === 401 || status === 403) {
      console.error("Borrowly session expired or unauthorized", error);
      initializedUserId = null;
      pb.authStore.clear();
      user.set(null);
      authReady.set(true);
      isRefreshingSession = false;
      return;
    }
    console.warn(
      "Transient error refreshing Borrowly session; keeping current session",
      error,
    );
    initializedUserId = pb.authStore.record?.id || null;
  } finally {
    isRefreshingSession = false;
    authReady.set(true);
  }

  // Data stores own their loading state; authentication should not block the
  // whole application while catalog data is fetched.
  void loadItems();
  void loadTeachersList();
  void startRealtime();
}

pb.authStore.onChange(() => {
  const current = pb.authStore.record;
  user.update((prev) => {
    if (
      current &&
      prev?.id === current.id &&
      !current.expand?.user_type &&
      prev.expand?.user_type
    ) {
      return {
        ...current,
        expand: { ...current.expand, user_type: prev.expand.user_type },
      };
    }
    return current;
  });
  const currentId = current?.id || null;
  if (!currentId) {
    initializedUserId = null;
    void stopRealtime();
    return;
  }
  if (initializedUserId && initializedUserId !== currentId) {
    initializedUserId = null;
  }
});
