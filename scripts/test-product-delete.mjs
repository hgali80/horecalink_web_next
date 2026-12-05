import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import * as images from "../app/lib/productImageNames.mjs";

const route = readFileSync(new URL("../app/api/admin/products/[productId]/route.js", import.meta.url), "utf8")
  .replace(/^import[\s\S]*?;\r?$/gm, "")
  .replace(/^export /gm, "");

function harness({ allowed = true, whatsappPublished = false, fileFailure = false } = {}) {
  const files = new Set(["100.jpg", "100-2.webp", "100-3.jpg", "100-4.png", "1000.jpg"]);
  const events = [];
  const data = { image_names: ["100.jpg", "100-2.webp"], imageOrderManaged: true, whatsappPublished };
  const version = { isEqual: (other) => other === version };
  const ref = {
    get: async () => ({ exists: true, data: () => data, updateTime: version }),
    async delete(options) {
      assert.equal(options.lastUpdateTime, version);
      events.push("document");
    },
  };
  const products = {
    doc: () => ref,
    select: () => ({
      get: async () => ({ docs: [
        { id: "200", data: () => ({ image_names: "100-2.webp", imageOrderManaged: true }) },
        { id: "300", data: () => ({ imageBase: "100-4" }) },
      ] }),
    }),
  };
  const bucket = {
    getFiles: async ({ prefix }) => [[...files].map((name) => ({ name: "product_images/" + name }))
      .filter((entry) => entry.name.startsWith(prefix))],
    file: (path) => ({
      async delete(options) {
        assert.equal(options.ignoreNotFound, true);
        if (fileFailure) throw new Error("Storage failed");
        const name = path.slice("product_images/".length);
        events.push(name);
        files.delete(name);
      },
    }),
  };
  const remove = vm.runInNewContext(route + "\nDELETE", {
    ...images,
    NextResponse: { json: (body, { status = 200 } = {}) => ({ body, status }) },
    authorizeAdminRequest: async () => allowed
      ? { ok: true, adminDb: { collection: () => products } }
      : { ok: false, response: { status: 403 } },
    getAdminServices: () => ({ adminStorage: { bucket: () => bucket } }),
    revalidatePublicProductPages: () => { events.push("cache"); return true; },
    console: { error() {} },
  });
  return {
    files, events,
    request: (confirmProductId = "100") => remove({ json: async () => ({ confirmProductId }) }, {
      params: Promise.resolve({ productId: "100" }),
    }),
  };
}

test("removes the product and its exclusive files, including unlisted files, and refreshes web cache", async () => {
  const { request, events, files } = harness();
  const result = await request();
  assert.equal(result.status, 200);
  assert.equal(result.body.retainedImages, 2);
  assert.deepEqual(events, ["100.jpg", "100-3.jpg", "document", "cache"]);
  assert.deepEqual([...files], ["100-2.webp", "100-4.png", "1000.jpg"]);
});

test("authorization, a matching confirmation code and WhatsApp state are checked before deleting", async () => {
  const unauthorized = harness({ allowed: false });
  assert.equal((await unauthorized.request()).status, 403);
  const unconfirmed = harness();
  assert.equal((await unconfirmed.request("200")).status, 400);
  const published = harness({ whatsappPublished: true });
  assert.equal((await published.request()).status, 409);
  assert.deepEqual([...unauthorized.events, ...unconfirmed.events, ...published.events], []);
});

test("a Storage failure leaves the product record available for retry", async () => {
  const { request, events } = harness({ fileFailure: true });
  assert.equal((await request()).status, 500);
  assert.deepEqual(events, []);
});
