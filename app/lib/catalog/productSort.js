import { resolveProductCategoryKeys } from "./catalogLabels";
import { getCatalogGroupRank } from "./groupOrder.js";

function toFiniteNumber(value) {
  if (value === null || value === undefined || String(value).trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function getProductOrderValue(product) {
  const sortOrder = toFiniteNumber(product?.sortOrder);
  if (sortOrder !== null) return sortOrder;

  return 999999;
}

export function compareProductsByCategoryOrder(a, b) {
  const orderDiff = getProductOrderValue(a) - getProductOrderValue(b);
  if (orderDiff !== 0) return orderDiff;

  return String(a?.name || a?.name_tr || "").localeCompare(
    String(b?.name || b?.name_tr || ""),
    "ru"
  ) || String(a?.id || a?.sku || "").localeCompare(String(b?.id || b?.sku || ""));
}

export function getProductGroupKey(product) {
  return resolveProductCategoryKeys(product).groupKey;
}

export function compareProductsByGroupOrder(a, b) {
  return getCatalogGroupRank(getProductGroupKey(a)) - getCatalogGroupRank(getProductGroupKey(b))
    || compareProductsByCategoryOrder(a, b);
}

// A move only renumbers its own group. Existing values stay intact until a move.
export function moveProductToPosition(products, productId, position) {
  const product = products.find(item => item.id === productId);
  if (!product || !Number.isInteger(position)) return products;
  const groupKey = getProductGroupKey(product);
  const group = products.filter(item => getProductGroupKey(item) === groupKey)
    .sort(compareProductsByCategoryOrder);
  const sourceIndex = group.findIndex(item => item.id === productId);
  const targetIndex = Math.min(Math.max(position - 1, 0), group.length - 1);
  if (sourceIndex === targetIndex) return products;
  group.splice(sourceIndex, 1);
  group.splice(targetIndex, 0, product);
  const positions = new Map(group.map((item, index) => [item.id, index + 1]));
  return products.map(item => positions.has(item.id)
    ? { ...item, sortOrder: positions.get(item.id) } : item).sort(compareProductsByGroupOrder);
}
