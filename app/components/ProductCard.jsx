//app/components/ProductCard.jsx
"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useLang } from "../context/LanguageContext";
import ProductQuoteActions from "./ProductQuoteActions";
import ProductionBadge from "./production/ProductionBadge";
import { familyLabels } from "../lib/catalog/familyLabels";

const STORAGE_BUCKET = "horecakatalog-e2d10.firebasestorage.app";
const PLACEHOLDER_IMAGE = "/Placeholder.png";
const TENGE_SYMBOL = "\u20B8";

function cleanText(value) {
  if (value === null || value === undefined) return "";
  const text = String(value).trim();
  if (!text || text.toLowerCase() === "null") return "";
  return text;
}

function formatPrice(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric <= 0) return null;

  return new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(numeric);
}

function getProductHref(product) {
  const slug = cleanText(product?.slug);
  const id = cleanText(product?.id);
  return `/products/${slug || id}`;
}

function getProductName(product) {
  return (
    cleanText(product?.name) ||
    cleanText(product?.name_tr) ||
    cleanText(product?.name_ru) ||
    "Product"
  );
}

function getProductDescription(product) {
  return (
    cleanText(product?.shortDescription) ||
    cleanText(product?.shortDescription_ru) ||
    cleanText(product?.description) ||
    ""
  );
}

function getProductCode(product) {
  return (
    cleanText(product?.stock_code) ||
    cleanText(product?.sku) ||
    cleanText(product?.manufacturerCode) ||
    cleanText(product?.id)
  );
}

function isStainlessProduct(product) {
  const groupKey = cleanText(product?.groupKey).toLowerCase();
  return ["paslanmaz", "stainless", "stainless-steel", "stainless_steel"].includes(
    groupKey
  );
}

function ensureImageExtension(value) {
  const text = cleanText(value);
  if (!text) return "";
  return /\.[a-z0-9]+$/i.test(text) ? text : `${text}.jpg`;
}

function getImageUrl(product) {
  const imageNames = Array.isArray(product?.image_names)
    ? product.image_names.map((item) => ensureImageExtension(item)).filter(Boolean)
    : [];
  const fallbackImageName =
    ensureImageExtension(product?.imageBase) ||
    ensureImageExtension(product?.stock_code) ||
    ensureImageExtension(product?.sku) ||
    ensureImageExtension(product?.manufacturerCode) ||
    ensureImageExtension(product?.id);
  const imageName = imageNames[0] || (!product?.imageOrderManaged && fallbackImageName);
  if (!imageName) return null;

  return `https://firebasestorage.googleapis.com/v0/b/${STORAGE_BUCKET}/o/product_images%2F${encodeURIComponent(
    imageName
  )}?alt=media`;
}

export default function ProductCard({ product, variant = "default" }) {
  const { t, lang } = useLang();
  const labels = familyLabels[lang] || familyLabels.ru;
  const isFamily = product.familyCard === true;
  const [imageError, setImageError] = useState(false);

  const href = getProductHref(product);
  const title = isFamily ? product.familyTitle : getProductName(product);
  const description = isFamily ? `${labels.variants}: ${product.familyVariantCount}` : getProductDescription(product);
  const code = cleanText(product?.sku) || getProductCode(product);
  const dimensions = !isFamily && isStainlessProduct(product)
    ? cleanText(product?.dimensions)
    : "";
  const imageUrl = getImageUrl(product);
  const displayImageUrl = !imageError && imageUrl ? imageUrl : PLACEHOLDER_IMAGE;
  const formattedPrice = isFamily ? null : formatPrice(product?.price);
  const unit = cleanText(product?.unit) || t("productDetail.unit");

  if (variant === "featured") {
    return (
      <Link
        href={href}
        aria-label={title}
        title={title}
        className="group flex h-full min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-colors duration-200 hover:border-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#003366] focus-visible:ring-offset-4"
      >
        <div className="relative aspect-square w-full">
          <Image
            src={displayImageUrl}
            alt={title}
            fill
            unoptimized
            onError={() => setImageError(true)}
            sizes="(max-width: 1023px) 50vw, 25vw"
            className="object-contain p-4 sm:p-6"
          />
        </div>
        <div className="px-3 pb-4 pt-2 sm:px-4 sm:pb-5">
          <ProductionBadge product={product} />
          <p className="truncate text-[11px] leading-4 text-slate-500">
            SKU: {code || "-"}
          </p>
          <h3 className="mt-1.5 line-clamp-2 min-h-10 text-[13px] font-medium leading-5 text-[#12263a] sm:text-sm">
            {title}
          </h3>
        </div>
      </Link>
    );
  }

  return (
    <article className="group relative isolate flex h-full min-w-0 flex-col overflow-hidden rounded-[22px] bg-white shadow-[0_16px_34px_rgba(29,50,70,0.06)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_22px_46px_rgba(29,50,70,0.1)] sm:rounded-[28px]">
      <Link
        href={href}
        aria-label={title}
        className="absolute inset-0 z-10 rounded-[inherit] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-[#003366]"
      />
      <div className="relative block bg-[#f5f7f9]">
        <div className={`relative w-full overflow-hidden ${isFamily ? "aspect-[4/3]" : "aspect-[4/3.45]"}`}>
          <Image
            src={displayImageUrl}
            alt={title}
            fill
            unoptimized
            onError={() => setImageError(true)}
            className="object-contain p-3 transition-transform duration-500 group-hover:scale-105 sm:p-5"
          />
        </div>
      </div>

      <div className={`flex flex-1 flex-col p-3 ${isFamily ? "sm:p-4" : "sm:px-6 sm:pb-6 sm:pt-5"}`}>
        <div className="mb-2"><ProductionBadge product={product} /></div>
        <div className="mb-2 truncate text-[11px] font-semibold text-slate-600 sm:text-xs">
          SKU: {code || "-"}
        </div>

        <h3 className={`line-clamp-2 text-[14px] font-semibold tracking-[-0.03em] text-[#12263a] ${isFamily ? "min-h-10 leading-5 sm:text-base" : "min-h-[44px] leading-[1.15] sm:min-h-[64px] sm:text-[18px] sm:tracking-[-0.04em]"}`}>
          {title}
        </h3>

        {dimensions ? (
          <p className="mt-1 truncate text-[10px] leading-4 text-slate-400 sm:text-[12px] sm:leading-5">
            {dimensions}
          </p>
        ) : null}

        {description ? (
          <p className={isFamily ? "mt-1 text-xs leading-5 text-slate-500 sm:text-sm" : "mt-2 line-clamp-2 min-h-[36px] text-[12px] leading-5 text-slate-500 sm:mt-3 sm:min-h-[48px] sm:text-[14px] sm:leading-6"}>
            {description}
          </p>
        ) : (
          <div className="mt-2 min-h-[36px] sm:mt-3 sm:min-h-[48px]" />
        )}

        {!isFamily && <div className="mt-4 sm:mt-7">
          {formattedPrice ? (
            <div className="flex flex-wrap items-end gap-x-1 gap-y-0.5 text-[#12263a]">
              <span className="text-[17px] font-extrabold tracking-[-0.03em] sm:text-[22px] sm:tracking-[-0.04em]">
                {formattedPrice}
              </span>
              <span className="pb-[2px] text-[12px] font-bold sm:pb-[3px] sm:text-[14px]">
                {TENGE_SYMBOL}
              </span>
              <span className="pb-[2px] text-[11px] text-slate-500 sm:pb-[3px] sm:text-[13px]">
                / {unit}
              </span>
            </div>
          ) : (
            <div className="text-[12px] font-semibold text-slate-500 sm:text-[14px]">
              {isFamily ? labels.choose : t("productcard.noPrice")}
            </div>
          )}
        </div>}

        <div className={`flex items-center justify-end border-t border-slate-100 ${isFamily ? "mt-3 pt-3" : "mt-4 pt-3 sm:mt-6 sm:pt-5"}`}>
          <div className="relative z-20">
            {isFamily ? <Link href={`${href}#series-variants`} className="inline-block rounded-xl bg-[#1d3246] px-4 py-2 text-sm font-semibold text-white">{labels.choose}</Link> : <ProductQuoteActions product={product} variant="compact" />}
          </div>
        </div>
      </div>
    </article>
  );
}
