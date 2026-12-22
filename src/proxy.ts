import { NextResponse, type NextRequest } from "next/server";
import { isTrustedVercelCronRequest } from "@/lib/cron-auth";
import { consumeApiRateLimit, isApiRateLimitExempt } from "@/lib/api-rate-limit";
import { env } from "@/lib/env";
import { hasSameOrigin } from "@/lib/request-origin";
import { isAllowedRequestHost } from "@/lib/request-host";

const mutatingMethods = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function contentSecurityPolicy(nonce: string) {
  const development = process.env.NODE_ENV === "development";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' 'nonce-${nonce}' 'unsafe-inline'`,
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self'${development ? " ws: wss:" : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(development ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}

export async function proxy(request: NextRequest) {
  const isScheduledPaymentCron = request.nextUrl.pathname === "/api/cron/scheduled-payments";
  const allowedHost = isAllowedRequestHost(
    request.headers.get("host"),
    env.AUTH_URL,
    env.NODE_ENV === "development",
  );
  const trustedVercelCron = isScheduledPaymentCron &&
    env.CRON_SECRET !== undefined &&
    isTrustedVercelCronRequest(request, env.CRON_SECRET, process.env.VERCEL === "1");
  if (!allowedHost && !trustedVercelCron) {
    return NextResponse.json({ error: "This host is not allowed." }, { status: 421 });
  }
  const isApiRequest = request.nextUrl.pathname.startsWith("/api/");
  if (
    isApiRequest &&
    !isScheduledPaymentCron &&
    mutatingMethods.has(request.method) &&
    !hasSameOrigin(request)
  ) {
    return NextResponse.json({ error: "Cross-origin requests are not allowed." }, { status: 403 });
  }
  if (isApiRequest && !isApiRateLimitExempt(request.nextUrl.pathname)) {
    const rateLimit = await consumeApiRateLimit(request);
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Please wait before trying again." },
        {
          status: 429,
          headers: {
            "Retry-After": String(rateLimit.retryAfterSeconds),
            "X-RateLimit-Limit": String(rateLimit.limit),
          },
        },
      );
    }
  }

  const nonce = btoa(crypto.randomUUID());
  const csp = contentSecurityPolicy(nonce);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
