import type {
  EntryContentSnapshot,
  EntryLanguageCode,
  EntryRecord,
  SnapshotRebaselineResult,
} from "./types";

const LANGUAGES: readonly EntryLanguageCode[] = [
  "chinese",
  "english",
  "french",
  "russian",
  "spanish",
];

/**
 * 内容快照哈希（INV-14）：内容投影 SHA-256，与审核状态、显示顺序无关。
 * 每行键 = productId:entryId:lang:trimmedText，按字典序排序后拼接。
 */
export function computeSnapshotHash(entries: readonly EntryRecord[]): string {
  const lines: string[] = [];
  for (const entry of entries) {
    for (const lang of LANGUAGES) {
      const text = (entry.translations[lang] ?? "").trim();
      lines.push(`${entry.productId}:${entry.id}:${lang}:${text}`);
    }
  }
  lines.sort();
  return sha256Hex(lines.join("\n"));
}

// 轻量同步 SHA-256（白盒实现，避免依赖 Node crypto 在 happy-dom 的差异）。
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(x: number, n: number): number {
  return (x >>> n) | (x << (32 - n));
}

export function sha256Hex(message: string): string {
  const bytes = new TextEncoder().encode(message);
  const bitLength = bytes.length * 8;
  const paddedLength = (((bytes.length + 9 + 63) >> 6) << 6) >>> 0;
  const buffer = new Uint8Array(paddedLength);
  buffer.set(bytes);
  buffer[bytes.length] = 0x80;
  const view = new DataView(buffer.buffer);
  view.setUint32(paddedLength - 8, Math.floor(bitLength / 2 ** 32), false);
  view.setUint32(paddedLength - 4, bitLength >>> 0, false);

  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLength; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15] ?? 0, 7) ^ rotr(w[i - 15] ?? 0, 18) ^ ((w[i - 15] ?? 0) >>> 3);
      const s1 = rotr(w[i - 2] ?? 0, 17) ^ rotr(w[i - 2] ?? 0, 19) ^ ((w[i - 2] ?? 0) >>> 10);
      w[i] = ((w[i - 16] ?? 0) + s0 + (w[i - 7] ?? 0) + s1) >>> 0;
    }
    let a = h[0] ?? 0;
    let b = h[1] ?? 0;
    let c = h[2] ?? 0;
    let d = h[3] ?? 0;
    let e = h[4] ?? 0;
    let f = h[5] ?? 0;
    let g = h[6] ?? 0;
    let hh = h[7] ?? 0;
    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (hh + S1 + ch + (K[i] ?? 0) + (w[i] ?? 0)) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      hh = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    h[0] = ((h[0] ?? 0) + a) >>> 0;
    h[1] = ((h[1] ?? 0) + b) >>> 0;
    h[2] = ((h[2] ?? 0) + c) >>> 0;
    h[3] = ((h[3] ?? 0) + d) >>> 0;
    h[4] = ((h[4] ?? 0) + e) >>> 0;
    h[5] = ((h[5] ?? 0) + f) >>> 0;
    h[6] = ((h[6] ?? 0) + g) >>> 0;
    h[7] = ((h[7] ?? 0) + hh) >>> 0;
  }
  return Array.from(h)
    .map((v) => v.toString(16).padStart(8, "0"))
    .join("");
}

/** 行级内容投影：单条词条 → sha256（INV-14 规则，逐条独立）。 */
export function computeEntryHash(entry: EntryRecord): string {
  const lines: string[] = [];
  for (const lang of LANGUAGES) {
    lines.push(`${entry.productId}:${entry.id}:${lang}:${(entry.translations[lang] ?? "").trim()}`);
  }
  lines.sort();
  return sha256Hex(lines.join("\n"));
}

export function computeRowHashes(entries: readonly EntryRecord[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (const entry of entries) {
    map[entry.id] = computeEntryHash(entry);
  }
  return map;
}

export function createSnapshot(
  productId: string,
  entries: readonly EntryRecord[],
  createdAt: string
): EntryContentSnapshot {
  return {
    snapshotId: computeSnapshotHash(entries),
    productId,
    createdAt,
    entryCount: entries.length,
    rowHashes: computeRowHashes(entries),
  };
}

export function snapshotMatches(
  snapshot: EntryContentSnapshot | null,
  entries: readonly EntryRecord[]
): boolean {
  if (!snapshot) return false;
  return snapshot.snapshotId === computeSnapshotHash(entries);
}

/**
 * 重拉后的全量 hash 比对（AT-16 / M-4）：
 * 用旧快照的行级投影与当前内容逐条比较，返回内容发生变化的 entryId 集合；
 * 无旧快照行级投影时退化为 isDirty 标记。
 */
export function findDirtyAfterRebaseline(
  baseline: EntryContentSnapshot | null,
  entries: readonly EntryRecord[]
): string[] {
  if (!baseline?.rowHashes) {
    return entries.filter((entry) => entry.isDirty === true).map((entry) => entry.id);
  }
  const dirty: string[] = [];
  for (const entry of entries) {
    const prev = baseline.rowHashes[entry.id];
    if (prev === undefined) {
      if (entry.isDirty) dirty.push(entry.id);
      continue;
    }
    if (prev !== computeEntryHash(entry)) dirty.push(entry.id);
  }
  return dirty;
}

export function buildRebaselineResult(
  baseline: EntryContentSnapshot | null,
  snapshot: EntryContentSnapshot,
  entries: readonly EntryRecord[]
): SnapshotRebaselineResult {
  const dirtyEntryIds = findDirtyAfterRebaseline(baseline, entries);
  return {
    snapshot,
    dirtyEntryIds,
    dirtyCount: dirtyEntryIds.length,
  };
}
