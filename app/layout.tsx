import type { Metadata } from "next";
import Header from "@/components/Header";
import "./globals.css";

export const metadata: Metadata = {
  title: "Asset Vault",
  description: "Bibliotheek met Roblox-assets en game-concepten",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="nl">
      <body>
        <Header />
        {children}
      </body>
    </html>
  );
}
