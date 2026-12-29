import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Naija Brief — your morning news, read aloud",
  description:
    "Your Nigeria-first morning news briefing — read aloud across politics, tech, business, markets, sport and the world.",
  applicationName: "Naija Brief",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Naija Brief",
  },
  icons: {
    icon: "/icons/icon-192.png",
    apple: "/icons/apple-icon-180.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#f3f7f1",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        {children}
      </body>
    </html>
  );
}
