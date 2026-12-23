import {selectDisplay} from "../catalog/display.js";
import { filterEquipmentCatalogProducts } from "../catalog/equipmentCatalog.js";
import { filterInstitutionalCatalogProducts } from "../catalog/institutionalCatalog.js";
import { canonicalCatalogKey } from "../catalog/catalogKeys.js";
// app/lib/firestore/products.js
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  where,
} from "firebase/firestore";
import { db } from "../../../firebase";
import { compareProductsByCategoryOrder, getProductOrderValue } from "../catalog/productSort";
import { getCatalogProductFilters } from "../catalog/catalogProductFilters";
import { getProductFamilyKey, getProductFamilySkus, groupProductFamilies } from "../catalog/productFamilies";

function asBoolean(value, fallback = false) {
  if (typeof value === "boolean") return value;

  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "true") return true;
    if (normalized === "false") return false;
  }

  return fallback;
}

function cleanText(value) {
  if (value === null || value === undefined) return "";
  const text = String(value).trim();
  if (!text) return "";
  if (text.toLowerCase() === "null") return "";
  return text;
}

function normalizeArray(value) {
  if (Array.isArray(value)) {
    return value.map((item) => cleanText(item)).filter(Boolean);
  }

  const text = cleanText(value);
  if (!text) return [];

  return text
    .split(/[\n,;]+/)
    .map((item) => cleanText(item))
    .filter(Boolean);
}

function normalizeTimestamp(value) {
  if (!value) return null;

  if (typeof value === "string") {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? cleanText(value) : new Date(parsed).toISOString();
  }

  if (typeof value?.toDate === "function") {
    try {
      return value.toDate().toISOString();
    } catch {
      return null;
    }
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (typeof value === "object") {
    const seconds = Number(value.seconds);
    const nanoseconds = Number(value.nanoseconds || 0);

    if (Number.isFinite(seconds)) {
      return new Date(seconds * 1000 + nanoseconds / 1e6).toISOString();
    }
  }

  return cleanText(value) || null;
}

function normalizeObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  return Object.entries(value).reduce((acc, [key, item]) => {
    acc[key] = normalizeUnknown(item);
    return acc;
  }, {});
}

function normalizeUnknown(value) {
  if (Array.isArray(value)) {
    return value.map((item) => normalizeUnknown(item));
  }

  if (value && typeof value?.toDate === "function") {
    return normalizeTimestamp(value);
  }

  if (value && typeof value === "object") {
    if (
      Object.prototype.hasOwnProperty.call(value, "seconds") &&
      Object.prototype.hasOwnProperty.call(value, "nanoseconds")
    ) {
      return normalizeTimestamp(value);
    }

    return normalizeObject(value);
  }

  return value;
}

export function normalizeProduct(doc) {
  const data = doc.data();
  const imageNames = normalizeArray(data.image_names);
  const fallbackImageBase = cleanText(data.imageBase);
  const normalizedImageNames =
    imageNames.length || data.imageOrderManaged || !fallbackImageBase
      ? imageNames
      : normalizeArray(fallbackImageBase)
          .map((item) => (/\.[a-z0-9]+$/i.test(item) ? item : `${item}.jpg`));

  return {
    id: doc.id,
    ...normalizeObject(data),
    active: asBoolean(data.active, true),
    webPublished: asBoolean(data.webPublished, true),
    saleEnabled: asBoolean(data.saleEnabled, true),
    purchaseEnabled: asBoolean(data.purchaseEnabled, true),
    stockTracked: asBoolean(data.stockTracked, true),
    isNew: asBoolean(data.isNew, false),
    popular:
      typeof data.popular === "number" && Number.isFinite(data.popular)
        ? Number(data.popular)
        : asBoolean(data.popular, false),
    brand: cleanText(data.brand),
    badge: cleanText(data.badge),
    barcode: cleanText(data.barcode),
    unit: cleanText(data.unit),
    slug: cleanText(data.slug),
    name: cleanText(data.name),
    name_tr: cleanText(data.name_tr),
    manufacturerCode: cleanText(data.manufacturerCode),
    sku: cleanText(data.sku),
    stock_code: cleanText(data.stock_code || doc.id),
    group: cleanText(data.group),
    groupKey: cleanText(data.groupKey),
    category: cleanText(data.category),
    categoryKey: cleanText(data.categoryKey),
    subcategory: cleanText(data.subcategory),
    subcategoryKey: cleanText(data.subcategoryKey),
    main_category: cleanText(data.main_category),
    sub_category: cleanText(data.sub_category),
    shortDescription: cleanText(data.shortDescription),
    description: cleanText(data.description),
    specs: cleanText(data.specs),
    highlightLines: cleanText(data.highlightLines),
    seoTitle: cleanText(data.seoTitle),
    metaDescription: cleanText(data.metaDescription),
    material: cleanText(data.material),
    packQty: Number.isFinite(Number(data.packQty)) ? Number(data.packQty) : null,
    caseQty: Number.isFinite(Number(data.caseQty)) ? Number(data.caseQty) : null,
    unitType: cleanText(data.unitType),
    dimensions: cleanText(data.dimensions),
    capacity: cleanText(data.capacity),
    power: cleanText(data.power),
    voltage: cleanText(data.voltage),
    fuelType: cleanText(data.fuelType),
    weight: cleanText(data.weight),
    warranty: cleanText(data.warranty),
    technicalPdf: cleanText(data.technicalPdf),
    catalogPdf: cleanText(data.catalogPdf),
    videoUrl: cleanText(data.videoUrl),
    imageBase: cleanText(data.imageBase),
    image_names: normalizedImageNames,
    binding_codes: normalizeArray(data.binding_codes),
    tags: normalizeArray(data.tags),
    searchText: cleanText(data.searchText),
    meta: normalizeObject(data.meta),
    sortOrder: getProductOrderValue(data),
    order: getProductOrderValue(data),
    price: Number.isFinite(Number(data.price)) ? Number(data.price) : null,
    vatRate: Number.isFinite(Number(data.vatRate)) ? Number(data.vatRate) : null,
    createdAt: normalizeTimestamp(data.createdAt),
    updatedAt: normalizeTimestamp(data.updatedAt),
    importedAt: normalizeTimestamp(data.importedAt),
  };
}

function sortProducts(a, b) {
  return compareProductsByCategoryOrder(a, b);
}

export async function getCatalogProducts({
  groupKey,
  categoryKey = null,
  subcategoryKey = null,
}) {
  const equipment = canonicalCatalogKey("group", groupKey) === "equipment";
  const snapshots = await Promise.all(getCatalogProductFilters(equipment ? { groupKey } : { groupKey, categoryKey, subcategoryKey })
    .map((constraints) => getDocs(query(
      collection(db, "products"),
      where("active", "==", true),
      where("webPublished", "==", true),
      ...constraints.map((constraint) => where(...constraint))
    ))));
  const products = snapshots.flatMap((snapshot) => snapshot.docs)
    .sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0).map(normalizeProduct).sort(sortProducts);
  const group=canonicalCatalogKey('group',groupKey);
  if(group==='display-service' || group==='stainless-steel') return selectDisplay(products,group,categoryKey,subcategoryKey);
  if (equipment) return filterEquipmentCatalogProducts(selectDisplay(products,group), categoryKey);
  return canonicalCatalogKey("group", groupKey) === "institutional"
    ? filterInstitutionalCatalogProducts(products, canonicalCatalogKey("main", categoryKey))
    : products;
}

export async function getProductBySlug(slug) {
  const normalizedSlug = cleanText(slug);
  if (!normalizedSlug) return null;

  const q = query(
    collection(db, "products"),
    where("slug", "==", normalizedSlug),
    where("active", "==", true),
    where("webPublished", "==", true),
    limit(1)
  );

  const snapshot = await getDocs(q);

  if (!snapshot.empty) {
    return normalizeProduct(snapshot.docs[0]);
  }

  return getPublishedProductById(normalizedSlug);
}

async function getPublishedProductById(id) {
  let snapshot;
  try {
    snapshot = await getDoc(doc(db, "products", id));
  } catch (error) {
    // Hidden or missing records may be denied by publication rules. Keep
    // visible linked products usable; propagate network and other failures.
    if (error.code === "permission-denied") return null;
    throw error;
  }
  if (!snapshot.exists()) return null;
  const data = snapshot.data();
  if (data.active !== true || data.webPublished !== true) return null;
  return normalizeProduct(snapshot);
}

// Firestore permits at most 30 values in these disjunctive filters.
function queryValueChunks(values) {
  const unique = [...new Set(values)];
  const chunks = [];
  for (let index = 0; index < unique.length; index += 30) {
    chunks.push(unique.slice(index, index + 30));
  }
  return chunks;
}

async function getPublishedCandidates(filterGroups) {
  const snapshots = await Promise.all(filterGroups.map((filters) => getDocs(query(
    collection(db, "products"),
    where("active", "==", true),
    where("webPublished", "==", true),
    ...filters
  ))));
  const docs = new Map();
  snapshots.forEach((snapshot) => snapshot.docs.forEach((item) => docs.set(item.id, item)));
  // Preserve the old document-ID order for products with equal display order.
  return [...docs.values()]
    .sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
    .map(normalizeProduct);
}

export async function getRelatedProducts(product, maxItems = 8) {
  if (!product) return [];

  const bindingCodes = normalizeArray(product.binding_codes);
  const family = getProductFamilyKey(product);
  if (!bindingCodes.length && !family) return [];

  const filters = queryValueChunks(bindingCodes).map((codes) => [
    where("binding_codes", "array-contains-any", codes),
  ]);
  if (family && product.groupKey && product.categoryKey) {
    filters.push([
      where("groupKey", "==", product.groupKey),
      where("categoryKey", "==", product.categoryKey),
    ]);
  }
  const candidates = await getPublishedCandidates(filters);

  return groupProductFamilies(candidates
    .filter((item) => item.id !== product.id)
    .filter((item) => {
      if (family && getProductFamilyKey(item) === family) return false;
      const itemBindings = normalizeArray(item.binding_codes);
      return itemBindings.some((code) => bindingCodes.includes(code)) ||
        (family && item.groupKey === product.groupKey && item.categoryKey === product.categoryKey);
    })
    .sort(sortProducts))
    .slice(0, maxItems);
}

export async function getProductFamilyVariants(product) {
  const family = getProductFamilyKey(product);
  if (!family) return [];
  const familySkus = getProductFamilySkus(family);
  const filters = [[where("productFamilyKey", "==", family)]];
  // Public product rules allow SKU queries, but reject document-ID `in` queries.
  // Keep legacy ID-only records available through individual published reads.
  for (const skus of queryValueChunks(familySkus)) {
    filters.push([where("sku", "in", skus)]);
  }
  const candidates = await getPublishedCandidates(filters);
  const foundSkus = new Set(candidates.map((item) => item.sku).filter(Boolean));
  const legacyCandidates = (await Promise.all(
    familySkus
      .filter((sku) => !foundSkus.has(sku))
      .map(getPublishedProductById)
  )).filter(Boolean);
  return [...new Map([...candidates, ...legacyCandidates].map((item) => [item.id, item])).values()]
    .sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
    .filter((item) => getProductFamilyKey(item) === family)
    .sort((a, b) => (a.dimensions || a.manufacturerCode).localeCompare(
      b.dimensions || b.manufacturerCode, "ru", { numeric: true }));
}

export async function getProductsByIds(productIds = []) {
  const ids = Array.from(
    new Set(
      (productIds || [])
        .map((item) => cleanText(item))
        .filter(Boolean)
    )
  );

  if (!ids.length) return [];

  const productMap = new Map();

  const products = await Promise.all(ids.map(getPublishedProductById));
  products.filter(Boolean).forEach((product) => productMap.set(product.id, product));

  return ids.map((id) => productMap.get(id)).filter(Boolean).sort(sortProducts);
}
