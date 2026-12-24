import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, permanentRedirect } from "next/navigation";
import { cache } from "react";
import { getProductByHandle } from "@/lib/shopify";
import { getSiteUrl } from "@/lib/site";

type LegacyProductPageProps = {
  params: Promise<{ handle: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

const resolveLegacyProduct = cache(async (handle: string) => {
  let decodedHandle: string;

  try {
    decodedHandle = decodeURIComponent(handle);
  } catch {
    return null;
  }

  let product = await getProductByHandle(decodedHandle, { cacheMode: "force-cache" });

  if (!product) {
    const correctedHandle = decodedHandle.replace(/overssized/gi, "oversized");
    if (correctedHandle !== decodedHandle) {
      product = await getProductByHandle(correctedHandle, { cacheMode: "force-cache" });
    }
  }

  return product ? { decodedHandle, product } : null;
});

export async function generateMetadata({ params }: LegacyProductPageProps): Promise<Metadata> {
  const { handle } = await params;
  const resolved = await resolveLegacyProduct(handle);

  if (!resolved) {
    const title = "Product not found";
    const description = "We couldn't find this product.";
    const canonicalPath = `/product/${encodeURIComponent(handle)}`;

    return {
      title,
      description,
      alternates: { canonical: canonicalPath },
      robots: { index: false, follow: true },
    };
  }

  const canonicalPath = `/products/${encodeURIComponent(resolved.product.handle?.trim() || resolved.decodedHandle)}`;

  return {
    title: resolved.product.name,
    alternates: { canonical: canonicalPath },
    robots: { index: false, follow: true },
  };
}

export default async function LegacyProductPage({ params, searchParams }: LegacyProductPageProps) {
  const { handle } = await params;
  const resolved = await resolveLegacyProduct(handle);

  if (!resolved) {
    notFound();
  }

  const { product, decodedHandle } = resolved;
  const canonicalHandle = product.handle?.trim() || decodedHandle;
  const canonicalPath = `/products/${encodeURIComponent(canonicalHandle)}`;
  const requestHeaders = await headers();
  const requestHost = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "";
  const hostname = requestHost.split(",")[0]?.trim().split(":")[0]?.toLowerCase() ?? "";
  const isLocalHost = hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
  const origin = isLocalHost ? `http://${requestHost.split(",")[0]?.trim()}` : getSiteUrl();
  const target = new URL(canonicalPath, origin);
  const query = searchParams ? await searchParams : undefined;

  for (const [key, value] of Object.entries(query ?? {})) {
    if (Array.isArray(value)) {
      value.forEach((item) => target.searchParams.append(key, item));
    } else if (value !== undefined) {
      target.searchParams.set(key, value);
    }
  }

  permanentRedirect(target.toString());
}
