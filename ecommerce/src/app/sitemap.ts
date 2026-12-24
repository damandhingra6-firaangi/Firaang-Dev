import type { MetadataRoute } from "next";
import { getStorefrontProducts } from "@/lib/shopify";
import { buildCategoryTree, slugify } from "@/lib/product-taxonomy";
import { isJewellerySlug } from "@/lib/jewellery";
import { getSiteUrl } from "@/lib/site";

export const revalidate = 300;

const STATIC_ROUTES = ["/", "/about", "/contact", "/shop", "/privacy-policy", "/shipping-policy", "/terms-and-conditions", "/pod-policy", "/size-guide"];
type SitemapEntry = MetadataRoute.Sitemap[number];

function isIndexableCategorySlug(slug?: string | null) {
  return Boolean(slug && !isJewellerySlug(slug));
}

function isIndexableProduct(product: { handle?: string | null; category?: string | null; categorySlug?: string | null; subCategory?: string | null; subCategorySlug?: string | null; tags?: string[] | null }) {
  const handle = product.handle?.trim();
  const tags = product.tags ?? [];

  if (!handle || isJewellerySlug(handle)) {
    return false;
  }

  if (
    isJewellerySlug(product.category) ||
    isJewellerySlug(product.categorySlug) ||
    isJewellerySlug(product.subCategory) ||
    isJewellerySlug(product.subCategorySlug) ||
    tags.some((tag) => isJewellerySlug(tag))
  ) {
    return false;
  }

  return true;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();

  const products = await getStorefrontProducts(1000, {
    allProducts: true,
    detailLevel: "summary",
    throwOnError: true,
  });
  const indexableProducts = products.filter(isIndexableProduct);
  const categoryTree = buildCategoryTree(products);

  const staticEntries: SitemapEntry[] = STATIC_ROUTES.map((path) => ({
    url: `${siteUrl}${path}`,
    changeFrequency: path === "/" ? ("daily" as const) : ("weekly" as const),
    priority: path === "/" ? 1 : path === "/shop" ? 0.9 : 0.7,
  }));

  const categoryEntries: SitemapEntry[] = categoryTree
    .filter((category) => {
      const categorySlug = category.slug.toLowerCase();
      return isIndexableCategorySlug(category.slug) && indexableProducts.some(
        (product) => (product.categorySlug ?? slugify(product.category ?? "")).toLowerCase() === categorySlug,
      );
    })
    .flatMap((category) => {
      const categoryPath = `/shop/${encodeURIComponent(category.slug)}`;
      const categoryProducts = indexableProducts.filter(
        (product) => (product.categorySlug ?? slugify(product.category ?? "")).toLowerCase() === category.slug.toLowerCase(),
      );

      return [
        {
          url: `${siteUrl}${categoryPath}`,
          changeFrequency: "weekly" as const,
          priority: 0.8,
        },
        ...category.subCategories
          .filter((subCategory) =>
            isIndexableCategorySlug(subCategory.slug) &&
            categoryProducts.some(
              (product) => (product.subCategorySlug ?? slugify(product.subCategory ?? "")).toLowerCase() === subCategory.slug.toLowerCase(),
            ),
          )
          .map((subCategory) => ({
            url: `${siteUrl}${categoryPath}/${encodeURIComponent(subCategory.slug)}`,
            changeFrequency: "weekly" as const,
            priority: 0.75,
          })),
      ];
    });

  const seenHandles = new Set<string>();
  const productEntries: SitemapEntry[] = indexableProducts
    .filter((product) => {
      const handle = product.handle?.trim().toLowerCase();
      if (!handle || seenHandles.has(handle)) {
        return false;
      }

      seenHandles.add(handle);
      return true;
    })
    .map((product) => {
      const lastModified = product.updatedAt ? new Date(product.updatedAt) : undefined;

      return {
        url: `${siteUrl}/products/${encodeURIComponent(product.handle!.trim())}`,
        ...(lastModified && Number.isFinite(lastModified.getTime()) ? { lastModified } : {}),
        changeFrequency: "weekly" as const,
        priority: 0.64,
      };
    });

  return [...staticEntries, ...categoryEntries, ...productEntries];
}
