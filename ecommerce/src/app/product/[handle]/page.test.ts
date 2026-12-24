import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getProductByHandle: vi.fn(),
  headers: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  permanentRedirect: vi.fn((location: string) => {
    throw new Error(`NEXT_REDIRECT:${location}`);
  }),
}));

vi.mock("next/headers", () => ({ headers: mocks.headers }));
vi.mock("next/navigation", () => ({
  notFound: mocks.notFound,
  permanentRedirect: mocks.permanentRedirect,
}));
vi.mock("@/lib/shopify", () => ({ getProductByHandle: mocks.getProductByHandle }));

import LegacyProductPage, { generateMetadata } from "./page";

describe("legacy product URLs", () => {
  beforeEach(() => {
    mocks.getProductByHandle.mockReset();
    mocks.headers.mockResolvedValue(new Headers({
      host: "firaang.com",
      "x-forwarded-proto": "http",
    }));
    mocks.notFound.mockClear();
    mocks.permanentRedirect.mockClear();
  });

  it("permanently redirects a verified product to its canonical URL and preserves query parameters", async () => {
    mocks.getProductByHandle.mockResolvedValue({
      handle: "signature-tee",
    });

    await expect(LegacyProductPage({
      params: Promise.resolve({ handle: "signature-tee" }),
      searchParams: Promise.resolve({ variant: "123", utm_source: "google" }),
    })).rejects.toThrow("NEXT_REDIRECT:");

    expect(mocks.permanentRedirect).toHaveBeenCalledWith(
      "https://www.firaang.com/products/signature-tee?variant=123&utm_source=google",
    );
  });

  it("does not redirect a legacy URL when its Shopify product no longer exists", async () => {
    mocks.getProductByHandle.mockResolvedValue(null);

    await expect(LegacyProductPage({
      params: Promise.resolve({ handle: "removed-product" }),
    })).rejects.toThrow("NEXT_NOT_FOUND");

    expect(mocks.permanentRedirect).not.toHaveBeenCalled();
  });

  it("keeps missing legacy-product metadata noindex and self-canonical", async () => {
    mocks.getProductByHandle.mockResolvedValue(null);

    const metadata = await generateMetadata({
      params: Promise.resolve({ handle: "removed-product" }),
    });

    expect(metadata.robots).toMatchObject({ index: false, follow: true });
    expect(metadata.alternates?.canonical).toBe("/product/removed-product");
  });

  it("resolves the existing misspelled oversize handle before redirecting", async () => {
    mocks.getProductByHandle
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ handle: "boxy-oversized-tee" });

    await expect(LegacyProductPage({
      params: Promise.resolve({ handle: "boxy-overssized-tee" }),
    })).rejects.toThrow("NEXT_REDIRECT:");

    expect(mocks.permanentRedirect).toHaveBeenCalledWith(
      "https://www.firaang.com/products/boxy-oversized-tee",
    );
  });
});
