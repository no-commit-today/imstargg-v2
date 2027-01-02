import path from "node:path";
import type { NextConfig } from "next";
import packageJson from "./package.json";

/**
 * E2E 테스트 시 prod CORS 정책을 우회하기 위해 Next.js 가 백엔드로의 프록시 역할을 한다.
 * `PROXY_API_TARGET` 이 설정되면 `/proxy-api/...` 가 해당 origin 으로 프록시된다.
 * 클라이언트는 same-origin (`http://localhost:3000/proxy-api/...`) 으로 요청하므로 CORS 가 발생하지 않는다.
 * prod 빌드에서는 환경변수 미설정 → rewrite 비활성.
 */
const PROXY_API_TARGET = process.env.PROXY_API_TARGET;

/**
 * 요청 때 그리고 CDN 에만 두는 주소(이슈 #238): 홈 · 목록 · 랭킹 · 사이트맵. 빌드 때 만들어 두면 Amplify 의 새 인스턴스가 그 HTML 부터 다시 내보내
 * 마지막 빌드만큼 낡은 값이 나간다(인스턴스마다 Next 캐시가 따로다, 2026-12-23 측정). 그래서 쪽은 `dynamic = "force-dynamic"`,
 * 로더의 fetch 는 `no-store` 로 두고 나이는 여기의 CDN 시간만으로 정한다. 셋은 tests/integration/request-time-routes.test.ts 가 함께 지킨다.
 */
const CDN_ONLY_SOURCES = [
  "/",
  "/brawlers",
  "/events",
  "/rankings",
  "/rankings/clubs",
  "/rankings/brawlers",
  "/sitemap.xml",
];

/** 60초는 그대로, 그 뒤 60초는 앞 값을 내보내며 뒤에서 다시 받는다: 값의 나이가 길어야 약 2분이다. */
const CDN_CACHE_CONTROL = "s-maxage=60, stale-while-revalidate=60";

const nextConfig: NextConfig = {
  // 모바일 앱과 함께 읽는 코드(../shared)는 이 폴더 밖에 있고 설치한 것이 없다. 함께 변환하고, 거기서 부르는 패키지는 웹의 것에서만 찾는다.
  // 위 폴더에서 찾게 두면 폴더를 나누기 전에 설치한 imstargg-frontend/node_modules 가 남은 곳에서 낡은 사본이 섞인다.
  experimental: { externalDir: true },
  webpack(config) {
    config.module.rules.push({
      include: path.join(__dirname, "../shared"),
      resolve: { modules: [path.join(__dirname, "node_modules")] },
    });
    return config;
  },
  env: {
    NEXT_PUBLIC_APP_VERSION: packageJson.version,
  },
  /**
   * ISR 응답(브롤러 · 이벤트 상세)의 낡은 판 허용 시간(초). 기본 1년이면 `stale-while-revalidate=31535940` 이 붙어 CDN 이 하루 넘은 판을 내보낼 수 있다
   * (2026-12-11 SEO 감사: /events 가 age 약 24시간으로 나갔다). 1시간으로 줄여 그보다 오래된 판은 원본에 다시 묻게 한다.
   * CDN 이 가진 판의 나이만 줄인다: 원본(인스턴스)이 옛 HTML 을 내보내는 것은 막지 못한다.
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
  async headers() {
    return CDN_ONLY_SOURCES.map((source) => ({
      source,
      headers: [{ key: "Cache-Control", value: CDN_CACHE_CONTROL }],
    }));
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
