import type { Metadata } from "next";
import { JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";
import { Navbar } from "@/components/layout/Navbar";

const jetbrains = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono" });

export const metadata: Metadata = {
  title: "HoodEx // Tokenized Stock DEX",
  description:
    "Trade tokenized US equities on Robinhood Chain. Spot swaps & perpetual futures with leverage, 24/7, non-custodial.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning className={jetbrains.variable}>
      <body suppressHydrationWarning>
        <Providers>
          <div className="blobs-container"></div>
          <div className="app-layer">
            <Navbar />
            <main>{children}</main>
          </div>
        </Providers>
      </body>
    </html>
  );
}
