import type { Metadata } from "next";
import "./globals.css";
import TopNav from "@/components/layout/TopNav";
import SiteFooter from "@/components/layout/site-footer";
import { FeedbackProvider } from "@/features/feedback/FeedbackProvider";
import { Toaster } from "@/components/ui/sonner";
import { QueryProvider } from "@/web/providers/QueryProvider";
import { env } from "@/lib/env";
import { buildMetadata } from "@/web/seo";
import { GoogleAnalyticsScript } from "@/web/analytics/GoogleAnalyticsScript";
import { ThemeProvider } from "@/web/providers/ThemeProvider";
import { koBrawl, pretendard } from "./fonts";

export const metadata: Metadata = {
  metadataBase: new URL(env.NEXT_PUBLIC_SITE_URL),
  ...buildMetadata({
    title: "ImStarGG — 브롤스타즈 통계",
    description: "브롤스타즈 플레이어/클럽/브롤러/이벤트 통계와 랭킹.",
    path: "/",
  }),
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="ko"
      className={`${koBrawl.variable} ${pretendard.variable}`}
      suppressHydrationWarning
    >
      <body>
        <GoogleAnalyticsScript />
        <ThemeProvider>
          <QueryProvider>
            <FeedbackProvider>
              <div className="app">
                <TopNav />
                <div className="flex-1">{children}</div>
                <SiteFooter />
                <Toaster richColors position="top-center" />
              </div>
            </FeedbackProvider>
          </QueryProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
