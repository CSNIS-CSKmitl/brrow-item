import { env } from "node:process";

const STAFF_API_URL = "https://api.science.kmitl.ac.th/iam/o/v2/staff?limit=0";

let syncInFlight = null;

function formatStaffName(item) {
  const th = [item?.firstname_th?.trim(), item?.lastname_th?.trim()]
    .filter(Boolean)
    .join(" ");
  if (th) {
    const prefix = item?.title?.trim() ?? "";
    return `${prefix}${th}`.trim();
  }
  return [item?.firstname_en?.trim(), item?.lastname_en?.trim()]
    .filter(Boolean)
    .join(" ");
}

export function isAdminOrSuperadmin(record, identity = null) {
  const candidates = [
    record?.role,
    record?.iam_role,
    identity?.role,
    identity?.profile?.role,
  ];
  const userTypes = record?.expand?.user_type;
  if (Array.isArray(userTypes)) {
    for (const ut of userTypes) {
      candidates.push(ut?.name, ut?.slug, ut?.code);
    }
  } else if (userTypes && typeof userTypes === "object") {
    candidates.push(userTypes.name, userTypes.slug, userTypes.code);
  }
  return candidates.some((c) => {
    const v = String(c ?? "").trim().toLowerCase();
    return v === "admin" || v === "superadmin" || v === "super_admin";
  });
}

export async function syncMissingStaffNames(getAdminPb) {
  const apiKey = env.IAM_STAFF_API_KEY?.trim();
  if (!apiKey) return;
  if (syncInFlight) return syncInFlight;

  syncInFlight = (async () => {
    const res = await fetch(STAFF_API_URL, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (!res.ok) {
      throw new Error(`IAM staff API returned ${res.status}`);
    }
    const body = await res.json();
    const staffList = Array.isArray(body?.data) ? body.data : [];
    if (staffList.length === 0) return;

    const nameByEmail = new Map();
    for (const item of staffList) {
      const email = item?.email?.trim().toLowerCase();
      if (!email) continue;
      const fullName = formatStaffName(item);
      if (fullName) nameByEmail.set(email, fullName);
    }
    if (nameByEmail.size === 0) return;

    const pb = await getAdminPb();
    const emptyNameUsers = await pb.collection("users").getFullList({
      filter: 'name = ""',
      batch: 500,
    });

    for (const user of emptyNameUsers) {
      const email = user.email?.trim().toLowerCase();
      if (!email) continue;
      const matchedName = nameByEmail.get(email);
      if (!matchedName) continue;
      await pb.collection("users").update(user.id, { name: matchedName });
    }
  })()
    .catch((err) => {
      console.error("[iam-staff-sync] failed:", err);
    })
    .finally(() => {
      syncInFlight = null;
    });

  return syncInFlight;
}
