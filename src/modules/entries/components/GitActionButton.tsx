import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";

interface GitActionButtonProps {
  visible: boolean;
  className: string;
  disabled?: boolean;
  title?: string;
  ariaLabel?: string;
  onClick: () => void;
  children: ReactNode;
}

const EXIT_DURATION_MS = 180;

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Git 动态动作按钮：通过横向平滑展宽槽（180ms）与轻淡入进退场，使相邻按钮平滑让位而不突兀跳跃。
 */
export function GitActionButton({
  visible,
  className,
  disabled = false,
  title,
  ariaLabel,
  onClick,
  children,
}: GitActionButtonProps) {
  const [rendered, setRendered] = useState(visible);
  const [phase, setPhase] = useState<"entering" | "exiting">("entering");
  const exitTimerRef = useRef<number | null>(null);

  const clearExitTimer = useCallback(() => {
    if (exitTimerRef.current !== null && typeof window !== "undefined") {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (visible) {
      clearExitTimer();
      setRendered(true);
      setPhase("entering");
      return;
    }
    if (!rendered) {
      return;
    }
    if (prefersReducedMotion()) {
      setRendered(false);
      return;
    }
    setPhase("exiting");
    clearExitTimer();
    exitTimerRef.current = window.setTimeout(() => {
      exitTimerRef.current = null;
      setRendered(false);
    }, EXIT_DURATION_MS);
    return clearExitTimer;
  }, [clearExitTimer, rendered, visible]);

  useEffect(() => clearExitTimer, [clearExitTimer]);

  if (!rendered) {
    return null;
  }

  const isExiting = phase === "exiting";

  return (
    <span
      className="git-action-slot"
      data-motion-state={phase}
      onTransitionEnd={(event) => {
        if (isExiting && event.propertyName === "grid-template-columns") {
          clearExitTimer();
          setRendered(false);
        }
      }}
    >
      <span className="git-action-slot-inner">
        <button
          type="button"
          aria-label={ariaLabel}
          aria-hidden={isExiting ? true : undefined}
          tabIndex={isExiting ? -1 : undefined}
          disabled={disabled || isExiting}
          title={title}
          onClick={onClick}
          className={`${className} git-action-btn-motion`}
        >
          {children}
        </button>
      </span>
    </span>
  );
}
