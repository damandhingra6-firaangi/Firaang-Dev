import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/shopify", () => ({
  getStorefrontProducts: vi.fn(async () => []),
  getStorefrontProductsByCollection: vi.fn(async () => []),
}));
vi.mock("@/lib/shopify-collections", () => ({
  getShopifyCollectionTitle: vi.fn(async () => "Seasonal Collection"),
}));

import { generateMetadata } from "./page";

describe("shop listing metadata", () => {
  it("keeps audience-filtered shop views out of the index and canonicalizes to the base listing", async () => {
    const metadata = await generateMetadata({
      searchParams: Promise.resolve({ audience: "boys" }),
    });

    expect(metadata.robots).toMatchObject({ index: false });
    expect(metadata.alternates?.canonical).toBe("/shop");
  });

  it("keeps transient collection query views out of the index without changing their canonical", async () => {
    const metadata = await generateMetadata({
      searchParams: Promise.resolve({ section: "collections", collection: "seasonal" }),
    });

    expect(metadata.robots).toMatchObject({ index: false });
    expect(metadata.alternates?.canonical).toBe("/shop?section=collections&collection=seasonal");
  });

  it("continues to noindex section-based best-seller filters", async () => {
    const metadata = await generateMetadata({
      searchParams: Promise.resolve({ section: "bestsellers" }),
    });

    expect(metadata.robots).toMatchObject({ index: false });
    expect(metadata.alternates?.canonical).toBe("/shop");
  });
});
