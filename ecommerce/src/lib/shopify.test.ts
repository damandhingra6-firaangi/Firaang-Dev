import { afterEach, describe, expect, it, vi } from "vitest";
import { isShopifyCdnImage, shopifyImageLoader } from "./shopify-image-loader";
import {
  collectionProductsSummaryQuery,
  fetchShopifyGraphQL,
  getProductByHandle,
  getStorefrontProducts,
  getStorefrontProductsByCollection,
  getStorefrontProductsForMetadata,
  normalizeCollectionLookupKey,
  resolveCollectionHandleFromList,
} from "./shopify";

describe("collection lookup normalization", () => {
  it("resizes Shopify images at the CDN without using the server optimizer", () => {
    const src = "https://cdn.shopify.com/s/files/example.jpg?v=123";
    const resized = new URL(shopifyImageLoader({ src, width: 640 }));
    expect(resized.hostname).toBe("cdn.shopify.com");
    expect(resized.searchParams.get("v")).toBe("123");
    expect(resized.searchParams.get("width")).toBe("640");
    expect(isShopifyCdnImage("https://cdn.shopify.com.attacker.test/image.jpg")).toBe(false);
    expect(shopifyImageLoader({ src: "/local.jpg", width: 640 })).toBe("/local.jpg");
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("normalizes titles and handles into a stable key", () => {
    expect(normalizeCollectionLookupKey("Pants")).toBe("pants");
    expect(normalizeCollectionLookupKey("Firaang Original")).toBe("firaang original");
    expect(normalizeCollectionLookupKey("firaang-original")).toBe("firaang original");
  });

  it("matches a collection by title or handle across common naming differences", () => {
    const collections = [
      { handle: "pants", title: "Pants" },
      { handle: "bottomwear", title: "Bottomwear" },
      { handle: "firaang-original", title: "Firaang Original" },
      { handle: "rockstar", title: "Rockstar" },
    ];

    expect(resolveCollectionHandleFromList(collections, "Pants")).toBe("pants");
    expect(resolveCollectionHandleFromList(collections, "bottomwear")).toBe("bottomwear");
    expect(resolveCollectionHandleFromList(collections, "Firaang Original")).toBe("firaang-original");
    expect(resolveCollectionHandleFromList(collections, "rockstar")).toBe("rockstar");
  });

  it("handles invalid or empty collection inputs gracefully", () => {
    const collections = [{ handle: "pants", title: "Pants" }];

    expect(resolveCollectionHandleFromList(collections, "")).toBeNull();
    expect(resolveCollectionHandleFromList(collections, "unknown collection")).toBeNull();
  });

  it("uses a valid Shopify collection sort key for the collection summary query", () => {
    expect(collectionProductsSummaryQuery).toContain("sortKey: CREATED");
    expect(collectionProductsSummaryQuery).not.toContain("sortKey: CREATED_AT");
  });

  it("queries collection products directly by an exact Shopify handle", async () => {
    process.env.SHOPIFY_STORE_DOMAIN = "collection-products-test.myshopify.com";
    process.env.SHOPIFY_STOREFRONT_ACCESS_TOKEN = "token";
    const fetchMock = vi.fn(async (...args: Parameters<typeof fetch>) => {
      void args;
      return Response.json({
        data: {
          collection: {
            products: {
              edges: [],
              pageInfo: { hasNextPage: false, endCursor: null },
            },
          },
        },
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      getStorefrontProductsByCollection("independence-day", 250, { detailLevel: "summary" }),
    ).resolves.toEqual([]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(body.query).toContain("collection(handle: $handle)");
    expect(body.variables.handle).toBe("independence-day");
  });

  it("limits full-detail collection batches to avoid oversized Shopify queries", async () => {
    process.env.SHOPIFY_STORE_DOMAIN = "collection-products-full-test.myshopify.com";
    process.env.SHOPIFY_STOREFRONT_ACCESS_TOKEN = "token";
    const fetchMock = vi.fn(async (...args: Parameters<typeof fetch>) => {
      void args;
      return Response.json({
        data: {
          collection: {
            products: {
              edges: [],
              pageInfo: { hasNextPage: false, endCursor: null },
            },
          },
        },
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      getStorefrontProductsByCollection("genz", 250, { detailLevel: "full" }),
    ).resolves.toEqual([]);

    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(body.variables.first).toBe(3);
  });

  it("logs useful details when a collection fetch fails", async () => {
    process.env.SHOPIFY_STORE_DOMAIN = "collection-fetch-failure-test.myshopify.com";
    process.env.SHOPIFY_STOREFRONT_ACCESS_TOKEN = "token";
    const fetchMock = vi.fn(async () => new Response(null, { status: 400 }));
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      getStorefrontProductsByCollection("independence-day", 250, { detailLevel: "summary" }),
    ).resolves.toEqual([]);

    expect(warnSpy).toHaveBeenCalledWith("Shopify collection fetch failed", {
      requestedHandle: "independence-day",
      resolvedHandle: "independence-day",
      error: { name: "Error", message: "Shopify GraphQL request failed with 400" },
    });
  });

  it("coalesces and caches repeated public collection metadata requests", async () => {
    process.env.SHOPIFY_STORE_DOMAIN = "collections-test.myshopify.com";
    process.env.SHOPIFY_STOREFRONT_ACCESS_TOKEN = "token";
    const fetchMock = vi.fn().mockImplementation(async () => Response.json({
      data: { collections: { edges: [], pageInfo: { hasNextPage: false, endCursor: null } } },
    }));
    vi.stubGlobal("fetch", fetchMock);
    const { getShopifyCollectionsContent } = await import("./shopify-collections");
    await Promise.all([getShopifyCollectionsContent(), getShopifyCollectionsContent()]);
    await getShopifyCollectionsContent();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("uses the current Shopify title when a collection is renamed without changing its handle", async () => {
    process.env.SHOPIFY_STORE_DOMAIN = "collection-title-sync-test.myshopify.com";
    process.env.SHOPIFY_STOREFRONT_ACCESS_TOKEN = "token";
    const fetchMock = vi.fn().mockImplementation(async () => Response.json({
      data: {
        collections: {
          edges: [
            {
              node: {
                id: "gid://shopify/Collection/1",
                handle: "independence-day",
                title: "Made For India",
                description: "",
                updatedAt: "2026-11-16T00:00:00Z",
                image: null,
                products: { nodes: [] },
              },
            },
            {
              node: {
                id: "gid://shopify/Collection/2",
                handle: "rakhi-special",
                title: "Sibling Stories 2026",
                description: "",
                updatedAt: "2026-11-16T00:00:00Z",
                image: null,
                products: { nodes: [] },
              },
            },
            {
              node: {
                id: "gid://shopify/Collection/3",
                handle: "baby-tees",
                title: "Women'S Collection",
                description: "",
                updatedAt: "2026-11-16T00:00:00Z",
                image: null,
                products: { nodes: [] },
              },
            },
          ],
          pageInfo: { hasNextPage: false, endCursor: null },
        },
      },
    }));
    vi.stubGlobal("fetch", fetchMock);
    const { getShopifyCollectionTitle } = await import("./shopify-collections");

    await expect(getShopifyCollectionTitle("independence-day")).resolves.toBe("Made For India");
    await expect(getShopifyCollectionTitle("rakhi-special")).resolves.toBe("Sibling Stories 2026");
    await expect(getShopifyCollectionTitle("baby-tees")).resolves.toBe("Women's Collection");
  });

  it("keeps the published Streetwear collection with the Shopify handle genz", async () => {
    process.env.SHOPIFY_STORE_DOMAIN = "streetwear-collection-test.myshopify.com";
    process.env.SHOPIFY_STOREFRONT_ACCESS_TOKEN = "token";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({
      data: {
        collections: {
          edges: [
            {
              node: {
                id: "gid://shopify/Collection/335267299499",
                handle: "genz",
                title: "Streetwear",
                description: "",
                updatedAt: "2026-11-18T11:26:27Z",
                image: {
                  url: "https://cdn.shopify.com/s/files/streetwear.jpg",
                  altText: "Streetwear",
                },
                products: {
                  nodes: [
                    {
                      featuredImage: {
                        url: "https://cdn.shopify.com/s/files/streetwear-product.jpg",
                        altText: "Streetwear product",
                      },
                    },
                  ],
                },
              },
            },
          ],
          pageInfo: { hasNextPage: false, endCursor: null },
        },
      },
    })));
    const { getShopifyCollectionsContent } = await import("./shopify-collections");

    const content = await getShopifyCollectionsContent();
    const collection = content.collections.find((item) => item.id === "gid://shopify/Collection/335267299499");

    expect(collection).toMatchObject({
      id: "gid://shopify/Collection/335267299499",
      handle: "genz",
      title: "Streetwear",
      href: "/shop?section=collections&collection=genz",
      imageUrl: "https://cdn.shopify.com/s/files/streetwear.jpg",
    });
  });

  it("only exposes Rakhi collections during their configured Shopify campaign window", async () => {
    process.env.SHOPIFY_STORE_DOMAIN = "rakhi-visibility-test.myshopify.com";
    process.env.SHOPIFY_STOREFRONT_ACCESS_TOKEN = "token";
    const startDate = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const endDate = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const collectionNode = (id: string, handle: string, start: string, end: string) => ({
      id: `gid://shopify/Collection/${id}`,
      handle,
      title: "Rakhi Special",
      description: "",
      updatedAt: "2026-11-16T00:00:00Z",
      image: null,
      products: { nodes: [] },
      featuredMetafield: { value: "true" },
      campaignStartDateMetafield: { value: start },
      campaignEndDateMetafield: { value: end },
    });
    const fetchMock = vi.fn().mockImplementation(async () => Response.json({
      data: {
        collections: {
          edges: [
            { node: collectionNode("active", "rakhispecial", startDate, endDate) },
            { node: collectionNode("expired", "rakhi-special-archive", "2020-08-01", "2020-08-31") },
          ],
          pageInfo: { hasNextPage: false, endCursor: null },
        },
      },
    }));
    vi.stubGlobal("fetch", fetchMock);
    const { getShopifyCollectionsContent } = await import("./shopify-collections");

    const content = await getShopifyCollectionsContent();
    const activeCollection = content.collections.find((item) => item.handle === "rakhispecial");
    const expiredCollection = content.collections.find((item) => item.handle === "rakhi-special-archive");

    expect(activeCollection?.isSeasonallyVisible).toBe(true);
    expect(expiredCollection?.isSeasonallyVisible).toBe(false);
    expect(content.featuredCollections.map((item) => item.handle)).toEqual(["rakhispecial"]);
  });

  it("fetches every search catalog page and coalesces subsequent requests", async () => {
    process.env.SHOPIFY_STORE_DOMAIN = "search-catalog-test.myshopify.com";
    process.env.SHOPIFY_STOREFRONT_ACCESS_TOKEN = "token";
    const productNode = (index: number) => ({
      id: `gid://shopify/Product/${index}`, handle: index === 60 ? "ganpati-black-oversized-t-shirt" : `tee-${index}`,
      title: index === 60 ? "Ganpati Black Oversized T-shirt" : `Tee ${index}`, productType: "Apparel", tags: [],
      publishedAt: "2026-01-01T00:00:00Z", description: "Cotton", featuredImage: null,
      priceRange: { minVariantPrice: { amount: "1099", currencyCode: "INR" } },
      compareAtPriceRange: { minVariantPrice: { amount: "1210", currencyCode: "INR" } },
      options: [{ name: "Size", values: ["S", "XL"] }],
    });
    const fetchMock = vi.fn().mockImplementation(async (_input, init) => {
      const { variables } = JSON.parse(init.body);
      const nextPage = variables.after === "page-1";
      return Response.json({ data: { products: {
        edges: nextPage ? [{ node: productNode(60) }] : Array.from({ length: 60 }, (_, index) => ({ node: productNode(index) })),
        pageInfo: { hasNextPage: !nextPage, endCursor: nextPage ? "page-2" : "page-1" },
      } } });
    });
    vi.stubGlobal("fetch", fetchMock);
    const options = { allProducts: true, throwOnError: true };
    const [products, concurrentProducts] = await Promise.all([getStorefrontProducts(40, options), getStorefrontProducts(40, options)]);
    expect(products).toHaveLength(61);
    expect(products[60].handle).toBe("ganpati-black-oversized-t-shirt");
    expect(products[60].optionGroups).toEqual([{ name: "Size", values: ["S", "XL"] }]);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).query).toMatch(/options\s*\{\s*name\s*values/);
    expect(concurrentProducts).toEqual(products);
    await getStorefrontProducts(40, options);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("fetches one product by handle instead of a catalog-wide query", async () => {
    process.env.SHOPIFY_STORE_DOMAIN = "example-store.myshopify.com";
    process.env.SHOPIFY_STOREFRONT_ACCESS_TOKEN = "token";

    const fetchMock = vi.fn(async (...args: Parameters<typeof fetch>) => {
      void args;
      return Response.json({
          data: {
            product: {
              id: "gid://shopify/Product/123",
              handle: "classic-tee",
              title: "Classic Tee",
              productType: "Apparel",
              tags: ["new"],
              publishedAt: "2025-01-01T00:00:00Z",
              updatedAt: "2026-02-01T00:00:00Z",
              description: "A simple tee.",
              descriptionHtml: "<style>a { color: red; }</style><p>A <strong>simple</strong> tee.</p>",
              featuredImage: { url: "https://cdn.example.com/1.jpg", altText: "Classic Tee" },
              images: { nodes: [{ url: "https://cdn.example.com/1.jpg", altText: "Classic Tee" }] },
              media: { nodes: [] },
              priceRange: { minVariantPrice: { amount: "1000", currencyCode: "INR" } },
              compareAtPriceRange: { minVariantPrice: { amount: "1500", currencyCode: "INR" } },
              options: [{ name: "Size", values: ["S", "M"] }],
              sizeChartJson: null,
              sizeChart: null,
              variants: {
                edges: [
                  {
                    node: {
                      id: "gid://shopify/ProductVariant/1",
                      title: "S",
                      availableForSale: true,
                      image: { url: "https://cdn.example.com/1.jpg", altText: "Classic Tee" },
                      price: { amount: "1000", currencyCode: "INR" },
                      compareAtPrice: { amount: "1500", currencyCode: "INR" },
                      selectedOptions: [{ name: "Size", value: "S" }],
                    },
                  },
                ],
              },
              selectedOrFirstAvailableVariant: {
                id: "gid://shopify/ProductVariant/1",
                title: "S",
                availableForSale: true,
                image: { url: "https://cdn.example.com/1.jpg", altText: "Classic Tee" },
                price: { amount: "1000", currencyCode: "INR" },
                compareAtPrice: { amount: "1500", currencyCode: "INR" },
                selectedOptions: [{ name: "Size", value: "S" }],
              },
            },
          },
      });
    });

    vi.stubGlobal("fetch", fetchMock);

    const product = await getProductByHandle("classic-tee");

    expect(product?.handle).toBe("classic-tee");
    expect(product?.name).toBe("Classic Tee");
    expect(product?.description).toBe("A simple tee.");
    expect(product?.updatedAt).toBe("2026-02-01T00:00:00Z");
    expect(product?.descriptionHtml).toBe("<p>A <strong>simple</strong> tee.</p>");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: "POST",
      headers: expect.objectContaining({
        "Content-Type": "application/json",
      }),
    });
    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(body.query).toContain("product(handle: $handle)");
  });

  it("surfaces Shopify GraphQL timeout failures without masking the underlying error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("fetch failed", { cause: Object.assign(new Error(), { code: "ETIMEDOUT" }) });
      }),
    );

    await expect(
      fetchShopifyGraphQL({
        endpoint: "https://example-store.myshopify.com/api/2026-04/graphql.json",
        storefrontAccessToken: "token",
        query: "query { shop { name } }",
        variables: {},
      }),
    ).rejects.toThrow(/ETIMEDOUT|fetch failed|timed out/i);
  });

  it("retries safe catalog queries with a leading GraphQL comment", async () => {
    const fetchMock = vi.fn()
      .mockRejectedValueOnce(new TypeError("fetch failed", { cause: Object.assign(new Error(), { code: "ETIMEDOUT" }) }))
      .mockResolvedValueOnce(Response.json({ data: { shop: { name: "Firaang" } } }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await fetchShopifyGraphQL({
      endpoint: "https://comment-query.myshopify.com/api/2026-04/graphql.json",
      storefrontAccessToken: "token",
      query: "#graphql\n  query { shop { name } }",
    });
    expect(result).toEqual({ data: { shop: { name: "Firaang" } } });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("falls back to local catalog data when metadata Shopify requests time out", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("fetch failed", { cause: Object.assign(new Error(), { code: "ETIMEDOUT" }) });
      }),
    );

    const products = await getStorefrontProductsForMetadata(40, { detailLevel: "summary" });

    expect(products.length).toBeGreaterThan(0);
    expect(products[0]?.name).toBeTruthy();
  });
});
