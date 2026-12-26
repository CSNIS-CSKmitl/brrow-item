import { getPocketBaseUrl } from "#lib/server/pocketbase";
import { jsonErrorResponse } from "#lib/server/error";
import { SESSION_COOKIE } from "#lib/server/session";

export const trailingSlash = "ignore";

function normalizeSubPath(pathname) {
  let decoded = pathname.replace(/^\/api\/db/, "") || "/";
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
    return null;
  }
  if (decoded.includes("\0") || decoded.includes("\\")) return null;
  const segments = decoded.split("/");
  const normalized = [];
  for (const seg of segments) {
    if (!seg || seg === ".") continue;
    if (seg === "..") return null;
    normalized.push(seg);
  }
  return "/" + normalized.join("/");
}

function isAllowedDbPath(subPath, method) {
  if (
    subPath === "/api/realtime" ||
    subPath === "/api/oauth2-redirect" ||
    subPath === "/api/collections/users/auth-methods" ||
    subPath === "/api/collections/users/auth-with-password" ||
    subPath === "/api/collections/users/auth-with-oauth2" ||
    subPath === "/api/collections/users/auth-refresh"
  ) {
    return true;
  }
  if (
    /^\/api\/collections\/(users|items|loan_requests|loan_items)\/records(?:\/[a-zA-Z0-9_-]+)?$/.test(
      subPath,
    )
  ) {
    return true;
  }
  if (
    method === "GET" &&
    /^\/api\/files\/(items|users|pbc_[a-zA-Z0-9_]+)\/[a-zA-Z0-9_-]+\/[^/]+$/.test(
      subPath,
    )
  ) {
    return true;
  }
  return false;
}

const OAUTH2_REDIRECT_HTML = `<!doctype html>
<html lang="th">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>การเข้าสู่ระบบ — CS KMITL</title>
<style>
  :root { color-scheme: light dark; font-family: "IBM Plex Sans Thai", system-ui, -apple-system, sans-serif; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #f8fafc; color: #0f172a; padding: 24px; }
  .card { max-width: 360px; width: 100%; padding: 24px; border: 1px solid #e2e8f0; border-radius: 10px; background: #ffffff; text-align: center; }
  h1 { margin: 0 0 8px; font-size: 18px; font-weight: 600; }
  p { margin: 0 0 16px; font-size: 14px; color: #475569; line-height: 1.5; }
  button { padding: 8px 16px; border: 1px solid #cbd5e1; border-radius: 6px; background: #0f172a; color: #ffffff; font: inherit; font-size: 14px; cursor: pointer; }
  @media (prefers-color-scheme: dark) {
    body { background: #09090b; color: #f4f4f5; }
    .card { background: #18181b; border-color: #27272a; }
    p { color: #a1a1aa; }
    button { background: #f4f4f5; color: #09090b; border-color: #3f3f46; }
  }
</style>
</head>
<body>
<div class="card">
  <h1 id="title">กำลังดำเนินการ…</h1>
  <p id="message">กรุณารอสักครู่</p>
  <button type="button" onclick="window.close()">ปิดหน้าต่าง</button>
</div>
<script>
  const hash = window.location.hash || '';
  const title = document.getElementById('title');
  const message = document.getElementById('message');
  if (hash.includes('oauth2-redirect-failure')) {
    title.textContent = 'เข้าสู่ระบบไม่สำเร็จ';
    message.textContent = 'กรุณาปิดหน้าต่างนี้แล้วลองใหม่อีกครั้ง';
  } else if (hash.includes('oauth2-redirect-success')) {
    title.textContent = 'เข้าสู่ระบบสำเร็จ';
    message.textContent = 'คุณสามารถปิดหน้าต่างนี้ได้ หากหน้าต่างไม่ปิดอัตโนมัติ';
    try { window.close(); } catch {}
  } else {
    title.textContent = 'เสร็จสิ้น';
    message.textContent = 'หน้าต่างนี้ใช้สำหรับยืนยันตัวตน คุณสามารถปิดหน้าต่างนี้ได้';
  }
</script>
</body>
</html>`;

export const fallback = async ({ request, fetch, url, cookies, locals }) => {
  const pbUrl = getPocketBaseUrl();
  const subPath = normalizeSubPath(url.pathname);
  if (request.method === "GET" && (subPath === "/_" || subPath === "/_/")) {
    return new Response(OAUTH2_REDIRECT_HTML, {
      status: 200,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
      },
    });
  }
  if (!subPath || !isAllowedDbPath(subPath, request.method)) {
    return new Response(null, { status: 404 });
  }

  const targetUrl = `${pbUrl.replace(/\/+$/, "")}${subPath}${url.search}`;

  const headers = new Headers();
  for (const [key, value] of request.headers.entries()) {
    if (
      ![
        "host",
        "cookie",
        "accept-encoding",
        "content-length",
        "connection",
        "transfer-encoding",
      ].includes(key.toLowerCase())
    ) {
      headers.set(key, value);
    }
  }

  try {
    const isPost = request.method === "POST";
    const isAuthRequest =
      isPost &&
      /^\/api\/collections\/users\/(auth-with-password|auth-refresh|auth-with-oauth2)$/.test(
        subPath,
      );

    let body =
      request.method !== "GET" && request.method !== "HEAD"
        ? request.body
        : undefined;
    if (isAuthRequest) {
      body = await request.clone().arrayBuffer();
    }

    const upstream = await fetch(targetUrl, {
      method: request.method,
      headers,
      body: body ? body : undefined,
      redirect: "manual",
      // @ts-ignore
      duplex: body ? "half" : undefined,
    });

    const responseHeaders = new Headers(upstream.headers);
    for (const key of [
      "content-encoding",
      "content-length",
      "connection",
      "transfer-encoding",
      "set-cookie",
    ]) {
      responseHeaders.delete(key);
    }

    const location = responseHeaders.get("location");
    if (location) {
      const cleanPb = pbUrl.replace(/\/+$/, "");
      if (location.startsWith(cleanPb)) {
        responseHeaders.set("location", location.replace(cleanPb, "/api/db"));
      } else if (location.startsWith("/") && !location.startsWith("/api/db")) {
        responseHeaders.set("location", `/api/db${location}`);
      }
    }

    let responseBody;
    if (isAuthRequest && upstream.status >= 200 && upstream.status < 300) {
      const text = await upstream.text();
      try {
        const data = JSON.parse(text);
        if (data?.token) {
          cookies.set(SESSION_COOKIE, data.token, {
            path: "/",
            httpOnly: true,
            sameSite: "lax",
            secure: url.protocol === "https:",
            maxAge: 60 * 60 * 24 * 7,
          });
        }
      } catch (parseErr) {
        console.warn(
          "[api/db] failed to parse auth response for session cookie:",
          parseErr?.message || parseErr,
        );
      }
      responseBody = text;
    } else {
      const isHtml =
        responseHeaders.get("content-type")?.includes("text/html") ?? false;
      responseBody = isHtml ? await upstream.arrayBuffer() : upstream.body;
    }

    return new Response(responseBody, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch (err) {
    return jsonErrorResponse(err, {
      status: 502,
      code: "PB_PROXY_BAD_GATEWAY",
      message: "ไม่สามารถเชื่อมต่อระบบฐานข้อมูลได้ในขณะนี้",
      requestId: locals.requestId,
      scope: "api/db",
      context: { method: request.method, path: subPath },
    });
  }
};
