import { categoryMap } from "@/app/data/categoryMap";
import { COPPER_CATEGORY, COPPER_SERVING, COPPER_TEA_BOILERS } from "@/app/data/copperCatalog";
import { getMainCategoryLabel, getSubcategoryLabel } from "@/app/lib/catalog/catalogLabels";
import { equipmentCategories, getEquipmentCategoryLabel, getEquipmentItemTypes } from "@/app/lib/catalog/equipmentCatalog";
import { compareCatalogGroups, getCatalogGroupRank } from "@/app/lib/catalog/groupOrder";

export const GROUP_OPTIONS = Array.from(
  Object.values(categoryMap).reduce((acc, item) => {
    if (!acc.has(item.groupKey)) {
      acc.set(item.groupKey, { key: item.groupKey, label: item.groupLabel });
    }
    return acc;
  }, new Map()).values()
).sort(compareCatalogGroups);

export const CATEGORY_OPTIONS = Array.from(
  Object.values(categoryMap).reduce((acc, item) => {
    const compositeKey = `${item.groupKey}__${item.categoryKey}`;
    if (!acc.has(compositeKey)) {
      acc.set(compositeKey, {
        key: item.categoryKey,
        label: item.categoryLabel,
        displayLabel: item.categoryKey === COPPER_CATEGORY
          ? getMainCategoryLabel({ lang: "tr", categoryKey: item.categoryKey })
          : item.categoryLabel,
        groupKey: item.groupKey,
      });
    }
    return acc;
  }, new Map()).values()
);

export const SUBCATEGORY_OPTIONS = Object.entries(categoryMap).map(([key, item]) => ({
  key,
  label: item.subLabel,
  displayLabel: [COPPER_SERVING, COPPER_TEA_BOILERS].includes(key)
    ? getSubcategoryLabel({ lang: "tr", subcategoryKey: key })
    : item.subLabel,
  groupKey: item.groupKey,
  categoryKey: item.categoryKey,
}));

export const NEW_CATEGORY_OPTIONS = [
  ...CATEGORY_OPTIONS.filter(item => item.groupKey !== "equipment"),
  ...Object.keys(equipmentCategories).map(key => ({
    key,
    groupKey: "equipment",
    label: getEquipmentCategoryLabel(key, "tr"),
    itemTypes: getEquipmentItemTypes(key).map(type => ({
      key: type,
      label: type === "sand-coffee-machines" ? "Kumda Kahve Makineleri" : getSubcategoryLabel({ lang: "tr", subcategoryKey: type }),
    })),
  })),
].sort((a, b) => getCatalogGroupRank(a.groupKey) - getCatalogGroupRank(b.groupKey));
export const NEW_SUBCATEGORY_OPTIONS = SUBCATEGORY_OPTIONS.filter(item => item.groupKey !== "equipment");
