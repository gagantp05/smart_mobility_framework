import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Smart Mobility Framework — Urban Traffic Dashboard",
  description:
    "Real-time urban traffic monitoring and journey planning platform powered by YOLOv8 and Next.js 14.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-[#F7F6F3] antialiased">{children}</body>
    </html>
  );
}