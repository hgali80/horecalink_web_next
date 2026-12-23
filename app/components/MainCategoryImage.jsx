/* eslint-disable @next/next/no-img-element */
"use client";

import { useState } from "react";
import { Sparkles, ChefHat, Layers3 } from "lucide-react";
import { CATEGORY_COLORS } from "@/app/lib/categoryImages";

const groupIcons = {
  institutional: Sparkles,
  equipment: ChefHat,
  "stainless-steel": Layers3, "display-service": Layers3,
};

export default function MainCategoryImage({ src, group }) {
  const [failedSrc, setFailedSrc] = useState(null);
  const Icon = groupIcons[group] || ChefHat;

  return (
    <div className="relative grid aspect-[4/3] w-full place-items-center overflow-hidden bg-slate-100">
      {src && src !== failedSrc ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover"
          onError={() => setFailedSrc(src)}
        />
      ) : (
        <Icon aria-hidden="true" className="h-14 w-14" strokeWidth={1.25} style={{ color: CATEGORY_COLORS[group] }} />
      )}
    </div>
  );
}
