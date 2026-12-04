import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import {
  buildProductImageIndex,
  getStoredProductImageNames,
  mergeDiscoveredProductImageNames,
} from "@/app/lib/productImageNames.mjs";
import { revalidatePublicProductPages } from "@/app/lib/server/productPageCache";

import {
  authorizeAdminRequest,
  getAdminServices,
} from "@/app/lib/server/firebaseAdmin";

export const runtime = "nodejs";

const PRODUCT_EDITOR_ROLES = new Set(["admin", "super_admin"]);
const IMAGE_FOLDER = "product_images/";

function cleanText(value) {
  return (value ?? "").toString().trim();
}

function toStem(value) {
  return cleanText(value).replace(/\.[a-z0-9]+$/i, "");
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function belongsToProduct(filename, stems) {
  if (!filename || filename.includes("/") || filename.includes("\\")) return false;

  return stems.some((stem) => {
    const pattern = new RegExp(
      `^${escapeRegex(stem)}(?:-(\\d+))?\\.[a-z0-9]+$`,
      "i"
    );
    return pattern.test(filename);
  });
}

export async function DELETE(request, context) {
  try {
    const authorization = await authorizeAdminRequest(
      request,
      PRODUCT_EDITOR_ROLES
    );
    if (!authorization.ok) return authorization.response;

    const { productId } = await context.params;
    const id = cleanText(productId);
    const body = await request.json();
    const imageNames = Array.from(
      new Set(
        (Array.isArray(body?.imageNames) ? body.imageNames : [])
          .map(cleanText)
          .filter(Boolean)
      )
    );

    if (!id || imageNames.length === 0) {
      return NextResponse.json(
        { error: "Silinecek ürün fotoğrafı belirtilmedi." },
        { status: 400 }
      );
    }

    const productRef = authorization.adminDb.collection("products").doc(id);
    const productSnap = await productRef.get();
    if (!productSnap.exists) {
      return NextResponse.json({ error: "Ürün bulunamadı." }, { status: 404 });
    }

    const product = productSnap.data() || {};
    const stems = Array.from(
      new Set(
        [
          id,
          product.stock_code,
          product.sku,
          product.manufacturerCode,
          product.imageBase,
        ]
          .map(toStem)
          .filter(Boolean)
      )
    );
    const { adminStorage } = getAdminServices();
    const bucket = adminStorage.bucket();
    const listOptions = { includeFallback: false };
    const storedNames = getStoredProductImageNames(product, listOptions);
    let legacyNames = [];
    if (!product.imageOrderManaged) {
      const groups = await Promise.all(stems.map(async (stem) => {
        const [[primary], [numbered]] = await Promise.all([
          bucket.getFiles({ prefix: `${IMAGE_FOLDER}${stem}.` }),
          bucket.getFiles({ prefix: `${IMAGE_FOLDER}${stem}-` }),
        ]);
        return [...primary, ...numbered].map((file) => file.name.slice(IMAGE_FOLDER.length));
      }));
      legacyNames = mergeDiscoveredProductImageNames(
        { ...product, id },
        buildProductImageIndex(groups.flat()),
        listOptions
      ).filter((name) => !storedNames.includes(name));
    }

    const invalidName = imageNames.find((name) =>
      name.includes("/") || name.includes("\\") ||
      (!storedNames.includes(name) && !legacyNames.includes(name) && !belongsToProduct(name, stems))
    );
    if (invalidName) {
      return NextResponse.json({ error: "Fotoğraf bu ürüne ait değil." }, { status: 400 });
    }

    const retained = [];
    for (const imageName of imageNames) {
      const references = await authorization.adminDb.collection("products")
        .where("image_names", "array-contains", imageName)
        .limit(2)
        .get();
      if (references.docs.some((snap) => snap.id !== id)) {
        retained.push(imageName);
        continue;
      }

      // A repeat request can finish the Firestore update if the file is already gone.
      await bucket.file(`${IMAGE_FOLDER}${imageName}`).delete({ ignoreNotFound: true });
    }

    const updated = await authorization.adminDb.runTransaction(async (transaction) => {
      const latest = await transaction.get(productRef);
      if (!latest.exists) throw new Error("Ürün silme işlemi sırasında kaldırıldı.");
      const data = latest.data();
      const names = getStoredProductImageNames(data, listOptions);
      const currentNames = data.imageOrderManaged ? names : [...new Set([...names, ...legacyNames])];
      const remaining = currentNames.filter((name) => !imageNames.includes(name));
      transaction.update(productRef, {
        image_names: remaining,
        imageOrderManaged: true,
        updatedAt: FieldValue.serverTimestamp(),
      });
      return { previousImageNames: names, imageNames: remaining };
    });

    revalidatePublicProductPages();
    return NextResponse.json({ ok: true, retained, ...updated });
  } catch (error) {
    console.error("Product image delete error:", error);
    return NextResponse.json(
      { error: "Ürün fotoğrafı Storage alanından silinemedi." },
      { status: 500 }
    );
  }
}
