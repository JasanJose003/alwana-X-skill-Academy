import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { Toaster } from "sonner";
import { AuthProvider } from "@/context/AuthContext";
import "./globals.css";

const appName = process.env.NEXT_PUBLIC_APP_NAME || "LearnVault";
export const metadata: Metadata = {
  title: { default: appName, template: `%s · ${appName}` },
  description: "Secure online video learning platform",
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: "#060a14", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`dark ${GeistSans.variable} ${GeistMono.variable}`}>
      <body className="min-h-screen font-sans">
        <AuthProvider>{children}</AuthProvider>
        <Toaster theme="dark" position="top-right" richColors closeButton />
      </body>
    </html>
  );
}
