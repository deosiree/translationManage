import {
  DEFAULT_WEB_AI_GLOSSARY,
  extractPlaceholders,
  hasChineseChars,
  type WebAiBatchSlice,
  type WebAiDedupTask,
} from "./webAiBatch";

export type WebAiDemoPresetId = "doubao_clean" | "yuanbao_double_escape" | "broken_truncated";

/** 真实豆包网页版（免登录）B1 首批 30 条三语实测输出样本。 */
export const REAL_DOUBAO_B1_SAMPLE_LINES: readonly [number, string, string, string][] = [
  [1, "Alarm Item: %1", "Элемент тревоги: %1", "Elemento de alarma: %1"],
  [2, "entity type id", "идентификатор типа сущности", "id de tipo de entidad"],
  [3, "Point-to-Point", "точка-точка", "punto a punto"],
  [
    4,
    "Other table (%1.%2) and this table have bidirectional association or many-to-many association, cannot be changed to Circular Table!",
    "Другая таблица (%1.%2) и данная таблица имеют двустороннюю связь или связь «многие ко многим», преобразование в Циклическую таблицу невозможно!",
    "La otra tabla (%1.%2) y esta tabla tienen una asociación bidireccional o una asociación de muchos a muchos, ¡no se puede cambiar a Tabla circular!",
  ],
  [
    5,
    "Missing keys in project description: %1.",
    "Отсутствуют ключи в описании проекта: %1.",
    "Faltan claves en la descripción del proyecto: %1.",
  ],
  [
    6,
    "Please contact R&D personnel to analyze the cause of process crash based on the fault report and handle it",
    "Обратитесь к сотрудникам отдела разработки для анализа причины аварийного завершения процесса по отчету об ошибке и устранения проблемы",
    "Póngase en contacto con el personal de I+D para analizar la causa del fallo del proceso según el informe de avería y solucionarlo",
  ],
  [
    7,
    "Incorrect cross-database relationship input, please check and confirm again!",
    "Неверный ввод межбазовой связи, проверьте и подтвердите повторно!",
    "Entrada de relación entre bases de datos incorrecta, ¡compruebe y confirme de nuevo!",
  ],
  [
    8,
    "Type mismatch, drag-and-drop is not allowed!",
    "Несоответствие типов, перетаскивание запрещено!",
    "Tipo no coincidente, ¡no se permite arrastrar y soltar!",
  ],
  [
    9,
    "Add to Upgrade Package",
    "Добавить в Пакет обновления",
    "Añadir al Paquete de actualización",
  ],
  [10, "Locate Directory", "Перейти к каталогу", "Localizar directorio"],
  [
    11,
    "Successfully cleaned runtime data of maintenance package!",
    "Данные выполнения пакета обслуживания успешно очищены!",
    "¡Se han limpiado correctamente los datos de ejecución del paquete de mantenimiento!",
  ],
  [
    12,
    "Enter keyword to filter path...",
    "Введите ключевое слово для фильтрации пути...",
    "Introduzca la palabra clave para filtrar la ruta...",
  ],
  [
    13,
    "Duplicate class name/alias or circular inheritance occurs!",
    "Дублирование имени класса/псевдонима или циклическое наследование!",
    "¡Nombre de clase/alias duplicado o herencia circular!",
  ],
  [14, "Spanish", "Испанский язык", "Español"],
  [
    15,
    "Node [%1]: Time zone [%2], UTC offset [%3 seconds]",
    "Узел [%1]: Часовой пояс [%2], смещение UTC [%3 секунд]",
    "Nodo [%1]: Zona horaria [%2], desfase UTC [%3 segundos]",
  ],
  [16, "Delay (milliseconds)", "Задержка (миллисекунды)", "Retardo (milisegundos)"],
  [
    17,
    "Kingbase license check failed",
    "Проверка лицензии Kingbase не пройдена",
    "Error en la comprobación de la licencia Kingbase",
  ],
  [18, "Value Identifier", "Идентификатор значения", "Identificador de valor"],
  [19, "Print Curve", "Печать кривой", "Imprimir curva"],
  [
    20,
    "Graphic template only supports select all or deselect all for known categories: %1",
    "Графический шаблон поддерживает только выбор всех или отмену выбора всех известных категорий: %1",
    "La plantilla gráfica solo permite seleccionar todas o deseleccionar todas las categorías conocidas: %1",
  ],
  [
    21,
    "Failed to compress %1 to %2!",
    "Сжатие %1 в %2 не удалось!",
    "¡Error al comprimir %1 en %2!",
  ],
  [
    22,
    "New password cannot be empty",
    "Новый пароль не может быть пустым",
    "La nueva contraseña no puede estar vacía",
  ],
  [23, "Hour", "Час", "Hora"],
  [
    24,
    "Display Order\nin Runtime Database",
    "Порядок отображения\nв базе данных выполнения",
    "Orden de visualización\nen la base de datos en ejecución",
  ],
  [
    25,
    "%1\nOID=%2\nLevel=%3, Direct Child Nodes=%4, Target Level Node=%5\n%6\nFields such as name that are not requested will not be additionally read from the database for completion.",
    "%1\nOID=%2\nУровень=%3, Прямые дочерние узлы=%4, Узел целевого уровня=%5\n%6\nНезапрошенные поля, такие как name, не будут дополнительно считываться из базы данных для заполнения.",
    "%1\nOID=%2\nNivel=%3, Nodos secundarios directos=%4, Nodo de nivel de destino=%5\n%6\nLos campos no solicitados, como name, no se leerán adicionalmente de la base de datos para completarse.",
  ],
  [
    26,
    "Failed to start graphic editing tool: %1\nProgram path: %2",
    "Не удалось запустить инструмент графического редактирования: %1\nПуть к программе: %2",
    "Error al iniciar la herramienta de edición gráfica: %1\nRuta del programa: %2",
  ],
  [
    27,
    "%1 in %2 at offset %3.\n",
    "%1 в %2 по смещению %3.\n",
    "%1 en %2 en el desplazamiento %3.\n",
  ],
  [
    28,
    "unexpected closing <%1> tag\n",
    "неожиданный закрывающий тег <%1>\n",
    "etiqueta de cierre inesperada <%1>\n",
  ],
  [
    29,
    "This bit string is referenced by\n%1\nDeletion is prohibited!",
    "Данная битовая строка используется\n%1\nУдаление запрещено!",
    "Esta cadena de bits está referenciada por\n%1\n¡El borrado está prohibido!",
  ],
  [
    30,
    "\nChecked to hide data: only count the structure, no visible table/tree display will be created.",
    "\nОтмечено сокрытие данных: подсчитывается только структура, видимые таблицы/дерево не создаются.",
    "\nMarcado para no mostrar datos: solo se contará la estructura, no se creará ninguna tabla/árbol visible.",
  ],
];

/** B1 真实 30 条样本对应的原始词条文本，用于命中时直接返回真实豆包输出。 */
const REAL_DOUBAO_SOURCE_ENTRIES: readonly string[] = [
  "告警项：%1",
  "entity type id",
  "点对点",
  "其他表(%1.%2)和本表有双向关联或多对多的关联关系，不能改成循环表！",
  "Missing keys in project description: %1.",
  "请联系研发人员根据故障报告分析进程崩溃原因并处理",
  "跨库关系输入有误，请检查之后再确认！",
  "类型不一致，不允许拖拽！",
  "加入升级包",
  "定位目录",
  "清理维护包运行数据成功！",
  "输入关键字过滤路径...",
  "类名称/别名重名或产生循环继承！",
  "西班牙文",
  "节点[%1]：时区[%2]，UTC偏移[%3秒]",
  "延时（毫秒）",
  "金仓license检查失败",
  "取值标识",
  "打印曲线",
  "图形模板仅支持已知类别的全选或全不选：%1",
  "压缩 %1 到 %2 失败！",
  "新密码不能为空",
  "Hour",
  "运行库中\n显示顺序",
  "%1\nOID=%2\n层级=%3，直接子节点=%4，目标层节点=%5\n%6\n未请求的name等字段不会额外读库补齐。",
  "图形编辑工具启动失败：%1\n程序路径：%2",
  "%1 in %2 at offset %3.\n",
  "unexpected closing <%1> tag\n",
  "该位串被\n%1\n引用，禁止删除！",
  "\n已勾选不展示数据：仅统计结构，不建立可见表格/树展示。",
];

const REAL_DOUBAO_BY_ENTRY: ReadonlyMap<string, readonly [string, string, string]> = new Map(
  REAL_DOUBAO_SOURCE_ENTRIES.flatMap((entry, idx) => {
    const line = REAL_DOUBAO_B1_SAMPLE_LINES[idx];
    if (!line) return [];
    return [[entry, [line[1], line[2], line[3]] as const]];
  })
);

const FULLWIDTH_PUNCTUATION_MAP: ReadonlyArray<readonly [RegExp, string]> = [
  [/，/g, ", "],
  [/。/g, ". "],
  [/：/g, ": "],
  [/；/g, "; "],
  [/！/g, "!"],
  [/？/g, "?"],
  [/（/g, "("],
  [/）/g, ")"],
  [/【/g, "["],
  [/】/g, "]"],
  [/“/g, '"'],
  [/”/g, '"'],
  [/‘/g, "'"],
  [/’/g, "'"],
  [/、/g, ", "],
];

const LANG_FALLBACK_LABEL: Record<"en" | "ru" | "es", string> = {
  en: "UI text",
  ru: "Текст интерфейса",
  es: "Texto de interfaz",
};

/** 确定性清理一段文本中的汉字，同时完整保留占位符与命中的默认术语译法。 */
function synthesizeSegment(
  segment: string,
  lang: "en" | "ru" | "es",
  fallbackIndex: number
): string {
  const tokens: string[] = [];
  // 单趟正则提取并占位替换，避免 %1 误命中 <%1> 内部子串
  let work = segment.replace(
    /<%[1-9]>|%L[1-9]|%[1-9]|%[sdf]|\{\{[^{}\r\n]+\}\}|\{[0-9]\}/g,
    (match) => {
      const marker = `__PH_${tokens.length}__`;
      tokens.push(match);
      return marker;
    }
  );

  for (const term of DEFAULT_WEB_AI_GLOSSARY) {
    if (work.includes(term.zh)) {
      work = work.split(term.zh).join(` ${term[lang]} `);
    }
  }

  for (const [pattern, replacement] of FULLWIDTH_PUNCTUATION_MAP) {
    work = work.replace(pattern, replacement);
  }

  // 将剩余连续汉字替换为空格并清理多余空白，确保 100% 无中文残留
  if (hasChineseChars(work)) {
    work = work.replace(/[\u4e00-\u9fff]+/g, " ");
  }
  work = work.replace(/[ \t]{2,}/g, " ").trim();

  // 还原全部占位符
  for (let i = 0; i < tokens.length; i += 1) {
    const ph = tokens[i];
    if (!ph) continue;
    work = work.replace(`__PH_${i}__`, ph);
  }

  if (work === "" || work === tokens.join(" ")) {
    const prefix = `${LANG_FALLBACK_LABEL[lang]} #${fallbackIndex}`;
    return tokens.length > 0 ? `${prefix} ${tokens.join(" ")}` : prefix;
  }

  // 极端情况下若仅剩标点符号，补充可读标签
  if (!/[a-zA-Z0-9\u0400-\u04ff]/.test(work)) {
    return `${LANG_FALLBACK_LABEL[lang]} #${fallbackIndex} ${work}`.trim();
  }

  return work;
}

/** 根据任务生成 100% 合法、无中文残留且完整保留占位符与真实换行的三语译文。 */
function buildCleanTranslation(task: WebAiDedupTask, index: number): [string, string, string] {
  const realHit = REAL_DOUBAO_BY_ENTRY.get(task.entry);
  if (realHit) {
    if (task.kind === "bilingual") {
      return [task.existingEn, realHit[1], realHit[2]];
    }
    return [realHit[0], realHit[1], realHit[2]];
  }

  const synthesizeForLang = (lang: "en" | "ru" | "es"): string => {
    if (lang === "en" && task.kind === "bilingual") {
      return task.existingEn;
    }
    const baseSource =
      task.kind === "bilingual" &&
      extractPlaceholders(task.entry).length === 0 &&
      extractPlaceholders(task.existingEn).length > 0
        ? task.existingEn
        : task.entry;

    const lines = baseSource.split("\n");
    const translatedLines = lines.map((line, lineIdx) => {
      if (line === "") return "";
      const hasPh = extractPlaceholders(line).length > 0;
      const hasTerm = DEFAULT_WEB_AI_GLOSSARY.some((term) => line.includes(term.zh));
      if (!hasChineseChars(line) && (hasPh || !hasTerm)) {
        return line;
      }
      return synthesizeSegment(line, lang, index * 10 + lineIdx);
    });
    const joined = translatedLines.join("\n");
    if (joined.trim() === "") {
      return `${LANG_FALLBACK_LABEL[lang]} #${index}`;
    }
    return joined;
  };

  const en =
    task.kind === "bilingual"
      ? task.existingEn
      : !hasChineseChars(task.entry) && task.entry.trim() !== ""
        ? task.entry
        : synthesizeForLang("en");
  const ru = synthesizeForLang("ru");
  const es = synthesizeForLang("es");
  return [en, ru, es];
}

function escapeJsonStringWithDoubleNewline(value: string): string {
  // 先用标准 JSON.stringify 生成合法转义，再把单反斜杠 \n 改为双反斜杠 \\n 模拟元宝真坑
  const standard = JSON.stringify(value);
  return standard.replace(/\\n/g, "\\\\n");
}

function formatRowAsJsonl(
  index: number,
  kind: WebAiBatchSlice["kind"],
  tr: readonly [string, string, string],
  doubleEscapeNewline: boolean
): string {
  const serialize = doubleEscapeNewline ? escapeJsonStringWithDoubleNewline : JSON.stringify;
  if (kind === "trilingual") {
    return `[${index}, ${serialize(tr[0])}, ${serialize(tr[1])}, ${serialize(tr[2])}]`;
  }
  return `[${index}, ${serialize(tr[1])}, ${serialize(tr[2])}]`;
}

function removeFirstPlaceholder(text: string): string | null {
  const placeholders = extractPlaceholders(text);
  const first = placeholders[0];
  if (!first) return null;
  const pos = text.indexOf(first);
  if (pos === -1) return null;
  return `${text.slice(0, pos)}${text.slice(pos + first.length)}`;
}

/** 为指定批次构造三类演练预设响应文本（全绿豆包 / 元宝 \\n 双转义 / 截断+丢占位符+汉字残留）。 */
export function buildDemoResponseForSlice(
  slice: WebAiBatchSlice,
  preset: WebAiDemoPresetId
): string {
  const cleanRows: [string, string, string][] = slice.tasks.map((task, idx) =>
    buildCleanTranslation(task, idx + 1)
  );

  if (preset === "doubao_clean") {
    const lines = cleanRows.map((tr, idx) => formatRowAsJsonl(idx + 1, slice.kind, tr, false));
    return ["```jsonl", ...lines, "```"].join("\n");
  }

  if (preset === "yuanbao_double_escape") {
    const hasAnyNewline = cleanRows.some(
      (tr) =>
        (slice.kind === "trilingual" && tr[0].includes("\n")) ||
        tr[1].includes("\n") ||
        tr[2].includes("\n")
    );
    const adjustedRows = cleanRows.map((tr, idx): [string, string, string] => {
      // 若当前批不含任何换行符，则在第 1 条末尾补充换行再双转义，确保可演示自动修复
      if (!hasAnyNewline && idx === 0) {
        return slice.kind === "trilingual"
          ? [`${tr[0]}\n`, `${tr[1]}\n`, `${tr[2]}\n`]
          : [tr[0], `${tr[1]}\n`, `${tr[2]}\n`];
      }
      return tr;
    });
    const lines = adjustedRows.map((tr, idx) => formatRowAsJsonl(idx + 1, slice.kind, tr, true));
    return ["```jsonl", ...lines, "```"].join("\n");
  }

  // broken_truncated：截断末尾行 + 破坏前缀占位符（或置空）+ 混入汉字残留
  const total = cleanRows.length;
  if (total === 0) {
    return "```jsonl\n```";
  }

  const cutCount = total > 4 ? 4 : 1;
  const keptCount = Math.max(1, total - cutCount);
  const brokenRows = cleanRows.slice(0, keptCount).map((tr): [string, string, string] => [...tr]);

  const placeholderIdx = brokenRows.findIndex((_, idx) => {
    const task = slice.tasks[idx];
    if (!task) return false;
    return (
      extractPlaceholders(task.entry).length > 0 ||
      (slice.kind === "bilingual" && extractPlaceholders(task.existingEn).length > 0)
    );
  });

  if (placeholderIdx !== -1) {
    const target = brokenRows[placeholderIdx];
    if (target) {
      if (slice.kind === "trilingual") {
        target[0] = removeFirstPlaceholder(target[0]) ?? "";
      } else {
        target[1] = removeFirstPlaceholder(target[1]) ?? "";
      }
    }
  } else if (brokenRows[0]) {
    if (slice.kind === "trilingual") {
      brokenRows[0][0] = "";
    } else {
      brokenRows[0][1] = "";
    }
  }

  const faultIdx = placeholderIdx !== -1 ? placeholderIdx : 0;
  const leakIdx = brokenRows.length >= 2 ? (faultIdx === 0 ? 1 : 0) : 0;
  const leakRow = brokenRows[leakIdx];
  if (leakRow) {
    // 若仅剩 1 行与故障行重合，将汉字残留写入 es 列，避免覆盖 ru 的 empty_translation
    const leakCol = faultIdx === leakIdx ? 2 : 1;
    leakRow[leakCol] = `${leakRow[leakCol]} 测试残留`;
  }

  const lines = brokenRows.map((tr, idx) => formatRowAsJsonl(idx + 1, slice.kind, tr, false));
  return ["```jsonl", ...lines, "```"].join("\n");
}
