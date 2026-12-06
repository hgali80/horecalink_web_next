export function hasErpDocumentProduct(item) {
  return [item?.productId, item?.productSku, item?.productName]
    .some((value) => String(value ?? "").trim() !== "");
}
