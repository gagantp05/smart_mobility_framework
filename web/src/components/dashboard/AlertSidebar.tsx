"use client";
import { Alert, SEVERITY_COLORS } from "@/types";
import { SeverityIndicator } from "@/components/ui/SeverityIndicator";
import { formatDistanceToNow } from "date-fns";   // npm install date-fns
import { AlertTriangle, Zap, CloudRain, CheckCircle } from "lucide-react";

const KEYWORD_ICONS = {
  accident:   <AlertTriangle className="w-4 h-4" />,
  delay:      <Zap className="w-4 h-4" />,
  congestion: <CloudRain className="w-4 h-4" />,
  clear:      <CheckCircle className="w-4 h-4" />,
};

interface Props { alerts: Alert[]; isLoading: boolean; }

export function AlertSidebar({ alerts, isLoading }: Props) {
  return (
    <aside className="flex flex-col h-full border border-white/10 rounded-xl bg-white/5 backdrop-blur-sm overflow-hidden">
      <div className="flex items-center justify-between p-4 border-b border-white/10">
        <h2 className="font-semibold text-white">Live Disruptions</h2>
        <span className="flex items-center gap-1.5 text-xs text-emerald-400">
          <span className="w-2 h-2 bg-emerald-400 rounded-full animate-pulse" />
          Live
        </span>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-white/5">
        {isLoading && (
          <div className="p-6 text-center text-gray-500 text-sm animate-pulse">
            Fetching disruptions…
          </div>
        )}
        {!isLoading && alerts.length === 0 && (
          <div className="p-6 text-center text-gray-500 text-sm">
            No active disruptions
          </div>
        )}
        {alerts.map((alert) => {
          const color = SEVERITY_COLORS[Math.min(alert.severity, 4)];
          return (
            <div key={alert.id} className="p-4 hover:bg-white/5 transition-colors">
              <div className="flex items-start gap-3">
                <div
                  className="mt-0.5 p-1.5 rounded-md flex-shrink-0"
                  style={{ backgroundColor: `${color}20`, color }}
                >
                  {KEYWORD_ICONS[alert.keyword]}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-gray-200 leading-snug">{alert.message}</p>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <SeverityIndicator severity={alert.severity} />
                    <span className="text-xs text-gray-500 flex-shrink-0">
                      {formatDistanceToNow(new Date(alert.createdAt), { addSuffix: true })}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
}