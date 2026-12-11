import type { Metadata } from "next";
import "./globals.css";
import { FeedbackProvider } from "@/features/feedback/FeedbackProvider";
import { QueryProvider } from "@/web/providers/QueryProvider";
import { env } from "@/lib/env";
import { buildMetadata } from "@/web/seo";
import { GoogleAnalyticsScript } from "@/web/analytics/GoogleAnalyticsScript";
import { ThemeProvider } from "@/web/providers/ThemeProvider";
import { BottomTabBar } from "@/shell/BottomTabBar";
import { SiteFooter } from "@/shell/SiteFooter";
import { koBrawl, pretendard } from "./fonts";

export const metadata: Metadata = {
  metadataBase: new URL(env.NEXT_PUBLIC_SITE_URL),
  ...buildMetadata({
    title: "ImStarGG — 브롤스타즈 통계",
    description: "브롤스타즈 플레이어/클럽/브롤러/이벤트 통계와 랭킹.",
    path: "/",
  }),
  verification: {
    other: {
      "naver-site-verification": "4613f6bfa893f470dbe20973860fb727e73d2891",
    },
  },
};

/**
 * 루트 레이아웃: 하단 · 하단 탭 · 피드백 대화상자만 둔다. 사이트 헤더는 각 페이지가 보드의 모양으로 그린다
 * (설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 7절 '헤더의 자리'). 페이지는 헤더 + `main`(flex-1) 을 내고, 하단은 쪽 끝에 붙는다.
 */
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
              <div className="flex min-h-screen flex-col">
                <div className="flex flex-1 flex-col">{children}</div>
                <SiteFooter />
              </div>
              <BottomTabBar />
            </FeedbackProvider>
          </QueryProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
