import { NextResponse } from "next/server";
import {
  buildProductImageIndex,
  getProductImageStems,
  getStoredProductImageNames,
  mergeDiscoveredProductImageNames,
} from "@/app/lib/productImageNames.mjs";
import { authorizeAdminRequest, getAdminServices } from "@/app/lib/server/firebaseAdmin";
import { revalidatePublicProductPages } from "@/app/lib/server/productPageCache";

export const runtime = "nodejs";

const PRODUCT_EDITOR_ROLES = new Set(["admin", "super_admin"]);
const IMAGE_FOLDER = "product_images/";

function isFileName(name) {
  return name && !name.includes("/") && !name.includes("\\");
}

async function findProductImages(bucket, product) {
  const stems = getProductImageStems(product).filter(isFileName);
  const listings = await Promise.all(stems.flatMap((stem) => [
    bucket.getFiles({ prefix: IMAGE_FOLDER + stem + "." }),
    bucket.getFiles({ prefix: IMAGE_FOLDER + stem + "-" }),
  ]));
  const names = listings.flatMap(([files]) =>
    files.map((file) => file.name.slice(IMAGE_FOLDER.length))
  );
  return mergeDiscoveredProductImageNames(product, buildProductImageIndex(names)).filter(isFileName);
}

function findSharedImages(names, otherProducts, id) {
  const candidates = new Set(names);
  const index = buildProductImageIndex(names);
  const shared = new Set();
  for (const snapshot of otherProducts) {
    if (snapshot.id === id) continue;
    const product = { ...snapshot.data(), id: snapshot.id };
    const used = product.imageOrderManaged
      ? getStoredProductImageNames(product)
      : mergeDiscoveredProductImageNames(product, index);
    for (const name of used) {
      if (candidates.has(name)) shared.add(name);
    }
  }
  return shared;
}

export async function DELETE(request, context) {
  try {
    const authorization = await authorizeAdminRequest(request, PRODUCT_EDITOR_ROLES);
    if (!authorization.ok) return authorization.response;

    const { productId } = await context.params;
    const body = await request.json().catch(() => null);
    if (!isFileName(productId) || body?.confirmProductId !== productId) {
      return NextResponse.json({ error: "Silmek için ürün kodunu doğrulayın." }, { status: 400 });
    }

    const products = authorization.adminDb.collection("products");
    const ref = products.doc(productId);
    const snapshot = await ref.get();
    if (!snapshot.exists) {
      return NextResponse.json({ error: "Ürün bulunamadı." }, { status: 404 });
    }

    const product = { ...snapshot.data(), id: productId };
    if (product.whatsappPublished === true) {
      return NextResponse.json(
        { error: "Ürün WhatsApp kataloğunda yayında. Ürün listesinden WhatsApp yayınını kapatıp tekrar deneyin." },
        { status: 409 }
      );
    }

    const bucket = getAdminServices().adminStorage.bucket();
    const names = await findProductImages(bucket, product);
    const shared = names.length
      ? findSharedImages(names, (await products.select(
        "image_names", "imageOrderManaged", "imageBase", "sku", "stock_code", "manufacturerCode"
      ).get()).docs, productId)
      : new Set();

    const latest = await ref.get();
    if (!latest.updateTime?.isEqual(snapshot.updateTime)) {
      return NextResponse.json(
        { error: "Ürün bu sırada değişti. Sayfayı yenileyip tekrar deneyin." },
        { status: 409 }
      );
    }

    for (const name of names) {
      if (!shared.has(name)) await bucket.file(IMAGE_FOLDER + name).delete({ ignoreNotFound: true });
    }

    await ref.delete({ lastUpdateTime: snapshot.updateTime });
    const cacheRevalidated = revalidatePublicProductPages();
    return NextResponse.json({ ok: true, retainedImages: shared.size, cacheRevalidated });
  } catch (error) {
    console.error("Permanent product deletion failed:", error);
    return NextResponse.json(
      { error: "Silme tamamlanamadı. Bazı fotoğraflar kaldırılmış olabilir. İşlemi yeniden deneyin." },
      { status: 500 }
    );
  }
}
