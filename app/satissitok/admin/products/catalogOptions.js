import { categoryMap } from "@/app/data/categoryMap";

export const GROUP_OPTIONS = Array.from(
  Object.values(categoryMap).reduce((acc, item) => {
    if (!acc.has(item.groupKey)) {
      acc.set(item.groupKey, { key: item.groupKey, label: item.groupLabel });
    }
    return acc;
  }, new Map()).values()
);

export const CATEGORY_OPTIONS = Array.from(
  Object.values(categoryMap).reduce((acc, item) => {
    const compositeKey = `${item.groupKey}__${item.categoryKey}`;
    if (!acc.has(compositeKey)) {
      acc.set(compositeKey, {
        key: item.categoryKey,
        label: item.categoryLabel,
        groupKey: item.groupKey,
      });
    }
    return acc;
  }, new Map()).values()
);

export const SUBCATEGORY_OPTIONS = Object.entries(categoryMap).map(([key, item]) => ({
  key,
  label: item.subLabel,
  groupKey: item.groupKey,
  categoryKey: item.categoryKey,
}));
