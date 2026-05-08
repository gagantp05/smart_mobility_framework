"use client";

interface ServiceRow {
  id: string;
  icon: React.ReactNode;
  label: string;
  status: "online" | "streaming" | "warm";
  statusLabel: string;
}

function PgIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="12" cy="6" rx="8" ry="3" stroke="#185FA5" strokeWidth="1.5"/>
      <path d="M4 6v4c0 1.657 3.582 3 8 3s8-1.343 8-3V6" stroke="#185FA5" strokeWidth="1.5"/>
      <path d="M4 10v4c0 1.657 3.582 3 8 3s8-1.343 8-3v-4" stroke="#185FA5" strokeWidth="1.5"/>
      <path d="M4 14v4c0 1.657 3.582 3 8 3s8-1.343 8-3v-4" stroke="#185FA5" strokeWidth="1.5"/>
    </svg>
  );
}

function FlaskIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M9 3H15M9 3V10L4 19H20L15 10V3M9 3H15" stroke="#7c3aed" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M7 16H17" stroke="#7c3aed" strokeWidth="1.5" strokeLinecap="round"/>
    </svg>
  );
}

function PrismaIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M3 17L12 3L20 20H7L3 17Z" stroke="#1a1a1a" strokeWidth="1.5" strokeLinejoin="round"/>
      <path d="M7 20L12 3L14 20" stroke="#1a1a1a" strokeWidth="1" strokeLinejoin="round" opacity="0.4"/>
    </svg>
  );
}

function TwitterIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.744l7.73-8.835L1.254 2.25H8.08l4.259 5.631L18.244 2.25Z"
        fill="#1a1a1a"/>
    </svg>
  );
}

function GradioIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="3" y="3" width="8" height="8" rx="2" stroke="#EF9F27" strokeWidth="1.5"/>
      <rect x="13" y="3" width="8" height="8" rx="2" stroke="#EF9F27" strokeWidth="1.5"/>
      <rect x="3" y="13" width="8" height="8" rx="2" stroke="#EF9F27" strokeWidth="1.5"/>
      <path d="M13 17H21M17 13V21" stroke="#EF9F27" strokeWidth="1.5" strokeLinecap="round"/>
    </svg>
  );
}

const services: ServiceRow[] = [
  {
    id: "postgres",
    icon: <PgIcon />,
    label: "PostgreSQL",
    status: "online",
    statusLabel: "Online",
  },
  {
    id: "flask",
    icon: <FlaskIcon />,
    label: "Flask / YOLOv8",
    status: "online",
    statusLabel: "Online",
  },
  {
    id: "prisma",
    icon: <PrismaIcon />,
    label: "Prisma ORM",
    status: "online",
    statusLabel: "Online",
  },
  {
    id: "twitter",
    icon: <TwitterIcon />,
    label: "Twitter API",
    status: "streaming",
    statusLabel: "Streaming",
  },
  {
    id: "gradio",
    icon: <GradioIcon />,
    label: "Gradio ML API",
    status: "warm",
    statusLabel: "Warm",
  },
];

const statusStyles: Record<ServiceRow["status"], { dot: string; pill: string; text: string }> = {
  online:    { dot: "#1D9E75", pill: "bg-[#e8f7f2] border-[#bce8d8]", text: "#1D9E75" },
  streaming: { dot: "#1D9E75", pill: "bg-[#e8f7f2] border-[#bce8d8]", text: "#1D9E75" },
  warm:      { dot: "#EF9F27", pill: "bg-[#fff4e0] border-[#fad98a]", text: "#c47b08"  },
};

const statusDotChar: Record<ServiceRow["status"], string> = {
  online:    "●",
  streaming: "●",
  warm:      "◐",
};

export default function SystemStack() {
  return (
    <div className="smf-card overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 border-b border-[#e4e2db]">
        <h2 className="text-[14px] font-bold text-[#111]" style={{ fontFamily: "'Syne', sans-serif" }}>
          System Stack
        </h2>
        <p className="font-mono-dm text-[10px] text-[#aaa] mt-0.5">Service health monitor</p>
      </div>

      {/* Rows */}
      <div className="divide-y divide-[#f0ede8]">
        {services.map((svc) => {
          const s = statusStyles[svc.status];
          return (
            <div
              key={svc.id}
              className="flex items-center justify-between px-4 py-3 hover:bg-[#fafaf8] transition-colors"
            >
              {/* Icon + Label */}
              <div className="flex items-center gap-2.5">
                <span className="flex-shrink-0 w-7 h-7 rounded-[6px] bg-[#f3f2ef] border border-[#e4e2db] flex items-center justify-center">
                  {svc.icon}
                </span>
                <span
                  className="text-[13px] font-medium text-[#222]"
                  style={{ fontFamily: "'Syne', sans-serif" }}
                >
                  {svc.label}
                </span>
              </div>

              {/* Status badge */}
              <span
                className={`smf-pill border ${s.pill}`}
                style={{ color: s.text }}
              >
                <span style={{ color: s.dot }}>
                  {statusDotChar[svc.status]}
                </span>
                {svc.statusLabel}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
