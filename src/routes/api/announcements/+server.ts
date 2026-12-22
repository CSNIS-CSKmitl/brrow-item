import { json } from "@sveltejs/kit";
import { createHash } from "node:crypto";
import { adminPocketBase } from "#lib/server/pocketbase";

const readRateLimit = new Map<string, { count: number; resetAt: number }>();
function checkReadRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = readRateLimit.get(key);
  if (!entry || now > entry.resetAt) {
    if (readRateLimit.size > 5000) {
      for (const [k, v] of readRateLimit) {
        if (now > v.resetAt) readRateLimit.delete(k);
      }
    }
    readRateLimit.set(key, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 30) return false;
  entry.count += 1;
  return true;
}

export async function GET() {
  try {
    const x = await adminPocketBase();
    const items = await x
      .collection("announcements")
      .getFullList({
        filter: 'status = "published"',
        sort: "-updated",
        fields:
          "id,title,body,priority,revision,link_label,link_url,source_url,targets",
      });
    return json({
      items: items.filter(
        (a: any) =>
          !a.targets?.length ||
          a.targets.includes("all") ||
          a.targets.includes("borrowly"),
      ),
      configured: true,
    });
  } catch (err) {
    console.warn("[api/announcements] GET failed:", err);
    return json({ items: [], configured: false });
  }
}
export async function POST({ request, locals, getClientAddress }: any) {
  const ip = getClientAddress();
  if (!checkReadRateLimit(locals.user?.id || ip)) {
    return json({ ok: false, recorded: false }, { status: 429 });
  }
  try {
    const p = await request.json();
    const id = String(p.announcement || p.id || "").trim();
    if (!/^[a-zA-Z0-9_-]{1,32}$/.test(id))
      return json({ ok: true, recorded: false });
    const user = locals.user?.id;
    const viewer_hash = createHash("sha256")
      .update(
        `${user || ip}:${request.headers.get("user-agent") || "unknown"}`,
      )
      .digest("hex");
    await (await adminPocketBase())
      .collection("announcement_reads")
      .create({
        announcement: id,
        revision: String(p.revision || "default").slice(0, 100),
        site: "3kzy4o7ckfcrsm9", // Borrow Item relation in services
        ...(user ? { user } : {}),
        viewer_hash,
      });
    return json({ ok: true, recorded: true });
  } catch (err) {
    console.warn("[api/announcements] POST failed:", err);
    return json({ ok: true, recorded: false });
  }
}
