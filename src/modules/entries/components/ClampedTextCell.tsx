interface ClampedTextCellProps {
  /** 完整文本内容。 */
  text: string;
  /** 空内容展示（默认 "-"）。 */
  emptyText?: string;
  /** 悬浮 tips 完整内容；默认使用 text。 */
  title?: string;
  className?: string;
}

/**
 * 文本内容单元格展示：自动换行（含无空格长文本），最多 5 行，
 * 超出省略；悬浮 tips 显示完整内容。
 */
export function ClampedTextCell({
  text,
  emptyText = "-",
  title,
  className = "",
}: ClampedTextCellProps) {
  const hasContent = text.length > 0;
  const tooltip = title ?? (hasContent ? text : undefined);
  return (
    <span
      className={`block max-h-20 overflow-hidden whitespace-pre-wrap break-words [overflow-wrap:anywhere] line-clamp-5 ${className}`}
      style={{
        display: "-webkit-box",
        WebkitBoxOrient: "vertical",
        WebkitLineClamp: 5,
      }}
      title={tooltip}
    >
      {hasContent ? text : emptyText}
    </span>
  );
}
