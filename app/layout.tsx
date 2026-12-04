import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ORTA — твои люди, общие идеи",
  description: "Проекты, команды и обмен знаниями для студентов AIU.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "ORTA", statusBarStyle: "default" },
  icons: {
    apple: "/icons/apple-touch-icon.png",
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export const viewport = { width: "device-width", initialScale: 1, themeColor: "#6539d5", viewportFit: "cover" };

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru">
      <body className="antialiased">{children}</body>
    </html>
  );
}
