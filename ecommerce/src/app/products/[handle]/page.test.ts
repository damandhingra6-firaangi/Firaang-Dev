import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getProductByHandle: vi.fn(async () => null),
  getStorefrontProducts: vi.fn(async () => []),
}));

vi.mock("@/lib/shopify", () => ({
  getProductByHandle: mocks.getProductByHandle,
  getStorefrontProducts: mocks.getStorefrontProducts,
}));

import { generateMetadata } from "./page";

describe("product page metadata", () => {
  it("keeps missing-product metadata noindex and prevents inheriting the home canonical", async () => {
    const metadata = await generateMetadata({
      params: Promise.resolve({ handle: "removed-product" }),
    });

    expect(metadata.title).toBe("Product not found");
    expect(metadata.robots).toMatchObject({ index: false, follow: true });
    expect(metadata.alternates?.canonical).toBe("/products/removed-product");
    expect(metadata.openGraph).toMatchObject({ url: "/products/removed-product" });
  });
});
