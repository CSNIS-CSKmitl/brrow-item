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

export const fallback = async ({ request, fetch, url, cookies, locals }) => {
  const pbUrl = getPocketBaseUrl();
  const subPath = normalizeSubPath(url.pathname);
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
