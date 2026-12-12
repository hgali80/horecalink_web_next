import { categoryData } from "../../data/categoryData.js";

import { equipmentCategories } from "./equipmentCatalog.js";
import { institutionalCategories } from "./institutionalCatalog.js";

export function getCatalogGroupStaticParams() {
  return Object.keys(categoryData).map((group) => ({ group }));
}

function getCategories(group, groupData) {
  if (group === "equipment") return equipmentCategories;
  if (group === "institutional") return institutionalCategories;
  return groupData.mainCategories;
}

export function getCatalogCategoryStaticParams() {
  return Object.entries(categoryData).flatMap(([group, groupData]) =>
    Object.keys(getCategories(group, groupData)).map((category) => ({
      group,
      category,
    }))
  );
}

export function getCatalogSubcategoryStaticParams() {
  return Object.entries(categoryData).flatMap(([group, groupData]) =>
    Object.entries(getCategories(group, groupData)).flatMap(
      ([category, subcategories]) =>
        subcategories.map((subcategory) => ({
          group,
          category,
          subcategory,
        }))
    )
  );
}
