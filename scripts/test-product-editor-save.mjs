import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import * as productInput from "../app/lib/productInput.mjs";
import { getStoredProductImageNames } from "../app/lib/productImageNames.mjs";

const source = readFileSync(new URL("../app/satissitok/services/productService.js", import.meta.url), "utf8")
  .replace(/^import[\s\S]*?;\r?$/gm, "")
  .replace(/^export /gm, "");

function createHarness({ webOk = true, whatsappOk = true } = {}) {
  const product = { name: "Başka oturumun adı", price: 100, image_names: ["100000.jpg"], whatsappPublished: true };
  const writes = [];
  const commit = (_ref, patch) => {
    writes.push(Object.keys(patch).sort());
    Object.assign(product, patch);
  };
  const snapshot = () => ({ data: () => product });
  const update = vm.runInNewContext(source + "\nupdateProduct", {
    auth: { currentUser: { getIdToken: async () => "token" } },
    db: {},
    doc: (_db, _collection, id) => id,
    getDoc: async () => snapshot(),
    getStoredProductImageNames,
    ...productInput,
    serverTimestamp: () => "timestamp",
    updateDoc: commit,
    runTransaction: (_db, action) => action({ get: snapshot, update: commit }),
    fetch: async (url) => url.endsWith("/revalidate")
      ? { ok: webOk, status: 503 }
      : { ok: whatsappOk, json: async () => ({ error: "WhatsApp unavailable" }) },
    console: { error() {} },
  });
  return { product, writes, update };
}

test("saving only the edited price preserves another session's name and photos", async () => {
  const { product, writes, update } = createHarness();
  await update("100000", { name: "Eski ad", price: "149.50", image_names: [] }, {
    changedFields: ["price"], expectedImageNames: [],
  });
  assert.equal(product.price, 149.5);
  assert.equal(product.name, "Başka oturumun adı");
  assert.deepEqual(product.image_names, ["100000.jpg"]);
  assert.equal(writes[0].join(","), "price,updatedAt");
});

test("empty prices and invalid metadata fail validation before any write", async () => {
  const { writes, update } = createHarness();
  await assert.rejects(update("100000", { price: "" }, { changedFields: ["price"] }), /Fiyat/);
  await assert.rejects(update("100000", { meta: "[]" }, { changedFields: ["meta"] }), /JSON/);
  assert.equal(writes.length, 0);
});

test("a stale photo list blocks a photo update, while a matching list can be changed", async () => {
  const { product, writes, update } = createHarness();
  const form = { image_names: ["100000-2.jpg", "100000.jpg"] };
  await assert.rejects(update("100000", form, {
    changedFields: ["image_names"], expectedImageNames: [],
  }), /başka bir oturumda/);
  assert.equal(writes.length, 0);
  await update("100000", form, {
    changedFields: ["image_names"], expectedImageNames: ["100000.jpg"],
  });
  assert.equal(product.image_names.join(","), form.image_names.join(","));
  assert.equal(product.imageOrderManaged, true);
});

test("channel failures are reported after a successful write, and retry does not rewrite the record", async () => {
  const { product, writes, update } = createHarness({ webOk: false, whatsappOk: false });
  const result = await update("100000", { price: "200" }, { changedFields: ["price"] });
  assert.equal(product.price, 200);
  assert.equal(result.webRefreshed, false);
  assert.equal(result.whatsapp, "failed");
  await update("100000", {}, { changedFields: [] });
  assert.equal(writes.length, 1);
});

test("family changes and removal preserve price, name and photos", async () => {
  const { product, update } = createHarness();
  for (const [productFamilyKey, productFamilyTitle] of [["CE-TC1", "Table"], ["__independent__", ""]]) {
    await update("100000", { productFamilyKey, productFamilyTitle }, {
      changedFields: ["productFamilyKey", "productFamilyTitle"], expectedImageNames: [],
    });
    assert.equal(product.productFamilyKey, productFamilyKey);
    assert.equal(product.productFamilyTitle, productFamilyTitle);
    assert.equal(product.price, 100);
    assert.deepEqual(product.image_names, ["100000.jpg"]);
    assert.equal(product.name, "Başka oturumun adı");
  }
});
