import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { authorizeAdminRequest, getAdminServices } from "@/app/lib/server/firebaseAdmin";
import { revalidatePublicProductPages } from "@/app/lib/server/productPageCache";
import { GROUP_OPTIONS, NEW_CATEGORY_OPTIONS, NEW_SUBCATEGORY_OPTIONS } from "@/app/satissitok/admin/products/catalogOptions";
import {
  buildNewProduct, nextProductCode, productCodePrefix, productSlug, validateNewProduct,
  PRODUCT_PHOTO_EXTENSIONS,
} from "@/app/lib/newProduct.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EDITOR_ROLES = new Set(["admin", "super_admin"]);

async function getMaxProductCode(db, prefix) {
  const snapshot = await db.collection("products").select("sku").get();
  let highest = 0;
  for (const doc of snapshot.docs) {
    for (const code of [doc.id, String(doc.get("sku") ?? "").trim()]) {
      if (/^\d{6}$/.test(code) && code.startsWith(prefix)) highest = Math.max(highest, Number(code));
    }
  }
  return highest;
}

class ProductConflict extends Error {}

function slugKey(value) {
  return productSlug(value).replaceAll("-", "");
}

function identity(value) {
  return String(value || "").trim().toLowerCase();
}

function codeCounter(db, prefix) {
  return db.collection("product_code_counters").doc(prefix);
}

export async function GET(request) {
  try {
    const auth = await authorizeAdminRequest(request, EDITOR_ROLES);
    if (!auth.ok) return auth.response;

    const group = new URL(request.url).searchParams.get("group");
    const prefix = productCodePrefix(group);
    if (!prefix) return NextResponse.json({ error: "Geçerli bir ürün grubu seçin." }, { status: 400 });
    const [max, counter] = await Promise.all([getMaxProductCode(auth.adminDb, prefix), codeCounter(auth.adminDb, prefix).get()]);
    return NextResponse.json({ code: nextProductCode(prefix, max, counter.data()?.lastIssued) });
  } catch (error) {
    console.error("Product code suggestion failed", error);
    return NextResponse.json({ error: "Stok kodu önerisi alınamadı." }, { status: 500 });
  }
}

async function reserveProductCode(db, prefix, form) {
  const snapshot = await db.collection("products").select("sku", "slug", "barcode", "brand", "manufacturerCode").get();
  const slug = productSlug(form.slug || form.name);
  const barcode = identity(form.barcode);
  const brand = identity(form.brand);
  const model = identity(form.manufacturerCode);
  let max = 0;
  for (const doc of snapshot.docs) {
    const product = doc.data();
    const sku = String(product.sku ?? "").trim();
    for (const candidate of [doc.id, sku]) {
      if (/^\d{6}$/.test(candidate) && candidate.startsWith(prefix)) max = Math.max(max, Number(candidate));
    }
    const existingSlug = productSlug(product.slug);
    const legacyBase = existingSlug.replace(/-(\d{6})(?:-\d+)?$/, (suffix, code) =>
      code === sku || code === doc.id ? "" : suffix
    );
    if ((existingSlug && [existingSlug, legacyBase].some(value => slugKey(value) === slugKey(slug))) ||
        (barcode && barcode === identity(product.barcode)) ||
        (brand && model && brand === identity(product.brand) && model === identity(product.manufacturerCode))) {
      throw new ProductConflict(`Benzer ürün zaten kayıtlı (SKU: ${sku || doc.id}). Mevcut kaydı kontrol edin.`);
    }
  }
  const counter = codeCounter(db, prefix);
  return db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(counter);
    const code = nextProductCode(prefix, max, snapshot.data()?.lastIssued);
    transaction.set(counter, { lastIssued: Number(code) });
    return code;
  });
}

async function storeProduct(db, operation, form, classification, code, imageNames) {
  const products = db.collection("products");
  const baseSlug = productSlug(form.slug || form.name);
  return db.runTransaction(async (transaction) => {
    const previous = await transaction.get(operation);
    if (previous.exists) return previous.data();

    const slug = baseSlug;
    const slugRef = db.collection("product_slug_claims").doc(slug);
    const normalizedRef = db.collection("product_slug_claims").doc("_normalized_" + slugKey(slug));
    const [claim, normalized, matches, idMatch] = await Promise.all([
      transaction.get(slugRef),
      transaction.get(normalizedRef),
      transaction.get(products.where("slug", "==", slug).limit(1)),
      transaction.get(products.doc(slug)),
    ]);
    if (claim.exists || normalized.exists || !matches.empty || idMatch.exists) {
      throw new ProductConflict("Bu ürün adresi zaten kullanılıyor. Mevcut ürünü kontrol edin.");
    }

    const outcome = { id: code, slug };
    transaction.create(products.doc(code), {
      ...buildNewProduct(form, classification, code, slug, imageNames),
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    transaction.create(slugRef, { productId: code });
    transaction.create(normalizedRef, { productId: code });
    transaction.create(operation, outcome);
    return outcome;
  });
}

function matchesPhotoType(bytes, type) {
  switch (type) {
    case "image/jpeg": return bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]));
    case "image/png": return bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    case "image/webp": return bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
    case "image/avif": return bytes.toString("ascii", 4, 8) === "ftyp" && /avif|avis/.test(bytes.toString("ascii", 8, 32));
    default: return false;
  }
}

async function clearUploadedPhotos(files, attempt) {
  const results = await Promise.allSettled(files.map(async (file) => {
    const [metadata] = await file.getMetadata().catch((error) => {
      if (Number(error.code) === 404) return [];
      throw error;
    });
    if (metadata?.metadata?.creationAttempt === attempt && metadata.generation) {
      await file.delete({ ignoreNotFound: true, ifGenerationMatch: metadata.generation });
    }
  }));
  for (const result of results) {
    if (result.status === "rejected") console.error("Product photo cleanup failed", result.reason);
  }
}

export async function POST(request) {
  const uploaded = [];
  let operation;
  let code;
  let attempt;
  let commitStarted = false;

  try {
    const auth = await authorizeAdminRequest(request, EDITOR_ROLES);
    if (!auth.ok) return auth.response;

    const body = await request.formData().catch(() => null);
    const operationId = body?.get("operationId");
    const raw = body?.get("product");
    if (typeof operationId !== "string" || !/^[a-f0-9-]{36}$/i.test(operationId) ||
      typeof raw !== "string" || raw.length > 65000) {
      return NextResponse.json({ error: "Ürün bilgileri geçersiz veya çok uzun." }, { status: 400 });
    }

    const db = auth.adminDb;
    operation = db.collection("product_creation_operations").doc(auth.requester.uid + "_" + operationId);
    const existing = await operation.get();
    if (existing.exists) return NextResponse.json(existing.data());

    let form;
    let classification;
    let photos;
    const files = body.getAll("photos");
    try {
      form = JSON.parse(raw);
      if (!form || typeof form !== "object" || Array.isArray(form)) throw new Error("Ürün bilgileri geçersiz.");
      classification = validateNewProduct(form, files, GROUP_OPTIONS, NEW_CATEGORY_OPTIONS, NEW_SUBCATEGORY_OPTIONS);
      photos = await Promise.all(files.map(async (file) => {
        const bytes = Buffer.from(await file.arrayBuffer());
        if (!matchesPhotoType(bytes, file.type)) throw new Error("Fotoğraf içeriği seçilen dosya türüyle eşleşmiyor.");
        return { bytes, type: file.type };
      }));
    } catch (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    code = await reserveProductCode(db, productCodePrefix(form.groupKey), form);
    attempt = operation.id + "_" + code;
    const bucket = photos.length ? getAdminServices().adminStorage.bucket() : null;
    const imageNames = [];
    for (const [index, photo] of photos.entries()) {
      const extension = PRODUCT_PHOTO_EXTENSIONS[photo.type];
      const name = code + (index ? "-" + index : "") + "." + extension;
      const file = bucket.file("product_images/" + name);
      uploaded.push(file);
      await file.save(photo.bytes, {
        resumable: false,
        metadata: { contentType: photo.type, metadata: { creationAttempt: attempt } },
        preconditionOpts: { ifGenerationMatch: 0 },
      });
      imageNames.push(name);
    }

    commitStarted = true;
    const outcome = await storeProduct(db, operation, form, classification, code, imageNames);
    if (outcome.id !== code) await clearUploadedPhotos(uploaded, attempt);
    revalidatePublicProductPages();
    return NextResponse.json(outcome, { status: 201 });
  } catch (error) {
    if (error instanceof ProductConflict) {
      await clearUploadedPhotos(uploaded, attempt);
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    console.error("Product creation failed", error);
    if (!commitStarted) {
      await clearUploadedPhotos(uploaded, attempt);
    } else {
      const confirmed = await operation.get().then((snapshot) => ({
        outcome: snapshot.exists ? snapshot.data() : null,
      })).catch(() => null);
      if (confirmed && confirmed.outcome?.id !== code) await clearUploadedPhotos(uploaded, attempt);
      if (confirmed?.outcome) {
        revalidatePublicProductPages();
        return NextResponse.json(confirmed.outcome);
      }
    }
    return NextResponse.json(
      { error: "Ürün kaydı doğrulanamadı. Formu kapatmadan tekrar deneyin." },
      { status: 500 }
    );
  }
}

