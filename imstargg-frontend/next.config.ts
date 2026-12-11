import type { NextConfig } from "next";
import packageJson from "./package.json";

/**
 * E2E 테스트 시 prod CORS 정책을 우회하기 위해 Next.js 가 백엔드로의 프록시 역할을 한다.
 * `PROXY_API_TARGET` 이 설정되면 `/proxy-api/...` 가 해당 origin 으로 프록시된다.
 * 클라이언트는 same-origin (`http://localhost:3000/proxy-api/...`) 으로 요청하므로 CORS 가 발생하지 않는다.
 * prod 빌드에서는 환경변수 미설정 → rewrite 비활성.
 */
const PROXY_API_TARGET = process.env.PROXY_API_TARGET;

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_APP_VERSION: packageJson.version,
  },
  /**
   * ISR 응답의 낡은 판 허용 시간(초). 기본 1년이면 `stale-while-revalidate=31535940` 이 붙어 CDN 이 하루 넘은 판을 내보낼 수 있다
   * (2026-12-11 SEO 감사: /events 가 age 약 24시간으로 나갔다). 1시간으로 줄여 그보다 오래된 판은 원본에 다시 묻게 한다.
   * 효과는 가설이다 — 몇 시간 방문 없이 둔 뒤 /events 응답의 age 로 확인한다.
   */
  expireTime: 3600,
  /**
   * 옛 주소는 영구(308)로 넘긴다(설계 8절 · 13절. 2026-12-08 운영에서 임시 넘기기를 확인하고 바꿨다). 쿼리는 Next 가 그대로 넘긴다
   * (`/players/search?q=x` → `/search?q=x`). 정확히 그 주소만이라 `/players/[tag]` · `/clubs/[tag]` 는 그대로다.
   */
  async redirects() {
    return [
      { source: "/players", destination: "/rankings", permanent: true },
      { source: "/clubs", destination: "/rankings/clubs", permanent: true },
      { source: "/players/search", destination: "/search", permanent: true },
      { source: "/clubs/search", destination: "/search", permanent: true },
    ];
  },
  async rewrites() {
    if (!PROXY_API_TARGET) return [];
    return [
      {
        source: "/proxy-api/:path*",
        destination: `${PROXY_API_TARGET}/:path*`,
      },
    ];
  },
};

export default nextConfig;
