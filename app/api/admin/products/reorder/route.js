import { NextResponse } from "next/server";
import { authorizeAdminRequest } from "@/app/lib/server/firebaseAdmin";
import { revalidatePublicProductPages } from "@/app/lib/server/productPageCache";
import { CATALOG_GROUP_ORDER } from "@/app/lib/catalog/groupOrder";
import { getProductGroupKey, getProductOrderValue } from "@/app/lib/catalog/productSort";

export const runtime = "nodejs";
const EDITOR_ROLES = new Set(["admin", "super_admin"]);

function conflict() {
  const error = new Error("Ürünler başka bir işlemde değişti. Sayfayı yenileyip sıralamayı tekrar düzenleyin.");
  error.status = 409;
  return error;
}

export async function POST(request) {
  try {
    const authorization = await authorizeAdminRequest(request, EDITOR_ROLES);
    if (!authorization.ok) return authorization.response;
    const body = await request.json().catch(() => null);
    const groups = body?.groups;
    const ids = new Set();
    const keys = new Set();
    if (!Array.isArray(groups) || !groups.length || groups.length > 3 || groups.some(group => {
      if (!CATALOG_GROUP_ORDER.includes(group?.key) || keys.has(group.key)
        || !Array.isArray(group.products) || !group.products.length) return true;
      keys.add(group.key);
      return group.products.some(product => {
        if (typeof product?.id !== "string" || !product.id || product.id.includes("/")
          || ids.has(product.id) || !Number.isFinite(product.expectedSortOrder)) return true;
        ids.add(product.id);
        return false;
      });
    })) {
      return NextResponse.json({ error: "Geçersiz ürün sıralaması." }, { status: 400 });
    }

    const products = authorization.adminDb.collection("products");
    const updated = await authorization.adminDb.runTransaction(async transaction => {
      // Read the complete groups, including hidden/passive products, before any write.
      // This also catches additions, deletions and concurrent category/order edits.
      const snapshot = await transaction.get(products.select(
        "sortOrder", "groupKey", "group", "categoryKey", "category", "main_category",
        "subcategoryKey", "subcategory", "sub_category"
      ));
      const current = new Map(snapshot.docs.map(doc => [doc.id, { ...doc.data(), id: doc.id }]));
      const changes = [];
      for (const group of groups) {
        const members = [...current.values()].filter(product => getProductGroupKey(product) === group.key);
        if (members.length !== group.products.length) throw conflict();
        group.products.forEach((product, index) => {
          const stored = current.get(product.id);
          if (!stored || getProductGroupKey(stored) !== group.key
            || getProductOrderValue(stored) !== product.expectedSortOrder) throw conflict();
          if (Number(stored.sortOrder) !== index + 1 || stored.sortOrder == null) {
            changes.push({ id: product.id, sortOrder: index + 1 });
          }
        });
      }
      for (const change of changes) {
        transaction.update(products.doc(change.id), { sortOrder: change.sortOrder });
      }
      return changes.length;
    });
    const cacheRevalidated = revalidatePublicProductPages();
    return NextResponse.json({ ok: true, updated, cacheRevalidated }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Product reorder failed:", error);
    return NextResponse.json({ error: error.status === 409 ? error.message : "Ürün sıralaması kaydedilemedi." },
      { status: error.status || 500 });
  }
}
