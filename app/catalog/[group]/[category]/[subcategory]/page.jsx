//app/catalog/[group]/[category]/[subcategory]/page.jsx
import { equipmentRedirectHref } from "../../../../lib/catalog/equipmentCatalog.js";
import { permanentRedirect } from "next/navigation";
import { canonicalCatalogKey } from "../../../../lib/catalog/catalogKeys";
import { getInstitutionalCategory, plasticPackagingCategory, plasticPackagingHref } from "../../../../lib/catalog/institutionalCatalog";
import CatalogListingClient from "../../../../components/CatalogListingClient";
import { getCatalogSubcategoryStaticParams } from "../../../../lib/catalog/catalogStaticParams";
import { getServerCatalogProducts } from "../../../../lib/server/catalogProducts";
import { buildCatalogMetadata } from "../../../../lib/server/catalogSeo";

export const dynamic = "force-dynamic";

export function generateStaticParams() {
  return getCatalogSubcategoryStaticParams();
}

export async function generateMetadata({ params }) {
  const { group, category, subcategory } = await params;

  return buildCatalogMetadata({ group, category, subcategory });
}

export default async function CatalogSubcategoryPage({ params, searchParams }) {
  const [{ group, category, subcategory }, initialSearchParams] = await Promise.all([params, searchParams]);

  if (canonicalCatalogKey("group", group) === "equipment") {
    permanentRedirect(equipmentRedirectHref(category, subcategory, initialSearchParams));
  }

  if (canonicalCatalogKey("group", group) === "institutional") {
    const target = getInstitutionalCategory(category, subcategory);
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(initialSearchParams || {})) {
      for (const entry of [value].flat()) if (entry != null) query.append(key, entry);
    }
    if (target === plasticPackagingCategory) {
      const family = category === "garbage-bags" || canonicalCatalogKey("sub", subcategory) === "garbage-bags-and-liners"
        ? "garbage-bags" : subcategory;
      permanentRedirect(plasticPackagingHref(family, query));
    }
    const href = target ? `/catalog/institutional/${target}` : "/catalog/institutional";
    permanentRedirect(query.size ? `${href}?${query}` : href);
  }
  const initialProducts = await getServerCatalogProducts({
    groupKey: group,
    categoryKey: category,
    subcategoryKey: subcategory,
  });

  return <CatalogListingClient
    group={group}
    category={category}
    subcategory={subcategory}
    initialProducts={initialProducts}
    initialSearchParams={initialSearchParams}
  />;
}
