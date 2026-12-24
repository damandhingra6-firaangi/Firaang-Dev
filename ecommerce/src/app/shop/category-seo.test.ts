import { describe, expect, it, vi } from "vitest";

const mockProducts = [{
  id: "oversized-tee",
  handle: "oversized-tee",
  name: "Oversized Graphic Tee",
  description: "A cotton graphic t-shirt.",
  price: "₹999",
  priceAmount: 999,
  currencyCode: "INR",
  oldPrice: "",
  img: "/oversized-tee.jpg",
  category: "T-Shirts",
  categorySlug: "t-shirts",
  subCategory: "Oversized T-Shirts",
  subCategorySlug: "oversized-t-shirts",
}];

vi.mock("@/lib/shopify", () => ({
  getStorefrontProducts: vi.fn(async () => mockProducts),
  getStorefrontProductsForMetadata: vi.fn(async () => mockProducts),
}));

import { generateMetadata as generateCategoryMetadata } from "./[category]/page";
import { generateMetadata as generateSubCategoryMetadata } from "./[category]/[subCategory]/page";

describe("category SEO metadata", () => {
  it("resolves category names from normalized route slugs and noindexes audience filters", async () => {
    const metadata = await generateCategoryMetadata({
      params: Promise.resolve({ category: "t-shirts" }),
      searchParams: Promise.resolve({ audience: "boys" }),
    });

    expect(metadata.title).toBe("T-Shirts | Shop");
    expect(metadata.alternates?.canonical).toBe("/shop/t-shirts");
    expect(metadata.robots).toMatchObject({ index: false });
  });

  it("resolves populated subcategory names and noindexes filtered variants", async () => {
    const metadata = await generateSubCategoryMetadata({
      params: Promise.resolve({ category: "t-shirts", subCategory: "oversized-t-shirts" }),
      searchParams: Promise.resolve({ q: "cotton" }),
    });

    expect(metadata.title).toBe("Oversized T-Shirts | T-Shirts");
    expect(metadata.alternates?.canonical).toBe("/shop/t-shirts/oversized-t-shirts");
    expect(metadata.robots).toMatchObject({ index: false });
  });
});
