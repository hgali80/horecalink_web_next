import { MAX_PRODUCT_PHOTO_BYTES, MAX_PRODUCT_PHOTOS, PRODUCT_PHOTO_EXTENSIONS } from "./newProduct.mjs";

const MAX_INPUT_BYTES = 20 * 1024 * 1024;

async function shrinkPhoto(file, budget) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Fotoğraf düzenleyici açılamadı.");
    for (const [dimension, quality] of [[1600, 0.86], [1280, 0.8], [960, 0.74], [640, 0.66], [480, 0.58]]) {
      const scale = Math.min(1, dimension / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      let blob = await new Promise(resolve => canvas.toBlob(resolve, "image/webp", quality));
      if (blob?.type !== "image/webp") {
        blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", quality));
      }
      if (blob?.size && blob.size <= budget) {
        return new File([blob], file.name.replace(/\.[^.]+$/, "") + "." + PRODUCT_PHOTO_EXTENSIONS[blob.type], { type: blob.type });
      }
    }
    throw new Error("Fotoğraf yükleme boyutuna küçültülemedi.");
  } catch (error) {
    throw new Error(`${file.name}: ${error.message || "Fotoğraf hazırlanamadı."}`);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function prepareProductPhotos(files) {
  if (files.length > MAX_PRODUCT_PHOTOS) throw new Error(`En fazla ${MAX_PRODUCT_PHOTOS} fotoğraf ekleyebilirsiniz.`);
  for (const file of files) {
    if (!file.size || !Object.hasOwn(PRODUCT_PHOTO_EXTENSIONS, file.type)) {
      throw new Error(`${file.name}: JPEG, PNG, WebP veya AVIF seçin.`);
    }
    if (file.size > MAX_INPUT_BYTES) throw new Error(`${file.name}: Tek fotoğraf en fazla 20 MB olabilir.`);
  }
  if (files.reduce((total, file) => total + file.size, 0) <= MAX_PRODUCT_PHOTO_BYTES) return files;

  const budget = Math.floor(MAX_PRODUCT_PHOTO_BYTES / files.length);
  const prepared = [];
  for (const file of files) {
    prepared.push(file.size <= budget ? file : await shrinkPhoto(file, budget));
  }
  return prepared;
}
