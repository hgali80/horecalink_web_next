import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const script = readFileSync(new URL("../app/api/admin/products/ai-draft/route.js", import.meta.url), "utf8")
  .replace(/^import .*;\r?$/gm, "").replace(/^export /gm, "");

test("product AI uses web research and returns only sourced technical values", async () => {
  const modelUrl = "https://example.com/kk-y";
  const model = { name: "Кофеварка КК-Y", groupKey: "equipment", categoryKey: "bar-equipment", itemTypeKey: "ice-machines",
    technical: [{ field: "power", value: "1 kW", url: modelUrl }, { field: "weight", value: "42 kg", url: "https://unknown.example/specs" }] };
  let calls = 0;
  const db = { collection: () => ({ select: () => ({ get: async () => ({ docs: [{ id: "101010", data: () => ({
    name_tr: "Kumda kahve makinesi", groupKey: "equipment", categoryKey: "bar-equipment", productFamilyKey: "family-one",
  }) }] }) }) }) };
  const context = {
    URL, AbortSignal, process: { env: { OPENAI_PRODUCT_API_KEY: "fake" } }, getAdminApp: () => ({}), getFirestore: () => db,
    PUBLIC_PRODUCTS_CACHE_TAG: "products", unstable_cache: fn => fn, NextResponse: { json: (body, options) => ({ body, ...options }) },
    authorizeAdminRequest: async () => ({ ok: true }), console: { error() {} },
    getEquipmentProductCategory: p => p.categoryKey, getProductFamilyKey: p => p.productFamilyKey, getProductFamilyTitle: () => "Test",
    NEW_CATEGORY_OPTIONS: [{ key: "bar-equipment", label: "Bar", groupKey: "equipment", itemTypes: [{ key: "ice-machines" }] }],
    NEW_SUBCATEGORY_OPTIONS: [], productSlug: () => "kofevarka-kk-y",
    fetch: async (url, options) => {
      calls++;
      assert.equal(url, "https://api.openai.com/v1/responses");
      const request = JSON.parse(options.body);
      assert.equal(request.tools[0].type, "web_search");
      assert.equal(request.store, false);
      assert.equal(request.text.format.strict, true);
      return { ok: true, json: async () => ({ status: "completed", output: [
        { type: "web_search_call", action: { sources: [{ url: modelUrl }] } },
        { type: "message", content: [{ type: "output_text", text: JSON.stringify(model) }] },
      ] }) };
    },
  };
  const post = vm.runInNewContext(script + "\n;POST", context);
  const input = { name: "Kumda kahve makinesi", url: modelUrl };
  const result = (await post({ text: async () => JSON.stringify(input) })).body;
  assert.equal(result.draft.power, "1 kW");
  assert.equal(result.evidence.power.url, modelUrl);
  assert.equal(result.draft.weight, undefined);
  assert.equal(result.draft.specs, "Мощность: 1 kW");
  assert.equal(result.references[0].familyKey, "family-one");
  assert.equal(result.references[0].exact, true);
  const lookup = (await post({ text: async () => JSON.stringify({ ...input, referencesOnly: true }) })).body;
  assert.equal(lookup.references.length, 1);
  assert.equal(calls, 1);
});
