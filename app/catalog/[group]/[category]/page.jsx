//app/catalog/[group]/[category]/page.jsx
import { equipmentRedirectHref, getEquipmentCategory } from "../../../lib/catalog/equipmentCatalog.js";
import { permanentRedirect } from "next/navigation";
import { canonicalCatalogKey } from "../../../lib/catalog/catalogKeys";
import { getInstitutionalCategory, plasticPackagingCategory, plasticPackagingHref } from "../../../lib/catalog/institutionalCatalog";
import CatalogListingClient from "../../../components/CatalogListingClient";
import { getCatalogCategoryStaticParams } from "../../../lib/catalog/catalogStaticParams";
import { getServerCatalogProducts } from "../../../lib/server/catalogProducts";
import { buildCatalogMetadata } from "../../../lib/server/catalogSeo";

export const dynamic = "force-dynamic";

export function generateStaticParams() {
  return getCatalogCategoryStaticParams();
}

export async function generateMetadata({ params }) {
  const { group, category } = await params;

  return buildCatalogMetadata({ group, category });
}

export default async function CatalogCategoryPage({ params, searchParams }) {
  const [{ group, category }, initialSearchParams] = await Promise.all([params, searchParams]);

  if (canonicalCatalogKey("group", group) === "equipment" &&
      (group !== "equipment" || category !== getEquipmentCategory(category))) {
    permanentRedirect(equipmentRedirectHref(category, "", initialSearchParams));
  }

  if (canonicalCatalogKey("group", group) === "institutional") {
    const target = getInstitutionalCategory(category);
    if (group !== "institutional" || category !== target) {
      const query = new URLSearchParams();
      for (const [key, value] of Object.entries(initialSearchParams || {})) {
        for (const entry of [value].flat()) if (entry != null) query.append(key, entry);
      }
      if (target === plasticPackagingCategory) permanentRedirect(plasticPackagingHref(category === "garbage-bags" ? "garbage-bags" : "", query));
      const href = target ? `/catalog/institutional/${target}` : "/catalog/institutional";
      permanentRedirect(query.size ? `${href}?${query}` : href);
    }
  }
  const initialProducts = await getServerCatalogProducts({
    groupKey: group,
    categoryKey: category,
  });

  return <CatalogListingClient group={group} category={category} initialProducts={initialProducts} initialSearchParams={initialSearchParams} />;
}
