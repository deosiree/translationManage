export const UTF8_BOM = new Uint8Array([0xef, 0xbb, 0xbf]);

export type Utf8BomDecodeResult = { ok: true; text: string } | { ok: false; error: string };

export type Rfc4180ParseResult = { ok: true; rows: string[][] } | { ok: false; error: string };

/** 严格校验原始字节流是否以 UTF-8 BOM (EF BB BF) 开头并通过致命模式 UTF-8 解码。 */
export function decodeUtf8BomBytes(bytes: Uint8Array): Utf8BomDecodeResult {
  if (bytes.length === 0) {
    return { ok: false, error: "文件内容为空，请上传包含数据的 UTF-8 BOM CSV 文件" };
  }
  const hasBom =
    bytes.length >= 3 &&
    bytes[0] === UTF8_BOM[0] &&
    bytes[1] === UTF8_BOM[1] &&
    bytes[2] === UTF8_BOM[2];
  if (!hasBom) {
    return {
      ok: false,
      error: "仅支持 UTF-8 BOM 编码的 CSV 文件（缺少 EF BB BF 文件头标记）",
    };
  }
  try {
    const decoder = new TextDecoder("utf-8", { fatal: true });
    const text = decoder.decode(bytes.subarray(3));
    return { ok: true, text };
  } catch {
    return {
      ok: false,
      error: "仅支持 UTF-8 BOM 编码的 CSV 文件（正文存在非法 UTF-8 字节序列）",
    };
  }
}

/** 防止 Excel 公式注入：对危险前导字符自动添加单引号中和。 */
export function neutralizeFormulaCell(value: string): string {
  if (value.length === 0) {
    return "";
  }
  if (/^[\t\r]|^ *[=+\-@]/.test(value)) {
    return `'${value}`;
  }
  return value;
}

/** 序列化单个 CSV 单元格（RFC 4180）。 */
export function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/** 将二维字符串表格编码为带 UTF-8 BOM 的 CSV 字节流（导出默认中和公式注入）。 */
export function encodeUtf8BomCsv(
  rows: readonly (readonly string[])[],
  options: { neutralizeFormulas?: boolean } = {}
): Uint8Array {
  const shouldNeutralize = options.neutralizeFormulas ?? true;
  const body = rows
    .map((row) =>
      row
        .map((cell) => escapeCsvCell(shouldNeutralize ? neutralizeFormulaCell(cell) : cell))
        .join(",")
    )
    .join("\r\n");
  const encodedBody = new TextEncoder().encode(body);
  const result = new Uint8Array(UTF8_BOM.length + encodedBody.length);
  result.set(UTF8_BOM, 0);
  result.set(encodedBody, UTF8_BOM.length);
  return result;
}

/** RFC 4180 解析器：支持引号转义、逗号、单元格内换行，并拦截未闭合引号。 */
export function parseRfc4180Csv(text: string): Rfc4180ParseResult {
  const normalized = text.startsWith("\uFEFF") ? text.slice(1) : text;
  if (normalized.length === 0) {
    return { ok: true, rows: [] };
  }

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  let cellHadQuotes = false;

  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i];
    if (inQuotes) {
      if (ch === '"') {
        if (normalized[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      if (cell.length === 0) {
        inQuotes = true;
        cellHadQuotes = true;
      } else {
        return { ok: false, error: `CSV 格式异常：第 ${rows.length + 1} 行包含非法裸引号` };
      }
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
      cellHadQuotes = false;
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && normalized[i + 1] === "\n") {
        i += 1;
      }
      row.push(cell);
      const isBlankLine = row.length === 1 && row[0]?.trim() === "" && !cellHadQuotes;
      if (!isBlankLine) {
        rows.push(row);
      }
      row = [];
      cell = "";
      cellHadQuotes = false;
    } else {
      cell += ch;
    }
  }

  if (inQuotes) {
    return { ok: false, error: "CSV 格式异常：存在未闭合的双引号，请检查文件内容" };
  }

  if (row.length > 0 || cell.length > 0 || cellHadQuotes) {
    row.push(cell);
    const isBlankLine = row.length === 1 && row[0]?.trim() === "" && !cellHadQuotes;
    if (!isBlankLine) {
      rows.push(row);
    }
  }

  return { ok: true, rows };
}
