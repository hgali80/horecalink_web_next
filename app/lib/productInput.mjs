export function toStr(x) {
  return (x ?? "").toString().trim();
}

export function num(x, fallback = 0) {
  const n = Number(x);
  return Number.isFinite(n) ? n : fallback;
}

export function bool(x, fallback = false) {
  if (typeof x === "boolean") return x;
  const s = toStr(x).toLowerCase();
  if (["true", "1", "yes", "evet"].includes(s)) return true;
  if (["false", "0", "no", "hayir", "hayır"].includes(s)) return false;
  return fallback;
}

export function csvToArr(x, { suffix = "" } = {}) {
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

export function parseTags(value) {
  if (Array.isArray(value)) return value.map(toStr).filter(Boolean);
  return csvToArr(value);
}

export function parseMeta(value) {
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
    seoTitle: toStr(raw.seoTitle),
    metaDescription: toStr(raw.metaDescription),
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
    ...Object.fromEntries(["itemTypeKey", "productFamilyKey", "productFamilyTitle"]
      .filter(key => Object.hasOwn(raw, key)).map(key => [key, toStr(raw[key])])),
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

export function validateChanges(form, changedFields) {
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
