import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import { THEME_INIT_SCRIPT } from "@/lib/theme";
import { InitialSplash } from "@/components/layout/initial-splash";
import { RouteLoadingIndicator } from "@/components/layout/route-loading-indicator";
import { Toaster } from "@/components/ui/toast";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "RailWay BD", template: "%s | RailWay BD" },
  description: "Bangladesh railway booking and administration platform.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {/* Applies the stored/system theme before the page paints. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <noscript>
          <style>{`#rw-initial-splash{display:none !important}`}</style>
        </noscript>
        <script dangerouslySetInnerHTML={{ __html: "window.__rwSplashStart=Date.now();" }} />
        <InitialSplash />
        {/* Safety net: never block the page if hydration fails after resources load. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "window.addEventListener('load',function(){var e=document.getElementById('rw-initial-splash');if(!e)return;var d=Math.max(0,600-(Date.now()-(window.__rwSplashStart||Date.now())));setTimeout(function(){var el=document.getElementById('rw-initial-splash');if(el) el.style.display='none';},d);},{once:true});",
          }}
        />
        <Suspense fallback={null}>
          <RouteLoadingIndicator />
        </Suspense>
        {children}
        <Toaster />
      </body>
    </html>
  );
}
