import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { cache } from "react";
import Navbar from "@/components/Navbar";
import Newsletter from "@/components/Newsletter";
import ProductDetailsPage, { type ProductCardLite } from "@/components/ProductDetailsPage";
import type { GridProduct } from "@/lib/catalog";
import { getProductDescriptionSummary } from "@/lib/product-description";
import { getProductByHandle, getStorefrontProducts } from "@/lib/shopify";
import { SITE_NAME, getSiteUrl } from "@/lib/site";
import { buildBreadcrumbSchema, buildProductSchema } from "@/lib/structured-data";

export const dynamic = "force-dynamic";

type ProductPageProps = {
  params: Promise<{ handle: string }>;
};

function toProductCardLite(product: GridProduct): ProductCardLite {
  return {
    id: product.id,
    handle: product.handle,
    name: product.name,
    price: product.price,
    priceAmount: product.priceAmount,
    currencyCode: product.currencyCode,
    oldPrice: product.oldPrice,
    img: product.img,
    category: product.category,
    categorySlug: product.categorySlug,
    subCategory: product.subCategory,
    subCategorySlug: product.subCategorySlug,
    audience: product.audience,
    audienceSlug: product.audienceSlug,
  };
}

const resolveProduct = cache(async (handle: string) => {
  const decodedHandle = decodeURIComponent(handle);
  const product = await getProductByHandle(decodedHandle, { cacheMode: "force-cache" }, true);

  if (product) {
    const relatedProducts = await getStorefrontProducts(12, { cacheMode: "force-cache", detailLevel: "summary" }, false);
    return { product, products: relatedProducts, redirectedHandle: null as string | null };
  }

  const correctedHandle = decodedHandle.replace(/overssized/gi, "oversized");
  if (correctedHandle !== decodedHandle) {
    const correctedProduct = await getProductByHandle(correctedHandle, { cacheMode: "force-cache" }, true);
    if (correctedProduct) {
      const relatedProducts = await getStorefrontProducts(12, { cacheMode: "force-cache", detailLevel: "summary" }, false);
      return { product: correctedProduct, products: relatedProducts, redirectedHandle: correctedHandle };
    }
  }

  const fallbackProducts = await getStorefrontProducts(12, { cacheMode: "force-cache", detailLevel: "summary" }, false);
  return { product: null, products: fallbackProducts, redirectedHandle: null as string | null };
});

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { handle } = await params;
  const { product } = await resolveProduct(handle);

  if (!product) {
    const title = "Product not found";
    const description = "We couldn't find this product.";
    const canonicalPath = `/products/${encodeURIComponent(handle)}`;

    return {
      title,
      description,
      alternates: {
        canonical: canonicalPath,
      },
      openGraph: {
        title,
        description,
        url: canonicalPath,
        type: "website",
      },
      twitter: {
        card: "summary",
        title,
        description,
      },
      robots: {
        index: false,
        follow: true,
      },
    };
  }

  const canonicalHandle = product.handle?.trim();
  const canonicalPath = canonicalHandle
    ? `/products/${encodeURIComponent(canonicalHandle)}`
    : `/products/${encodeURIComponent(handle)}`;

  const normalizedDescription = getProductDescriptionSummary(product.description ?? "") || `Shop ${product.name} from ${SITE_NAME}.`;
  const description = normalizedDescription.slice(0, 160);
  const isIndexableProduct = Boolean(canonicalHandle);

  return {
    title: product.name,
    description,
    alternates: {
      canonical: canonicalPath,
    },
    openGraph: {
      title: product.name,
      description,
      url: canonicalPath,
      type: "website",
      images: [{ url: product.img, width: 1200, height: 1600, alt: product.name }],
    },
    twitter: {
      card: "summary_large_image",
      title: product.name,
      description,
      images: [product.img],
    },
    robots: isIndexableProduct
      ? undefined
      : {
          index: false,
          follow: false,
          googleBot: {
            index: false,
            follow: false,
            noimageindex: true,
          },
        },
  };
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { handle } = await params;
  const { product, products, redirectedHandle } = await resolveProduct(handle);

  if (!product) {
    notFound();
  }

  if (redirectedHandle && redirectedHandle.toLowerCase() !== decodeURIComponent(handle).toLowerCase()) {
    const canonicalPath = `/products/${encodeURIComponent(redirectedHandle)}`;
    permanentRedirect(canonicalPath);
  }

  const siteUrl = getSiteUrl();
  const canonicalHandle = product.handle?.trim() || handle;
  const productPath = `/products/${encodeURIComponent(canonicalHandle)}`;
  const productUrl = `${siteUrl}${productPath}`;
  const categoryPath = product.categorySlug ? `/shop/${encodeURIComponent(product.categorySlug)}` : "/shop";
  const subCategoryPath =
    product.categorySlug && product.subCategorySlug
      ? `/shop/${encodeURIComponent(product.categorySlug)}/${encodeURIComponent(product.subCategorySlug)}`
      : null;

  const breadcrumbItems = [
    { name: "Home", url: `${siteUrl}/` },
    { name: "Shop", url: `${siteUrl}/shop` },
    subCategoryPath
      ? {
          name: product.subCategory || "Category",
          url: `${siteUrl}${subCategoryPath}`,
        }
      : {
          name: product.category || "Shop",
          url: `${siteUrl}${categoryPath}`,
        },
    { name: product.name, url: productUrl },
  ];

  const productSchema = buildProductSchema(product, productUrl);
  const breadcrumbSchema = buildBreadcrumbSchema(breadcrumbItems);

  return (
    <main>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />
      <Navbar />
      <div className="h-24 md:h-28" />
      <ProductDetailsPage product={product} catalogProducts={products.map(toProductCardLite)} />
      <Newsletter />
    </main>
  );
}