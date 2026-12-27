import React, { useState } from "react";
import { getInitials, isSafeMediaUrl } from "../lib/crypto";

interface AvatarProps {
  name?: string;
  src?: string | null;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  online?: boolean;
  className?: string;
  ringColor?: string;
}

const SIZE_MAP = {
  xs: "w-7 h-7 text-[11px]",
  sm: "w-9 h-9 text-xs",
  md: "w-11 h-11 text-sm",
  lg: "w-14 h-14 text-base",
  xl: "w-20 h-20 text-xl",
};

const BG_PALETTE = [
  "bg-orange-600",
  "bg-teal-700",
  "bg-slate-700",
  "bg-blue-700",
  "bg-emerald-700",
  "bg-rose-700",
  "bg-indigo-700",
  "bg-amber-700",
];

function colorFor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) | 0;
  return BG_PALETTE[Math.abs(hash) % BG_PALETTE.length];
}

export const Avatar: React.FC<AvatarProps> = ({
  name = "Orbit",
  src,
  size = "md",
  online = false,
  className = "",
  ringColor,
}) => {
  const [failed, setFailed] = useState(false);
  const showImg = isSafeMediaUrl(src) && !failed;
  const dim = SIZE_MAP[size];

  return (
    <div className={`relative shrink-0 inline-flex ${className}`}>
      <div
        className={`${dim} rounded-full overflow-hidden flex items-center justify-center font-display font-bold text-white select-none ${
          showImg ? "bg-slate-200 dark:bg-slate-800" : colorFor(name)
        } ${ringColor ? `ring-2 ring-offset-2 ring-offset-white dark:ring-offset-[#131923]` : ""}`}
        style={ringColor ? ({ ["--tw-ring-color" as string]: ringColor } as React.CSSProperties) : undefined}
      >
        {showImg ? (
          <img
            src={src!}
            alt={name}
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <span>{getInitials(name)}</span>
        )}
      </div>
      {online && (
        <span
          aria-label="Online"
          className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 border-2 border-white dark:border-[#131923]"
        />
      )}
    </div>
  );
};
