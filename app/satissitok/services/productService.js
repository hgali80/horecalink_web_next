// app/satissitok/services/productService.js
import {
  collection,
  doc,
  documentId,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  runTransaction,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";

import {
  ref as storageRef,
  uploadBytes,
  getDownloadURL,
  getMetadata,
} from "firebase/storage";

import { auth, db, storage } from "@/firebase";
import { getStoredProductImageNames } from "@/app/lib/productImageNames.mjs";

async function revalidatePublicProductPages() {
  try {
    const user = auth.currentUser;
    if (!user) return false;

    const idToken = await user.getIdToken();
    const response = await fetch("/api/admin/products/revalidate", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
      cache: "no-store",
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    return true;
  } catch (error) {
    // The write is already complete. The one-hour ISR fallback prevents a
    // transient invalidation failure from leaving the public page stale forever.
    console.error("Public product cache could not be refreshed:", error);
    return false;
  }
}


export async function syncProductWhatsApp(productId, published) {
  const user = auth.currentUser;
  if (!user) throw new Error("WhatsApp için oturum açmanız gerekiyor.");
  const response = await fetch(`/api/admin/products/${encodeURIComponent(productId)}/whatsapp`, {
    method: "POST",
    headers: { Authorization: `Bearer ${await user.getIdToken()}`, "Content-Type": "application/json" },
    body: JSON.stringify(typeof published === "boolean" ? { published } : {}),
  });
  const result = await response.json();
  if (!response.ok) {
    const error = new Error(result.error || "WhatsApp senkronizasyonu başarısız.");
    error.whatsappPublished = result.published;
    throw error;
  }
  return result;
}

function toStr(x) {
  return (x ?? "").toString().trim();
}

function num(x, fallback = 0) {
  const n = Number(x);
  return Number.isFinite(n) ? n : fallback;
}

function bool(x, fallback = false) {
  if (typeof x === "boolean") return x;
  const s = toStr(x).toLowerCase();
  if (["true", "1", "yes", "evet"].includes(s)) return true;
  if (["false", "0", "no", "hayir", "hayır"].includes(s)) return false;
  return fallback;
}

function csvToArr(x, { suffix = "" } = {}) {
  const s = toStr(x);
  if (!s) return [];
  return s
    .split(/[\n,;]+/)
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t) => {
      if (!suffix) return t;
      return t.toLowerCase().endsWith(suffix.toLowerCase()) ? t : `${t}${suffix}`;
    });
}

function parseTags(value) {
  if (Array.isArray(value)) return value.map(toStr).filter(Boolean);
  return csvToArr(value);
}

function parseMeta(value) {
  if (value && typeof value === "object" && !Array.isArray(value)) return value;

  const raw = toStr(value);
  if (!raw) return {};

  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function normalizeAdminProductRecord(id, raw = {}) {
  const sku = toStr(raw.sku || raw.stock_code || id);
  const name = toStr(raw.name || raw.name_ru || raw.name_tr);
  const nameTr = toStr(raw.name_tr || raw.name);
  const mainCategory = toStr(raw.main_category || raw.categoryKey || raw.category);
  const subCategory = toStr(raw.sub_category || raw.subcategoryKey || raw.subcategory);

  return {
    id: toStr(id),
    ...raw,
    sku,
    stock_code: sku,
    manufacturerCode: toStr(raw.manufacturerCode || sku),
    name,
    name_tr: nameTr,
    shortDescription: toStr(raw.shortDescription),
    highlightLines: toStr(raw.highlightLines),
    barcode: toStr(raw.barcode),
    badge: toStr(raw.badge),
    main_category: mainCategory,
    sub_category: subCategory,
    category: toStr(raw.category || mainCategory),
    categoryKey: toStr(raw.categoryKey || mainCategory),
    subcategory: toStr(raw.subcategory || subCategory),
    subcategoryKey: toStr(raw.subcategoryKey || subCategory),
    group: toStr(raw.group || raw.groupKey),
    groupKey: toStr(raw.groupKey || raw.group),
    slug: toStr(raw.slug),
    imageBase: toStr(raw.imageBase || sku),
    imageOrderManaged: raw.imageOrderManaged === true,
    catalogPdf: toStr(raw.catalogPdf),
    technicalPdf: toStr(raw.technicalPdf),
    videoUrl: toStr(raw.videoUrl),
    capacity: toStr(raw.capacity),
    dimensions: toStr(raw.dimensions),
    fuelType: toStr(raw.fuelType),
    material: toStr(raw.material),
    packQty: raw.packQty === "" ? "" : raw.packQty ?? "",
    caseQty: raw.caseQty === "" ? "" : raw.caseQty ?? "",
    unitType: toStr(raw.unitType),
    power: toStr(raw.power),
    voltage: toStr(raw.voltage),
    warranty: toStr(raw.warranty),
    weight: raw.weight ?? "",
    popular: toStr(raw.popular),
    searchText: toStr(raw.searchText),
    description: toStr(raw.description),
    specs: toStr(raw.specs),
    order: num(raw.order ?? raw.sortOrder, 0),
    sortOrder: num(raw.sortOrder ?? raw.order, 0),
    active: bool(raw.active, true),
    webPublished: bool(raw.webPublished, false),
    whatsappPublished: bool(raw.whatsappPublished, false),
    isNew: bool(raw.isNew, false),
    saleEnabled: bool(raw.saleEnabled, true),
    purchaseEnabled: bool(raw.purchaseEnabled, true),
    stockTracked: bool(raw.stockTracked, true),
    price: num(raw.price, 0),
    vatRate: num(raw.vatRate, 16),
    productType: toStr(raw.productType) || "sale_item",
    unit: toStr(raw.unit),
    brand: toStr(raw.brand),
    image_names: Array.isArray(raw.image_names)
      ? raw.image_names.map(toStr).filter(Boolean)
      : csvToArr(raw.image_names, { suffix: ".jpg" }),
    binding_codes: Array.isArray(raw.binding_codes)
      ? raw.binding_codes.map(toStr).filter(Boolean)
      : csvToArr(raw.binding_codes),
    tags: parseTags(raw.tags),
    meta: parseMeta(raw.meta),
    createdAt: raw.createdAt ?? "",
    updatedAt: raw.updatedAt ?? "",
  };
}

/**
 * ✅ Dosya isimlendirme kuralı:
 * - ilk foto: <code>.jpg
 * - sonraki: <code>-1.jpg, <code>-2.jpg, ...
 */
export function buildNextImageNames(stockCode, countToAdd, existingNames = []) {
  const code = toStr(stockCode);
  if (!code) throw new Error("stock_code boş olamaz.");

  const existing = new Set((existingNames || []).map((x) => toStr(x)).filter(Boolean));

  const names = [];
  let idx = 0;

  while (names.length < countToAdd) {
    const name = idx === 0 ? `${code}.jpg` : `${code}-${idx}.jpg`;
    if (!existing.has(name) && !names.includes(name)) {
      names.push(name);
    }
    idx += 1;
    if (idx > 9999) throw new Error("Çok fazla foto adı üretmeye çalışıyorsun.");
  }

  return names;
}

/**
 * Storage path:
 * product_images/<filename>
 */
export async function uploadProductImages({
  stockCode,
  files,
  existingImageNames = [],
  onProgress, // opsiyonel
}) {
  const code = toStr(stockCode);
  if (!code) throw new Error("Önce stock_code girmen lazım.");
  const list = Array.from(files || []);
  if (list.length === 0) return { imageNames: existingImageNames, uploaded: [] };

  const occupiedNames = [...existingImageNames];
  const newNames = [];
  while (newNames.length < list.length) {
    const [name] = buildNextImageNames(code, 1, occupiedNames);
    occupiedNames.push(name);
    try {
      await getMetadata(storageRef(storage, `product_images/${name}`));
    } catch (error) {
      if (error.code !== "storage/object-not-found") throw error;
      newNames.push(name);
    }
  }

  const uploaded = [];

  for (let i = 0; i < list.length; i++) {
    const file = list[i];
    const filename = newNames[i]; // örn: 111222-2.jpg
    const path = `product_images/${filename}`;

    if (onProgress) onProgress({ index: i, total: list.length, filename, stage: "uploading" });

    const r = storageRef(storage, path);
    await uploadBytes(r, file, {
      contentType: file.type || "image/jpeg",
    });

    // URL’i zorunlu tutmuyoruz; gerekirse UI’da preview için kullanılır
    let url = "";
    try {
      url = await getDownloadURL(r);
    } catch {}

    uploaded.push({ filename, path, url });

    if (onProgress) onProgress({ index: i, total: list.length, filename, stage: "done" });
  }

  const merged = [...(existingImageNames || []).map(toStr).filter(Boolean), ...newNames];

  return { imageNames: merged, uploaded };
}

/**
 * UI formundan gelen raw objeyi Firestore ürün şemasına normalize eder.
 */
export function normalizeProductInput(raw) {
  const stock_code = toStr(raw.stock_code || raw.sku || raw.id);
  if (!stock_code) throw new Error("stock_code zorunlu.");

  const mainCategory = toStr(raw.main_category || raw.categoryKey || raw.category);
  const subCategory = toStr(raw.sub_category || raw.subcategoryKey || raw.subcategory);
  const groupKey = toStr(raw.groupKey || raw.group);

  const product = {
    main_category: mainCategory,
    sub_category: subCategory,
    barcode: toStr(raw.barcode),
    stock_code: stock_code,
    sku: toStr(raw.sku || stock_code),
    manufacturerCode: toStr(raw.manufacturerCode || raw.sku || stock_code),
    name: toStr(raw.name),
    name_tr: toStr(raw.name_tr),
    shortDescription: toStr(raw.shortDescription),
    highlightLines: toStr(raw.highlightLines),
    unit: toStr(raw.unit),
    brand: toStr(raw.brand),
    badge: toStr(raw.badge),
    description: toStr(raw.description),
    specs: toStr(raw.specs),
    category: toStr(raw.category || mainCategory),
    categoryKey: toStr(raw.categoryKey || mainCategory),
    subcategory: toStr(raw.subcategory || subCategory),
    subcategoryKey: toStr(raw.subcategoryKey || subCategory),
    group: toStr(raw.group || groupKey),
    groupKey: groupKey,
    slug: toStr(raw.slug),
    imageBase: toStr(raw.imageBase || stock_code),
    catalogPdf: toStr(raw.catalogPdf),
    technicalPdf: toStr(raw.technicalPdf),
    videoUrl: toStr(raw.videoUrl),
    capacity: toStr(raw.capacity),
    dimensions: toStr(raw.dimensions),
    fuelType: toStr(raw.fuelType),
    material: toStr(raw.material),
    packQty: raw.packQty === "" ? null : raw.packQty ?? null,
    caseQty: raw.caseQty === "" ? null : raw.caseQty ?? null,
    unitType: toStr(raw.unitType),
    power: toStr(raw.power),
    voltage: toStr(raw.voltage),
    warranty: toStr(raw.warranty),
    weight: raw.weight === "" ? null : raw.weight ?? null,
    popular: toStr(raw.popular),
    searchText: toStr(raw.searchText),

    price: num(raw.price, 0),
    order: num(raw.order, 0),
    sortOrder: num(raw.sortOrder ?? raw.order, 0),

    image_names: Array.isArray(raw.image_names)
      ? raw.image_names.map(toStr).filter(Boolean)
      : csvToArr(raw.image_names, { suffix: ".jpg" }),

    binding_codes: Array.isArray(raw.binding_codes)
      ? raw.binding_codes.map(toStr).filter(Boolean)
      : csvToArr(raw.binding_codes),

    tags: parseTags(raw.tags),
    meta: parseMeta(raw.meta),

    active: bool(raw.active, true),
    webPublished: bool(raw.webPublished, false),
    isNew: bool(raw.isNew, false),
    productType: toStr(raw.productType) || "sale_item",
    stockTracked: bool(raw.stockTracked, true),
    saleEnabled: bool(raw.saleEnabled, true),
    purchaseEnabled: bool(raw.purchaseEnabled, true),
    vatRate: num(raw.vatRate, 16),
  };

  return product;
}

export async function getProduct(productId) {
  const id = toStr(productId);
  const ref = doc(db, "products", id);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  return normalizeAdminProductRecord(snap.id, snap.data());
}

export async function createProduct(raw) {
  const p = normalizeProductInput(raw);
  const ref = doc(db, "products", p.stock_code);

  const exists = await getDoc(ref);
  if (exists.exists()) {
    throw new Error(`Bu stock_code zaten var: ${p.stock_code}`);
  }

  await setDoc(ref, {
    ...p,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await revalidatePublicProductPages();

  return p.stock_code;
}

function validateChanges(form, changedFields) {
  const numbers = [
    ["price", "Fiyat", 0, Infinity, false, false],
    ["vatRate", "KDV oranı", 0, 100, false, false],
    ["order", "Sıra", -Infinity, Infinity, true, false],
    ["sortOrder", "Liste sırası", -Infinity, Infinity, true, false],
    ["packQty", "Paket içi miktar", 1, Infinity, true, true],
    ["caseQty", "Koli içi miktar", 1, Infinity, true, true],
  ];
  for (const [key, label, min, max, integer, optional] of numbers) {
    if (!changedFields.includes(key)) continue;
    const value = String(form[key] ?? "").trim();
    if (!value && optional) continue;
    const number = Number(value);
    if (!value || !Number.isFinite(number) || number < min || number > max || (integer && !Number.isInteger(number))) {
      throw new Error(label + " için geçerli bir değer girin.");
    }
  }

  if (changedFields.includes("meta")) {
    try {
      const meta = JSON.parse(form.meta);
      if (!meta || typeof meta !== "object" || Array.isArray(meta)) throw new Error();
    } catch {
      throw new Error("Meta bilgisi geçerli bir JSON nesnesi olmalı. Temizlemek için {} girin.");
    }
  }
}

export async function updateProduct(productId, form, { changedFields, expectedImageNames }) {
  const id = toStr(productId);
  if (!id) throw new Error("productId zorunlu.");

  validateChanges(form, changedFields);
  const normalized = normalizeProductInput({ ...form, stock_code: id });
  const changes = Object.fromEntries(
    changedFields.filter((key) => Object.hasOwn(normalized, key))
      .map((key) => [key, normalized[key]])
  );

  for (const key of ["packQty", "caseQty"]) {
    if (changes[key] != null) changes[key] = Number(changes[key]);
  }

  if (Object.hasOwn(changes, "image_names")) {
    changes.imageOrderManaged = true;
    await runTransaction(db, async (transaction) => {
      const ref = doc(db, "products", id);
      const snapshot = await transaction.get(ref);
      const currentNames = getStoredProductImageNames(snapshot.data(), { includeFallback: false });
      if (JSON.stringify(currentNames) !== JSON.stringify(expectedImageNames)) {
        throw new Error("Fotoğraf listesi başka bir oturumda değişti. Sayfayı yenileyip tekrar dene.");
      }
      transaction.update(ref, { ...changes, updatedAt: serverTimestamp() });
    });
  } else if (Object.keys(changes).length) {
    await updateDoc(doc(db, "products", id), { ...changes, updatedAt: serverTimestamp() });
  }

  const webRefreshed = await revalidatePublicProductPages();
  try {
    const product = await getDoc(doc(db, "products", id));
    if (product.data()?.whatsappPublished !== true) {
      return { webRefreshed, whatsapp: "unpublished" };
    }
    await syncProductWhatsApp(id);
    return { webRefreshed, whatsapp: "synced" };
  } catch {
    return { webRefreshed, whatsapp: "failed" };
  }
}

export async function updateProductFlags(productId, patch = {}) {
  if (Object.prototype.hasOwnProperty.call(patch, "whatsappPublished")) {
    return await syncProductWhatsApp(productId, patch.whatsappPublished);
  }
  const id = toStr(productId);
  if (!id) throw new Error("productId zorunlu.");

  const updates = {
    updatedAt: serverTimestamp(),
  };

  if (Object.prototype.hasOwnProperty.call(patch, "active")) {
    updates.active = patch.active === true;
  }

  if (Object.prototype.hasOwnProperty.call(patch, "webPublished")) {
    updates.webPublished = patch.webPublished === true;
  }

  const ref = doc(db, "products", id);
  await updateDoc(ref, updates);
  await revalidatePublicProductPages();
  return id;
}

export async function updateProductsFlags(productIds = [], patch = {}) {
  const ids = Array.from(new Set((productIds || []).map(toStr).filter(Boolean)));
  if (!ids.length) return [];

  const chunkSize = 400;
  for (let i = 0; i < ids.length; i += chunkSize) {
    const batch = writeBatch(db);
    const chunk = ids.slice(i, i + chunkSize);

    for (const id of chunk) {
      const ref = doc(db, "products", id);
      const updates = {
        updatedAt: serverTimestamp(),
      };

      if (Object.prototype.hasOwnProperty.call(patch, "active")) {
        updates.active = patch.active === true;
      }

      if (Object.prototype.hasOwnProperty.call(patch, "webPublished")) {
        updates.webPublished = patch.webPublished === true;
      }

      batch.update(ref, updates);
    }

    await batch.commit();
  }

  await revalidatePublicProductPages();

  return ids;
}

export async function listProductsAdmin() {
  const snap = await getDocs(collection(db, "products"));
  return snap.docs
    .map((d) => normalizeAdminProductRecord(d.id, d.data()))
    .sort((a, b) => toStr(a.stock_code).localeCompare(toStr(b.stock_code), "tr"));
}

function getAdminStatusConstraint(statusFilter) {
  if (statusFilter === "active") return where("active", "==", true);
  if (statusFilter === "passive") return where("active", "==", false);
  if (statusFilter === "web") return where("webPublished", "==", true);
  if (statusFilter === "not_web") return where("webPublished", "==", false);
  return null;
}

function buildAdminProductsPageQuery({ statusFilter = "all", pageSize = 100, cursor = null }) {
  const constraints = [];
  const statusConstraint = getAdminStatusConstraint(statusFilter);

  if (statusConstraint) constraints.push(statusConstraint);
  constraints.push(orderBy(documentId()));
  if (cursor) constraints.push(startAfter(cursor));
  constraints.push(limit(Math.min(Math.max(Number(pageSize) || 100, 1), 250)));

  return query(collection(db, "products"), ...constraints);
}

export async function listProductsAdminPage(options = {}) {
  const snap = await getDocs(buildAdminProductsPageQuery(options));
  const products = snap.docs
    .map((document) => normalizeAdminProductRecord(document.id, document.data()))
    .sort((a, b) => toStr(a.stock_code).localeCompare(toStr(b.stock_code), "tr"));

  return {
    products,
    cursor: snap.docs.at(-1) || null,
    hasMore: snap.size >= Math.min(Math.max(Number(options.pageSize) || 100, 1), 250),
  };
}

export async function listRemainingProductsAdmin({
  statusFilter = "all",
  cursor = null,
  pageSize = 250,
} = {}) {
  const products = [];
  let nextCursor = cursor;
  let hasMore = true;

  while (hasMore) {
    const page = await listProductsAdminPage({ statusFilter, pageSize, cursor: nextCursor });
    products.push(...page.products);
    nextCursor = page.cursor;
    hasMore = page.hasMore;
  }

  return { products, cursor: nextCursor, hasMore: false };
}

export async function getProductsAdminStats() {
  const productsRef = collection(db, "products");
  const [total, active, passive, web, notWeb] = await Promise.all([
    getCountFromServer(productsRef),
    getCountFromServer(query(productsRef, where("active", "==", true))),
    getCountFromServer(query(productsRef, where("active", "==", false))),
    getCountFromServer(query(productsRef, where("webPublished", "==", true))),
    getCountFromServer(query(productsRef, where("webPublished", "==", false))),
  ]);

  return {
    total: total.data().count,
    active: active.data().count,
    passive: passive.data().count,
    web: web.data().count,
    notWeb: notWeb.data().count,
  };
}
