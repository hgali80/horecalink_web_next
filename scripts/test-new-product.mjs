import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import * as newProduct from "../app/lib/newProduct.mjs";

const route = readFileSync(new URL("../app/api/admin/products/route.js", import.meta.url), "utf8")
  .replace(/^import[\s\S]*?;\r?$/gm, "")
  .replace(/^export /gm, "");
const group = { key: "equipment", label: "Ekipman" };
const category = { key: "bar", groupKey: group.key, label: "Bar" };
const sub = { key: "mixer", groupKey: group.key, categoryKey: category.key, label: "Mikser" };
const form = {
  name: "Стол из нержавеющей стали", name_tr: "Türkçe yardımcı ad",
  groupKey: group.key, categoryKey: category.key, subcategoryKey: sub.key,
  vatRate: "16", order: "0", sortOrder: "0", meta: "{}", price: "10",
};

function harness({ failedWrite = false } = {}) {
  const products = new Map([["100000", { slug: "existing-product", sku: "100000" }]]);
  const collections = new Map([["products", products]]);
  const stored = new Map();
  const db = {
    collection(name) {
      if (!collections.has(name)) collections.set(name, new Map());
      const records = collections.get(name);
      const snapshot = (key) => ({ id: key, exists: records.has(key), data: () => records.get(key), get: field => records.get(key)?.[field] });
      const query = {
        where(field, op, value) {
          if (field === "slug") return { limit: () => ({ get: async () => ({
            empty: ![...records.values()].some((record) => record.slug === value),
          }) }) };
          return query;
        },
        orderBy: () => query,
        select: () => query,
        limit: () => query,
        get: async () => {
          const docs = [...records.keys()].sort().reverse().map(snapshot);
          return { docs, empty: docs.length === 0, size: docs.length };
        },
        doc(key) {
          return { id: key, get: async () => snapshot(key), records, key };
        },
      };
      return query;
    },
    async runTransaction(action) {
      const writes = [];
      const result = await action({
        get: (ref) => ref.get(),
        set: (ref, data) => writes.push([ref, data]),
        create: (ref, data) => {
          if (ref.records.has(ref.key)) throw new Error("document already exists");
          if (failedWrite && ref.records === products) throw new Error("write failed");
          writes.push([ref, data]);
        },
      });
      for (const [ref, data] of writes) ref.records.set(ref.key, data);
      return result;
    },
  };
  const context = {
    ...newProduct, URL, Buffer,
    FieldPath: { documentId: () => "id" }, FieldValue: { serverTimestamp: () => "now" },
    GROUP_OPTIONS: [group], NEW_CATEGORY_OPTIONS: [category], NEW_SUBCATEGORY_OPTIONS: [sub],
    NextResponse: { json: (body, { status = 200 } = {}) => ({ body, status }) },
    authorizeAdminRequest: async () => ({ ok: true, adminDb: db, requester: { uid: "manager" } }),
    getAdminServices: () => ({ adminStorage: { bucket: () => ({
      file: (name) => ({
        save: async (_bytes, options) => { stored.set(name, { ...options.metadata, generation: "1" }); },
        getMetadata: async () => [stored.get(name)],
        delete: async () => { stored.delete(name); },
      }),
    }) } }),
    revalidatePublicProductPages: () => true,
    console: { error() {} },
  };
  const { GET, POST } = vm.runInNewContext(route + "\n;({GET, POST})", context);
  return { products, stored, get: (key) => GET({ url: "https://localhost/api/admin/products?group=" + key }),
    post: (data = form, files = []) => POST({ formData: async () => ({
      get: (key) => key === "operationId" ? "12345678-1234-1234-1234-123456789012" : JSON.stringify(data),
      getAll: () => files,
    }) }) };
}

test("shared series and Russian SEO are derived from the correct fields", () => {
  assert.equal(newProduct.productCodePrefix("equipment"), newProduct.productCodePrefix("institutional"));
  assert.equal(newProduct.productCodePrefix("stainless-steel"), "3");
  assert.equal(newProduct.nextProductCode("1", 102399, 102401), "102402");
  const seo = newProduct.buildRussianSeo({ ...form, shortDescription: "Стол для кухни" });
  assert.equal(seo.slug, "stol-iz-nerzhaveyushchey-stali");
  assert.equal(seo.seoTitle, form.name);
  assert.equal(seo.metaDescription, "Стол для кухни");
});

test("creation allocates a code, persists manual SEO and deduplicates retries", async () => {
  const { get, post, products } = harness();
  assert.equal((await get("institutional")).body.code, "100001");
  const result = await post({ ...form, seoTitle: "Стол HoReCa" });
  assert.equal(result.status, 201);
  assert.equal(result.body.id, "100001");
  assert.equal(result.body.slug, newProduct.productSlug(form.name));
  assert.equal(products.get("100001").seoTitle, "Стол HoReCa");
  assert.equal(products.get("100001").main_category, category.label);
  assert.equal((await post()).body.id, "100001");
  products.delete("100001");
  assert.equal((await get("equipment")).body.code, "100002");
});

test("creation rejects equivalent slugs, identical barcodes and identical brand-model pairs", async () => {
  const { post, products, stored } = harness();
  products.set("100000", { sku: "100000", slug: "existing-product-100000", barcode: "12345", brand: "Anka", manufacturerCode: "A1" });
  assert.equal((await post({ ...form, slug: "Existing Product" })).status, 409);
  assert.equal((await post({ ...form, barcode: "12345" })).status, 409);
  assert.equal((await post({ ...form, brand: " ANKA ", manufacturerCode: "a1" })).status, 409);
  assert.equal(products.size, 1);
  assert.equal(stored.size, 0);
});

test("validation runs before any reservation or upload", async () => {
  const { get, post, products, stored } = harness();
  assert.equal((await post({ ...form, name: "Sadece Türkçe" })).status, 400);
  assert.equal((await post({ ...form, subcategoryKey: "other" })).status, 400);
  assert.equal((await post({ ...form, price: "", webPublished: true })).status, 400);
  assert.equal((await post(form, [new Blob(["not-a-photo"], { type: "image/png" })])).status, 400);
  assert.equal(products.size, 1);
  assert.equal(stored.size, 0);
  assert.equal((await get("equipment")).body.code, "100001");
});

test("SKU allocation uses stored SKU even when it differs from the document ID", async () => {
  const { get, post, products } = harness();
  products.set("old-product", { sku: 102500, slug: "old-product" });
  products.set("another", { sku: "312345", slug: "another" });
  assert.equal((await get("equipment")).body.code, "102501");
  assert.equal((await get("stainless-steel")).body.code, "312346");
  assert.equal((await post()).body.id, "102501");
});

test("equipment type and product family are preserved when an equipment product has no subcategory", () => {
  const flatCategory = { ...category, itemTypes: [{ key: "mixer", label: "Mikser" }] };
  const input = { ...form, subcategoryKey: "", itemTypeKey: "mixer", webPublished: true,
    productFamilyKey: "family-demo", productFamilyTitle: "Demo" };
  const classification = newProduct.validateNewProduct(input, [], [group], [flatCategory], []);
  const product = newProduct.buildNewProduct(input, classification, "100001", "mixer", []);
  assert.equal(product.subcategoryKey, "");
  assert.equal(product.itemTypeKey, "mixer");
  assert.equal(product.productFamilyKey, "family-demo");
  assert.equal(product.productFamilyTitle, "Demo");
  assert.throws(() => newProduct.validateNewProduct({ ...input, itemTypeKey: "unknown" }, [], [group], [flatCategory], []));
});

test("created files are cleaned up if product creation fails", async () => {
  const { post, products, stored } = harness({ failedWrite: true });
  const file = new Blob([Uint8Array.of(255, 216, 255, 224)], { type: "image/jpeg" });
  assert.equal((await post(form, [file])).status, 500);
  assert.equal(products.size, 1);
  assert.equal(stored.size, 0);
});
