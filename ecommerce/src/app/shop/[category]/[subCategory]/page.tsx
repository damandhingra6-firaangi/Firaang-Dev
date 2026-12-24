import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Navbar from "@/components/Navbar";
import JewelleryComingSoonGate from "@/components/JewelleryComingSoonGate";
import ShopListing from "@/components/ShopListing";
import { isJewellerySlug } from "@/lib/jewellery";
import { createPageMetadata } from "@/lib/seo";
import { getStorefrontProducts, getStorefrontProductsForMetadata } from "@/lib/shopify";
import { buildPopulatedCategoryTree, slugify } from "@/lib/product-taxonomy";
import { humanizeHandle } from "@/lib/text";

type CategoryPageProps = {
  params: Promise<{ category: string; subCategory: string }>;
  searchParams?: Promise<{ q?: string; audience?: string }>;
};

export async function generateMetadata({ params, searchParams }: CategoryPageProps): Promise<Metadata> {
  const [{ category: categorySlug, subCategory: subCategorySlug }, filters] = await Promise.all([
    params,
    searchParams ?? Promise.resolve({ q: undefined, audience: undefined }),
  ]);
  const products = await getStorefrontProductsForMetadata(1000, { allProducts: true, detailLevel: "summary" });
  const categoryTree = buildPopulatedCategoryTree(products);
  const categoryNode = categoryTree.find((category) => slugify(category.slug) === slugify(categorySlug));
  const subCategoryNode = categoryNode?.subCategories.find(
    (subCategory) => slugify(subCategory.slug) === slugify(subCategorySlug),
  );
  const categoryName = categoryNode?.name ?? humanizeHandle(categorySlug);
  const subCategoryName = subCategoryNode?.name ?? humanizeHandle(subCategorySlug);

  return createPageMetadata({
    title: `${subCategoryName} | ${categoryName}`,
    description: `Browse ${subCategoryName.toLowerCase()} in ${categoryName.toLowerCase()} from Firaang.`,
    path: `/shop/${encodeURIComponent(categorySlug)}/${encodeURIComponent(subCategorySlug)}`,
    noIndex:
      isJewellerySlug(categorySlug) ||
      isJewellerySlug(subCategorySlug) ||
      Boolean(filters.q?.trim() || filters.audience?.trim()),
  });
}

export default async function CategorySubCategoryPage({
  params,
  searchParams,
}: CategoryPageProps) {
  const { category: categorySlug, subCategory: subCategorySlug } = await params;
  const searchParamsResolved = searchParams ? await searchParams : undefined;
  const query = searchParamsResolved?.q ?? "";
  const audience = searchParamsResolved?.audience ?? "";

  if (isJewellerySlug(categorySlug) || isJewellerySlug(subCategorySlug)) {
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

  // Build category tree to validate the requested category and sub-category exist
  const categoryTree = buildPopulatedCategoryTree(products);

  // Find the category by slug
  const normalizedCategorySlug = slugify(categorySlug);
  const categoryNode = categoryTree.find(
    (cat) => slugify(cat.slug) === normalizedCategorySlug
  );

  if (!categoryNode) {
    notFound();
  }

  // Find the sub-category by slug
  const normalizedSubCategorySlug = slugify(subCategorySlug);
  const subCategoryNode = categoryNode.subCategories.find(
    (subCat) => slugify(subCat.slug) === normalizedSubCategorySlug
  );

  const subCategoryProducts = storefrontProducts.filter(
    (product) =>
      product.categorySlug?.toLowerCase() === categoryNode.slug.toLowerCase() &&
      product.subCategorySlug?.toLowerCase() === subCategoryNode?.slug.toLowerCase(),
  );

  if (!subCategoryNode || subCategoryProducts.length === 0) {
    notFound();
  }

  return (
    <main>
      <nav aria-label="SEO subcategory product links" className="sr-only">
        <ul>
          {subCategoryProducts
            .filter((product) => Boolean(product.handle?.trim()))
            .slice(0, 300)
            .map((product) => (
              <li key={`seo-subcategory-product-${product.id}`}>
                <a href={`/products/${encodeURIComponent(product.handle!.trim())}`}>{product.name}</a>
              </li>
            ))}
        </ul>
      </nav>
      <Navbar activeSection="shop" />
      <div className="h-[68px] md:h-[72px]" />
      <ShopListing
        products={subCategoryProducts}
        categoryOptions={categoryTree}
        initialQuery={query}
        initialCategory={categoryNode.name}
        initialSubCategory={subCategoryNode.name}
        initialAudience={audience}
        initialSection="shop"
      />
    </main>
  );
}
