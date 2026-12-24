import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { resolveShopifyProductUrl } from "@/lib/product-url";

const PREFERRED_HOSTNAME = "www.firaang.com";

export function middleware(request: NextRequest) {
  const forwardedHost = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? request.nextUrl.host;
  const forwardedProto = request.headers.get("x-forwarded-proto") ?? request.nextUrl.protocol.replace(":", "");

  const host = forwardedHost.split(",")[0]?.trim().toLowerCase() ?? "";
  const hostname = host.split(":")[0] ?? "";
  const proto = forwardedProto.split(",")[0]?.trim().toLowerCase() ?? "http";

  const isLocalHost = hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
  const isLegacyProductDetail = /^\/product\/[^/]+\/?$/.test(request.nextUrl.pathname);

  if (request.nextUrl.pathname === "/exchange-return" || request.nextUrl.pathname === "/exchange-return/") {
    const policyUrl = new URL("/pod-policy", request.url);
    if (!isLocalHost) {
      policyUrl.protocol = "https:";
      policyUrl.hostname = PREFERRED_HOSTNAME;
      policyUrl.port = "";
    }
    return NextResponse.redirect(policyUrl, 308);
  }

  const productRedirect = isLegacyProductDetail ? null : resolveShopifyProductUrl(request.nextUrl);
  if (productRedirect) {
    if (!isLocalHost) {
      productRedirect.protocol = "https:";
      productRedirect.hostname = PREFERRED_HOSTNAME;
      productRedirect.port = "";
    }
    return NextResponse.redirect(productRedirect, 301);
  }

  if (isLocalHost) {
    return NextResponse.next();
  }

  const needsWww = hostname !== PREFERRED_HOSTNAME;
  const needsHttps = proto !== "https";

  if (isLegacyProductDetail || (!needsWww && !needsHttps)) {
    return NextResponse.next();
  }

  const redirectUrl = request.nextUrl.clone();
  redirectUrl.protocol = "https:";
  redirectUrl.hostname = PREFERRED_HOSTNAME;
  redirectUrl.port = "";

  return NextResponse.redirect(redirectUrl, 308);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};