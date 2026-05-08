import { CongestionLabel, CONGESTION_COLORS } from "@/types";
import { clsx } from "clsx";

interface Props {
  label: CongestionLabel;
  score?: number;
  size?: "sm" | "md" | "lg";
}

const SIZE = { sm: "text-xs px-2 py-0.5", md: "text-sm px-3 py-1", lg: "text-base px-4 py-1.5" };

export function CongestionBadge({ label, score, size = "md" }: Props) {
  const color = CONGESTION_COLORS[label];

  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1.5 rounded-full font-semibold uppercase tracking-wide border",
        SIZE[size]
      )}
      style={{
        backgroundColor: `${color}20`,   // 12% opacity bg
        color,
        borderColor: `${color}60`,
      }}
    >
      {/* Pulsing dot for critical */}
      <span
        className={clsx(
          "inline-block w-2 h-2 rounded-full",
          label === "critical" && "animate-pulse"
        )}
        style={{ backgroundColor: color }}
      />
      {label}
      {score !== undefined && <span className="opacity-70">({score}/4)</span>}
    </span>
  );
}