interface SplitResizerProps {
  orientation: "horizontal" | "vertical";
  ariaLabel: string;
  onDelta: (deltaPx: number) => void;
}

export function SplitResizer({ orientation, ariaLabel, onDelta }: SplitResizerProps) {
  function handleMouseDown(e: React.MouseEvent<HTMLHRElement>) {
    e.preventDefault();
    let lastPos = orientation === "vertical" ? e.clientX : e.clientY;

    function handleMouseMove(moveEvent: MouseEvent) {
      const currentPos = orientation === "vertical" ? moveEvent.clientX : moveEvent.clientY;
      const delta = currentPos - lastPos;
      if (delta !== 0) {
        lastPos = currentPos;
        onDelta(delta);
      }
    }

    function handleMouseUp() {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    }

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLHRElement>) {
    if (orientation === "vertical") {
      if (e.key === "ArrowLeft") onDelta(-16);
      if (e.key === "ArrowRight") onDelta(16);
    } else {
      if (e.key === "ArrowUp") onDelta(-16);
      if (e.key === "ArrowDown") onDelta(16);
    }
  }

  return (
    <hr
      aria-orientation={orientation}
      aria-label={ariaLabel}
      tabIndex={0}
      onMouseDown={handleMouseDown}
      onKeyDown={handleKeyDown}
      className={
        orientation === "vertical"
          ? "m-0 border-0 w-1.5 h-auto shrink-0 cursor-col-resize bg-slate-200 hover:bg-blue-400 transition-colors"
          : "m-0 border-0 h-1.5 w-full shrink-0 cursor-row-resize bg-slate-200 hover:bg-blue-400 transition-colors"
      }
    />
  );
}
