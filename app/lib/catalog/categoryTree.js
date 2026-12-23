// app/lib/catalog/categoryTree.js

import { institutionalCategories, plasticPackagingCategory } from "./institutionalCatalog.js";
import { equipmentCategories } from "./equipmentCatalog.js";
import { compareCatalogGroups } from "./groupOrder.js";
import { categoryMap } from "../../data/categoryMap";
import {
  getGroupLabel,
  getMainCategoryLabel,
  getSubcategoryLabel,
} from "./catalogLabels";

const institutionalCategoryOrder = [
  "paper-products",
  "personal-care-hygiene",
  "personal-protective-equipment",
  "cleaning-chemicals",
  "cleaning-equipment",
  "disposable-products",
  "dispensers",
  plasticPackagingCategory,
  "packaging-products",
];

function sortByLabel(a, b) {
  return String(a.label || "").localeCompare(String(b.label || ""), "tr");
}

export function buildCatalogTree({ t, lang }) {
  const groups = {};

  Object.entries(categoryMap).forEach(([subcategoryKey, item]) => {
    const groupKey = item.groupKey;
    const categoryKey = item.categoryKey;

    if (!groups[groupKey]) {
      groups[groupKey] = {
        key: groupKey,
        label: getGroupLabel({ t, lang, groupKey, fallback: item.groupLabel }),
        categories: {},
      };
    }

    if (!groups[groupKey].categories[categoryKey]) {
      groups[groupKey].categories[categoryKey] = {
        key: categoryKey,
        label: getMainCategoryLabel({ t, lang, categoryKey, fallback: item.categoryLabel }),
        subcategories: [],
      };
    }

    groups[groupKey].categories[categoryKey].subcategories.push({
      key: subcategoryKey,
      label: getSubcategoryLabel({ t, lang, subcategoryKey, fallback: item.subLabel }),
    });
  });

  const institutional = groups.institutional;
  const institutionalKeys = new Set([...institutionalCategoryOrder, ...Object.keys(institutionalCategories)]);
  institutional.categories = Object.fromEntries(
    Array.from(institutionalKeys, (key) => [
      key,
      {
        key,
        label: getMainCategoryLabel({ t, lang, categoryKey: key }),
        subcategories: [],
      },
    ])
  );

  groups.equipment.categories = Object.fromEntries(Object.keys(equipmentCategories).map(key => [key, {
    key,
    label: getMainCategoryLabel({ t, lang, categoryKey: key }),
    subcategories: [],
  }]));

  return Object.values(groups)
    .map((group) => ({
      ...group,
      categories: ["institutional", "equipment", "display-service"].includes(group.key)
        ? Object.values(group.categories)
        : Object.values(group.categories)
            .map((category) => ({
              ...category,
              subcategories: [...category.subcategories].sort(sortByLabel),
            }))
            .sort(sortByLabel),
    }))
    .sort(compareCatalogGroups);
}
