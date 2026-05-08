import { SEVERITY_COLORS } from "@/types";

interface Props { severity: number; label?: string; }

export function SeverityIndicator({ severity, label }: Props) {
  const color = SEVERITY_COLORS[Math.min(severity, 4)];
  const width  = `${(severity / 4) * 100}%`;

  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1.5 bg-gray-800 rounded-full overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width, backgroundColor: color }}
        />
      </div>
      {label && (
        <span className="text-xs font-medium" style={{ color }}>
          {label}
        </span>
      )}
    </div>
  );
}