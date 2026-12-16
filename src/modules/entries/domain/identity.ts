/**
 * 行稳定身份（INV-03）：产品内唯一标识 = productId + entryId。
 * 合并表格中不得用 entryId 单独定位。
 */
export function entryKeyOf(productId: string, entryId: string): string {
  return `${productId}::${entryId}`;
}

export function parseEntryKey(key: string): { productId: string; entryId: string } | null {
  const index = key.indexOf("::");
  if (index <= 0 || index === key.length - 2) return null;
  return { productId: key.slice(0, index), entryId: key.slice(index + 2) };
}
