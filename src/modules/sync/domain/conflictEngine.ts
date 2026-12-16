import type {
  ConflictBlock,
  ConflictBlockDecision,
  ConflictEntryDiffRow,
  ConflictFileItem,
  ConflictSession,
  EntryDiffKind,
  EntryLangCode,
  EntryMatchMode,
} from "./types";

export interface EntryFilterCriteria {
  keyword: string;
  translationKeyword?: string;
  matchMode: EntryMatchMode;
  caseSensitive: boolean;
  useRegex: boolean;
  diffKind: "all" | EntryDiffKind;
  languages: readonly EntryLangCode[];
  translateStatus: "all" | ConflictEntryDiffRow["translateStatus"];
}

export function isBlockResolved(decision: ConflictBlockDecision): boolean {
  return (
    decision === "incoming" ||
    decision === "current" ||
    decision === "both" ||
    decision === "ignored_both_base"
  );
}

export function hasMappingErrorsInSession(session: ConflictSession): boolean {
  return session.files.some((f) => f.mappingErrors.length > 0);
}

export function canCompleteConflictFile(file: ConflictFileItem): boolean {
  if (file.mappingErrors.length > 0) {
    return false;
  }
  const allBlocksDone = file.blocks.every((b) => isBlockResolved(b.decision));
  const allEntriesDone = file.entries.every((e) => e.decision !== "unresolved");
  return allBlocksDone && allEntriesDone;
}

export function canSyncConflictSession(session: ConflictSession): boolean {
  if (hasMappingErrorsInSession(session)) {
    return false;
  }
  return session.files.every((f) => f.completed && canCompleteConflictFile(f));
}

function pushUndoSnapshot(session: ConflictSession): ConflictSession {
  const snapshot = structuredClone(session.files);
  return {
    ...session,
    historyPast: [...session.historyPast.slice(-29), snapshot],
    historyFuture: [],
  };
}

function resolveBlockResult(block: ConflictBlock, decision: ConflictBlockDecision): string {
  switch (decision) {
    case "incoming":
      return block.incomingText;
    case "current":
      return block.currentText;
    case "both":
      return `${block.incomingText}\n${block.currentText}`;
    case "ignored_both_base":
      return block.baseText;
    case "ignored_incoming":
      return block.currentText;
    case "ignored_current":
      return block.incomingText;
    case "unresolved":
      return block.baseText;
  }
}

export function decideBlockInSession(
  session: ConflictSession,
  fileId: string,
  blockId: string,
  decision: ConflictBlockDecision
): ConflictSession {
  const targetFile = session.files.find((f) => f.id === fileId);
  if (!targetFile || hasMappingErrorsInSession(session) || targetFile.completed) {
    return session;
  }
  const withUndo = pushUndoSnapshot(session);
  const files = withUndo.files.map((file) => {
    if (file.id !== fileId) return file;
    return {
      ...file,
      blocks: file.blocks.map((block) =>
        block.id === blockId
          ? { ...block, decision, resultText: resolveBlockResult(block, decision) }
          : block
      ),
    };
  });
  return { ...withUndo, files };
}

export function decideEntryRowsInSession(
  session: ConflictSession,
  fileId: string,
  rowIds: readonly string[],
  side: "incoming" | "current"
): ConflictSession {
  const targetFile = session.files.find((f) => f.id === fileId);
  if (!targetFile || hasMappingErrorsInSession(session) || targetFile.completed) {
    return session;
  }
  const idSet = new Set(rowIds);
  if (idSet.size === 0) return session;
  const withUndo = pushUndoSnapshot(session);
  const files = withUndo.files.map((file) => {
    if (file.id !== fileId) return file;
    const nextEntries = file.entries.map((row) =>
      idSet.has(row.id)
        ? {
            ...row,
            decision: side,
            resultTranslation: side === "incoming" ? row.remoteTranslation : row.localTranslation,
          }
        : row
    );
    const allEntriesResolved = nextEntries.every((e) => e.decision !== "unresolved");
    const nextBlocks = allEntriesResolved
      ? file.blocks.map((b) =>
          isBlockResolved(b.decision)
            ? b
            : {
                ...b,
                decision: side as ConflictBlockDecision,
                resultText: side === "incoming" ? b.incomingText : b.currentText,
              }
        )
      : file.blocks;
    return { ...file, entries: nextEntries, blocks: nextBlocks };
  });
  return { ...withUndo, files };
}

export function applyAllToFileInSession(
  session: ConflictSession,
  fileId: string,
  side: "incoming" | "current"
): ConflictSession {
  const targetFile = session.files.find((f) => f.id === fileId);
  if (!targetFile || hasMappingErrorsInSession(session) || targetFile.completed) {
    return session;
  }
  const withUndo = pushUndoSnapshot(session);
  const files = withUndo.files.map((file) => {
    if (file.id !== fileId) return file;
    return {
      ...file,
      blocks: file.blocks.map((b) => ({
        ...b,
        decision: side,
        resultText: side === "incoming" ? b.incomingText : b.currentText,
      })),
      entries: file.entries.map((row) => ({
        ...row,
        decision: side,
        resultTranslation: side === "incoming" ? row.remoteTranslation : row.localTranslation,
      })),
    };
  });
  return { ...withUndo, files };
}

export function resetFileInSession(session: ConflictSession, fileId: string): ConflictSession {
  const targetFile = session.files.find((f) => f.id === fileId);
  if (!targetFile || hasMappingErrorsInSession(session)) {
    return session;
  }
  const withUndo = pushUndoSnapshot(session);
  const files = withUndo.files.map((file) => {
    if (file.id !== fileId) return file;
    return {
      ...file,
      completed: false,
      blocks: file.blocks.map((b) => ({
        ...b,
        decision: "unresolved" as const,
        resultText: b.baseText,
      })),
      entries: file.entries.map((row) => ({
        ...row,
        decision: "unresolved" as const,
        resultTranslation: row.baseTranslation,
      })),
    };
  });
  return { ...withUndo, files };
}

export function undoConflictSession(session: ConflictSession): ConflictSession {
  if (session.historyPast.length === 0) return session;
  const previous = session.historyPast[session.historyPast.length - 1];
  return {
    ...session,
    files: structuredClone(previous),
    historyPast: session.historyPast.slice(0, -1),
    historyFuture: [structuredClone(session.files), ...session.historyFuture.slice(0, 29)],
  };
}

export function redoConflictSession(session: ConflictSession): ConflictSession {
  if (session.historyFuture.length === 0) return session;
  const next = session.historyFuture[0];
  return {
    ...session,
    files: structuredClone(next),
    historyPast: [...session.historyPast.slice(-29), structuredClone(session.files)],
    historyFuture: session.historyFuture.slice(1),
  };
}

export function completeFileInSession(session: ConflictSession, fileId: string): ConflictSession {
  const targetFile = session.files.find((f) => f.id === fileId);
  if (!targetFile || hasMappingErrorsInSession(session) || !canCompleteConflictFile(targetFile)) {
    return session;
  }
  const withUndo = pushUndoSnapshot(session);
  const files = withUndo.files.map((f) => (f.id === fileId ? { ...f, completed: true } : f));
  const nextPending = files.find((f) => !f.completed && f.id !== fileId);
  return {
    ...withUndo,
    files,
    activeFileId: nextPending ? nextPending.id : fileId,
  };
}

export function filterConflictEntries(
  rows: readonly ConflictEntryDiffRow[],
  criteria: EntryFilterCriteria
): { rows: ConflictEntryDiffRow[]; regexError?: string } {
  const kw = criteria.keyword.trim();
  const translationKeyword = criteria.translationKeyword?.trim() ?? "";
  let regex: RegExp | null = null;
  let translationRegex: RegExp | null = null;
  if (kw && criteria.useRegex) {
    try {
      regex = new RegExp(kw, criteria.caseSensitive ? "" : "i");
    } catch (err) {
      return {
        rows: [],
        regexError: err instanceof Error ? `正则表达式无效：${err.message}` : "正则表达式无效",
      };
    }
  }
  if (translationKeyword && criteria.useRegex) {
    try {
      translationRegex = new RegExp(translationKeyword, criteria.caseSensitive ? "" : "i");
    } catch (err) {
      return {
        rows: [],
        regexError:
          err instanceof Error ? `译文正则表达式无效：${err.message}` : "译文正则表达式无效",
      };
    }
  }

  const langSet = new Set(criteria.languages);
  const filtered = rows.filter((row) => {
    if (langSet.size > 0 && !langSet.has(row.language)) {
      return false;
    }
    if (criteria.diffKind !== "all" && row.diffKind !== criteria.diffKind) {
      return false;
    }
    if (criteria.translateStatus !== "all" && row.translateStatus !== criteria.translateStatus) {
      return false;
    }
    if (kw) {
      const fields = [
        row.sourceText,
        row.remoteTranslation,
        row.localTranslation,
        row.resultTranslation,
      ];
      if (regex) {
        if (!fields.some((f) => regex.test(f))) return false;
      } else if (criteria.matchMode === "exact") {
        if (
          !fields.some((f) =>
            criteria.caseSensitive ? f === kw : f.toLowerCase() === kw.toLowerCase()
          )
        ) {
          return false;
        }
      } else if (
        !fields.some((f) =>
          criteria.caseSensitive ? f.includes(kw) : f.toLowerCase().includes(kw.toLowerCase())
        )
      ) {
        return false;
      }
    }

    if (translationKeyword) {
      const fields = [row.remoteTranslation, row.localTranslation, row.resultTranslation];
      if (translationRegex) {
        if (!fields.some((f) => translationRegex.test(f))) return false;
      } else if (criteria.matchMode === "exact") {
        const normalize = (value: string) => (criteria.caseSensitive ? value : value.toLowerCase());
        if (!fields.some((f) => normalize(f) === normalize(translationKeyword))) return false;
      } else {
        const needle = criteria.caseSensitive
          ? translationKeyword
          : translationKeyword.toLowerCase();
        if (!fields.some((f) => (criteria.caseSensitive ? f : f.toLowerCase()).includes(needle))) {
          return false;
        }
      }
    }
    return true;
  });

  return { rows: filtered };
}
