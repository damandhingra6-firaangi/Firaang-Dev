import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { middleware } from "../../middleware";
import ProductsPage, { generateMetadata } from "../app/products/page";
import ShopPage from "../app/shop/page";

vi.mock("../app/shop/page", () => ({
  default: () => null,
  generateMetadata: vi.fn(async () => ({
    title: "Shop",
    alternates: { canonical: "/shop" },
    openGraph: { url: "/shop", title: "Shop" },
    robots: { index: false },
  })),
}));

describe("product listing routing", () => {
  it("reuses the listing and updates canonical and Open Graph URLs without losing metadata", async () => {
    expect(ProductsPage).toBe(ShopPage);
    const metadata = await generateMetadata({ searchParams: Promise.resolve({ q: "hoodie" }) });
    expect(metadata.alternates?.canonical).toBe("/shop");
    expect(metadata.openGraph).toMatchObject({ url: "/shop", title: "Shop" });
    expect(metadata.robots).toEqual({ index: false });
  });

  it.each(["/product", "/product/", "/&", "/$", "/product/signature-tee"])("does not invent a destination for %s", (path) => {
    const response = middleware(new NextRequest(`https://www.firaang.com${path}?q=hoodie&category=tees`));
    expect(response.headers.get("location")).toBeNull();
  });

  it.each(["/products", "/products/signature-tee", "/shop/menswear"])("does not redirect %s", (path) => {
    expect(middleware(new NextRequest(`https://www.firaang.com${path}`)).headers.get("location")).toBeNull();
  });

  it("leaves valid legacy product details for identity validation by their route", () => {
    const response = middleware(new NextRequest("https://www.firaang.com/product/signature-tee?variant=123&utm_source=google"));
    expect(response.headers.get("location")).toBeNull();
  });

  it("permanently redirects HTTP and non-www requests to the preferred host", () => {
    const response = middleware(new NextRequest("http://firaang.com/shop?audience=boys"));
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe("https://www.firaang.com/shop?audience=boys");
  });

  it.each([
    ["http://www.firaang.com/robots.txt", "https://www.firaang.com/robots.txt"],
    ["https://firaang.com/sitemap.xml", "https://www.firaang.com/sitemap.xml"],
  ])("canonicalizes SEO resources from %s", (requestUrl, expectedUrl) => {
    const response = middleware(new NextRequest(requestUrl));
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe(expectedUrl);
  });

  it("redirects the legacy returns route directly to the canonical policy", () => {
    const response = middleware(new NextRequest("http://firaang.com/exchange-return/"));
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe("https://www.firaang.com/pod-policy");
  });
});