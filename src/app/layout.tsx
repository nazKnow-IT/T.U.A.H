import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Sora } from "next/font/google";
import { FamilyProvider } from "@/components/FamilyProvider";
import { AppNav } from "@/components/ui";
import "./globals.css";

const sora = Sora({ variable: "--font-sora", subsets: ["latin"], weight: ["500", "600", "700", "800"] });
const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const jet = JetBrains_Mono({ variable: "--font-jet", subsets: ["latin"], weight: ["500"] });

export const metadata: Metadata = {
  title: "TUAH · Pembantu Suara Keluarga",
  description: "Pembantu suara keluarga berbahasa Melayu: tugasan, dapur, jadual dan peralatan rumah.",
  appleWebApp: { capable: true, title: "TUAH", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#0e050d",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ms" className={`${sora.variable} ${inter.variable} ${jet.variable} h-full antialiased`}>
      <body className="min-h-full">
        <FamilyProvider>
          {children}
          <AppNav />
        </FamilyProvider>
      </body>
    </html>
  );
}
