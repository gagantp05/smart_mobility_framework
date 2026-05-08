"use client";

import { useState } from "react";
import {
  LayoutDashboard,
  Map,
  Cpu,
  AlertTriangle,
  MessageSquare,
  Navigation,
  Users,
  Accessibility,
  Database,
  Settings,
} from "lucide-react";

interface NavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  badge?: { count: number; color: "green" | "amber" };
}

interface NavSection {
  title: string;
  items: NavItem[];
}

const sections: NavSection[] = [
  {
    title: "Overview",
    items: [
      { id: "dashboard", label: "Dashboard", icon: <LayoutDashboard size={15} /> },
      { id: "livemap",   label: "Live Map",  icon: <Map size={15} />, badge: { count: 3, color: "green" } },
    ],
  },
  {
    title: "Detection",
    items: [
      { id: "detectors",    label: "YOLO Detectors", icon: <Cpu size={15} /> },
      { id: "disruptions",  label: "Disruptions",    icon: <AlertTriangle size={15} />, badge: { count: 7, color: "amber" } },
      { id: "socialfeed",   label: "Social Feed",    icon: <MessageSquare size={15} /> },
    ],
  },
  {
    title: "Mobility",
    items: [
      { id: "journey",      label: "Journey Planner", icon: <Navigation size={15} /> },
      { id: "crowd",        label: "Crowd Analysis",  icon: <Users size={15} /> },
      { id: "accessibility",label: "Accessibility",   icon: <Accessibility size={15} /> },
    ],
  },
  {
    title: "System",
    items: [
      { id: "postgres",  label: "PostgreSQL", icon: <Database size={15} /> },
      { id: "settings",  label: "Settings",   icon: <Settings size={15} /> },
    ],
  },
];

export default function Sidebar() {
  const [active, setActive] = useState("dashboard");
  const [collapsed, setCollapsed] = useState(false);

  return (
    <aside
      className={`fixed left-0 top-14 bottom-0 z-40 flex flex-col bg-white border-r border-[#e4e2db] transition-all duration-200 ${
        collapsed ? "w-[56px]" : "w-[220px]"
      }`}
      style={{ boxShadow: "1px 0 0 rgba(0,0,0,0.03)" }}
    >
      {/* Toggle button */}
      <button
        onClick={() => setCollapsed(!collapsed)}
        className="absolute -right-3 top-6 w-6 h-6 rounded-full bg-white border border-[#e4e2db] flex items-center justify-center z-50 shadow-sm hover:bg-[#f7f6f3] transition-colors"
        aria-label="Toggle sidebar"
      >
        <svg
          width="10" height="10" viewBox="0 0 10 10" fill="none"
          className={`transition-transform duration-200 ${collapsed ? "rotate-180" : ""}`}
        >
          <path d="M6.5 2L3.5 5L6.5 8" stroke="#888" strokeWidth="1.4" strokeLinecap="round"/>
        </svg>
      </button>

      <nav className="flex-1 overflow-y-auto py-3 px-2">
        {sections.map((section) => (
          <div key={section.title} className="mb-4">
            {!collapsed && (
              <p className="font-mono-dm text-[10px] font-500 uppercase tracking-widest text-[#aaa] px-3 mb-1">
                {section.title}
              </p>
            )}
            {section.items.map((item) => {
              const isActive = item.id === active;
              return (
                <button
                  key={item.id}
                  onClick={() => setActive(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-[7px] rounded-[8px] text-[13px] font-medium mb-0.5 transition-all duration-150 relative group ${
                    isActive
                      ? "sidebar-item-active"
                      : "text-[#444] hover:bg-[#f5f4f1] hover:text-[#111]"
                  }`}
                  title={collapsed ? item.label : undefined}
                  aria-current={isActive ? "page" : undefined}
                >
                  {/* Active left bar */}
                  {isActive && (
                    <span className="absolute left-0 top-1 bottom-1 w-[2px] bg-[#1D9E75] rounded-r-full" />
                  )}

                  <span className={isActive ? "text-[#1D9E75]" : "text-[#888]"}>
                    {item.icon}
                  </span>

                  {!collapsed && (
                    <>
                      <span className="flex-1 text-left leading-none" style={{ fontFamily: "'Syne', sans-serif" }}>
                        {item.label}
                      </span>
                      {item.badge && (
                        <span
                          className={`smf-pill text-[10px] px-1.5 py-0 ${
                            item.badge.color === "amber"
                              ? "bg-[#fff4e0] text-[#c47b08] border border-[#fad98a]"
                              : "bg-[#e8f7f2] text-[#1D9E75] border border-[#bce8d8]"
                          }`}
                        >
                          {item.badge.count}
                        </span>
                      )}
                    </>
                  )}

                  {/* Tooltip when collapsed */}
                  {collapsed && (
                    <span className="absolute left-full ml-2 bg-[#1a1a1a] text-white text-xs px-2 py-1 rounded-md whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-50">
                      {item.label}
                      {item.badge && ` (${item.badge.count})`}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>
    </aside>
  );
}
