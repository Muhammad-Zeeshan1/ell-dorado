import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export interface PopoverMenuItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  danger?: boolean;
  dividerBefore?: boolean;
  active?: boolean;
  onClick: () => void;
}

interface SmartPopoverMenuProps {
  open: boolean;
  anchorEl: HTMLElement | null;
  onClose: () => void;
  items?: PopoverMenuItem[];
  children?: React.ReactNode;
  align?: "left" | "right";
  width?: number;
}

/**
 * Viewport-clamped Portal dropdown menu.
 * Fixes the clipped/half-hidden message 3-dots bug forever:
 * - Renders into document.body so scrollable chat containers NEVER clip it.
 * - Automatically measures available space below vs above and flips UPWARD on last messages.
 * - Always keeps at least a 12px margin from every viewport edge.
 */
export const SmartPopoverMenu: React.FC<SmartPopoverMenuProps> = ({
  open,
  anchorEl,
  onClose,
  items,
  children,
  align = "right",
  width = 216,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; ready: boolean; maxH: number }>({
    top: 0,
    left: 0,
    ready: false,
    maxH: 360,
  });

  useLayoutEffect(() => {
    if (!open || !anchorEl) return;

    const compute = () => {
      const rect = anchorEl.getBoundingClientRect();
      const menuEl = menuRef.current;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const margin = 12;
      const gap = 6;
      const actualW = menuEl ? Math.max(menuEl.offsetWidth, 180) : width;
      const actualH = menuEl ? menuEl.scrollHeight : (items?.length || 6) * 40 + 16;

      // Vertical placement: flip upward whenever space below is insufficient
      const spaceBelow = vh - rect.bottom - margin - gap;
      const spaceAbove = rect.top - margin - gap;
      let top: number;
      let maxH = Math.min(420, vh - margin * 2);

      if (spaceBelow >= actualH) {
        top = rect.bottom + gap;
      } else if (spaceAbove >= actualH || spaceAbove >= spaceBelow) {
        maxH = Math.max(160, Math.min(420, spaceAbove));
        const clampedH = Math.min(actualH, maxH);
        top = Math.max(margin, rect.top - gap - clampedH);
      } else {
        maxH = Math.max(160, Math.min(420, spaceBelow));
        top = Math.min(vh - margin - Math.min(actualH, maxH), rect.bottom + gap);
      }

      // Horizontal placement clamped strictly within viewport
      let left = align === "right" ? rect.right - actualW : rect.left;
      if (left + actualW > vw - margin) left = vw - margin - actualW;
      if (left < margin) left = margin;

      setPos({ top, left, ready: true, maxH });
    };

    compute();
    // Second pass after paint with exact measured menu height
    const raf = requestAnimationFrame(compute);
    window.addEventListener("resize", compute);
    window.addEventListener("scroll", compute, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", compute);
      window.removeEventListener("scroll", compute, true);
    };
  }, [open, anchorEl, align, width, items?.length]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (menuRef.current?.contains(target)) return;
      if (anchorEl?.contains(target)) return;
      onClose();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [open, anchorEl, onClose]);

  if (!open || !anchorEl) return null;

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      style={{
        position: "fixed",
        top: pos.top,
        left: pos.left,
        minWidth: width,
        maxWidth: "calc(100vw - 24px)",
        maxHeight: pos.maxH,
        visibility: pos.ready ? "visible" : "hidden",
        zIndex: 1400,
      }}
      className="overflow-y-auto orbit-scroll rounded-2xl bg-white dark:bg-[#1a2230] border border-slate-200 dark:border-slate-700/90 shadow-2xl py-1.5 animate-orbit-pop"
    >
      {children
        ? children
        : items?.map((item) => (
            <React.Fragment key={item.id}>
              {item.dividerBefore && (
                <div className="my-1 border-t border-slate-100 dark:border-slate-700/70" />
              )}
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onClose();
                  item.onClick();
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium text-left transition-colors cursor-pointer whitespace-nowrap ${
                  item.danger
                    ? "text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15"
                    : item.active
                    ? "text-orange-600 dark:text-orange-400 bg-orange-50/70 dark:bg-orange-500/10"
                    : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/50"
                }`}
              >
                {item.icon && <span className="shrink-0 opacity-85">{item.icon}</span>}
                <span className="truncate">{item.label}</span>
              </button>
            </React.Fragment>
          ))}
    </div>,
    document.body
  );
};
