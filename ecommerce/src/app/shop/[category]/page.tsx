import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Navbar from "@/components/Navbar";
import JewelleryComingSoonGate from "@/components/JewelleryComingSoonGate";
import ShopListing from "@/components/ShopListing";
import { createPageMetadata } from "@/lib/seo";
import { isJewellerySlug } from "@/lib/jewellery";
import { getStorefrontProducts, getStorefrontProductsForMetadata } from "@/lib/shopify";
import { buildPopulatedCategoryTree, slugify } from "@/lib/product-taxonomy";

type CategoryPageProps = {
  params: Promise<{ category: string }>;
  searchParams?: Promise<{ q?: string; subCategory?: string; audience?: string }>;
};

export async function generateMetadata({ params, searchParams }: CategoryPageProps): Promise<Metadata> {
  const [{ category: categorySlug }, filters] = await Promise.all([
    params,
    searchParams ?? Promise.resolve({ q: undefined, subCategory: undefined, audience: undefined }),
  ]);

  const products = await getStorefrontProductsForMetadata(1000, { allProducts: true, detailLevel: "summary" });
  const categoryTree = buildPopulatedCategoryTree(products);
  const normalizedCategorySlug = slugify(categorySlug);
  const categoryNode = categoryTree.find((cat) => slugify(cat.slug) === normalizedCategorySlug);
  const categoryName = categoryNode?.name ?? categorySlug;
  const noIndex = isJewellerySlug(categorySlug) || Boolean(filters.q?.trim() || filters.audience?.trim() || filters.subCategory?.trim());

  return createPageMetadata({
    title: `${categoryName} | Shop`,
    description: `Browse ${categoryName.toLowerCase()} from Firaang.`,
    path: `/shop/${encodeURIComponent(categorySlug)}`,
    noIndex,
  });
}

export default async function CategoryPage({
  params,
  searchParams,
}: CategoryPageProps) {
  const { category: categorySlug } = await params;
  const searchParamsResolved = searchParams ? await searchParams : undefined;
  const query = searchParamsResolved?.q ?? "";
  const subCategory = searchParamsResolved?.subCategory ?? "";
  const audience = searchParamsResolved?.audience ?? "";

  if (isJewellerySlug(categorySlug) || isJewellerySlug(subCategory)) {
    return (
      <main className="min-h-screen bg-[var(--page-bg)]">
        <Navbar />
        <div className="h-24 md:h-28" />
        <JewelleryComingSoonGate backHref="/shop" />
      </main>
    );
  }

  const storefrontProducts = await getStorefrontProducts(1000, { allProducts: true, detailLevel: "full" });
  const products = storefrontProducts;

  // Build category tree to validate the requested category exists
  const categoryTree = buildPopulatedCategoryTree(products);

  // Find the category by slug
  const normalizedCategorySlug = slugify(categorySlug);
  const categoryNode = categoryTree.find(
    (cat) => slugify(cat.slug) === normalizedCategorySlug
  );

  const categoryProducts = categoryNode
    ? products.filter((product) => product.categorySlug?.toLowerCase() === categoryNode.slug.toLowerCase())
    : [];

  if (!categoryNode || categoryProducts.length === 0) {
    notFound();
  }

  return (
    <main>
      <nav aria-label="SEO category product links" className="sr-only">
        <ul>
          {categoryProducts
            .filter((product) => Boolean(product.handle?.trim()))
            .slice(0, 300)
            .map((product) => (
              <li key={`seo-category-product-${product.id}`}>
                <a href={`/products/${encodeURIComponent(product.handle!.trim())}`}>{product.name}</a>
              </li>
            ))}
        </ul>
      </nav>
      <Navbar activeSection="shop" />
      <div className="h-[68px] md:h-[72px]" />
      <ShopListing
        products={categoryProducts}
        categoryOptions={categoryTree}
        initialQuery={query}
        initialCategory={categoryNode.name}
        initialSubCategory={subCategory}
        initialAudience={audience}
        initialSection="shop"
      />
    </main>
  );
}
