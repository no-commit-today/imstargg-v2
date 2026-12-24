<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# imstargg-admin-frontend

core-admin 백엔드의 관리자 프론트엔드. Next.js App Router 이지만 **전 페이지 클라이언트 컴포넌트**(`"use client"`) — RSC·TanStack Query 미사용. 사용자 프론트(imstargg-frontend)와 스택·컨벤션이 다르므로 패턴을 서로 복사하지 말 것.

## 명령어

```bash
pnpm dev              # 개발 서버 (core-admin 백엔드 필요: localhost:8080)
pnpm build            # 프로덕션 빌드
pnpm lint
```

테스트 프레임워크 없음 — 검증은 `pnpm lint && pnpm exec tsc --noEmit && pnpm build`(core-admin 없이도 빌드된다). CI(pr-test.yml)는 타입과 린트만 보므로 빌드는 로컬에서 확인한다. 버전 관리(`/release`)·Deploy 워크플로 대상 아님.

## 구조

- `app/` — 라우트: brawlers, gears, events, event-modes, maintenances, patches, news-articles, api-specs, feedbacks. 사이드바는 `app/layout.tsx` 가 `AdminShell`(`app/admin-layout.tsx`)로 한 번 감싼다. 페이지에서 다시 감싸지 않는다(`AdminLayout` 은 공식 뉴스 두 화면이 operation 으로 옮겨질 때까지 남긴 통과용)
- `lib/api.ts` — 모든 백엔드 호출이 거치는 `request<T>()`, 실패 이유를 담는 `ApiError`·`failureMessage`, 옛 자원의 호출 함수. base URL: `NEXT_PUBLIC_API_URL`(기본 `http://localhost:8080`) — 사용자 프론트의 `NEXT_PUBLIC_API_BASE_URL` 과 이름이 다름
- `lib/api/<도메인>/` — 새 자원의 호출 함수(`brawlstars/`, `operation/`). 새 API 는 여기에 둔다
- `lib/types.ts` — API 응답 타입. 다국어 필드는 `Record<Language, string>` (`KOREAN | ENGLISH`). 백엔드 enum 은 `as const` 값 목록 + 유니온(값은 core-enum 과 같아야 한다)
- `lib/format.ts` — 시각 표시(`formatKst`, KST 고정)
- `hooks/use-load.ts` — 화면의 불러오기
- `components/ui/` — shadcn. 이미지 공용 컴포넌트는 `components/` 의 `ImageUploadField` / `ImageThumbnail` / `PendingImageInput`, 불러오기 실패는 `LoadFailed`
- 인증 없음 (로그인·미들웨어 없음)

## 패턴

- 데이터 로드: `useLoad(load)` → `{ data, failed, reload }`. `load` 는 모듈의 API 함수를 그대로 넘기거나 `useCallback` 으로 고정한다. `failed` 면 `LoadFailed`, `data` 가 없으면 로딩 중, 편집 화면은 못 찾으면 '찾을 수 없습니다'
- 편집 화면의 입력: 카드마다 작은 컴포넌트로 떼어 처음 받은 값으로 `useState` 를 채운다(`key` 는 대상 id). 저장 뒤 `reload` 해도 다른 카드의 저장하지 않은 입력이 남는다
- 뮤테이션: 핸들러에서 API 직접 호출 → 성공 시 `toast.success` + `reload`, 실패 시 `toast.error(failureMessage(e, "…"))` (sonner). core-admin 의 problem details `detail` 이 문구 뒤에 붙는다
- 등록 뒤 이미지 올리기가 실패하면 성공 토스트를 띄우지 않는다
- 이름: 운영자가 새로 넣는 호출은 `register…`, 언어별 이름 묶음은 `messages`, 파일 보내기는 `upload…Image` (용어 사전)
- 폼: react-hook-form 미사용 — 제어 컴포넌트 + 핸들러에서 수동 검증
- 이미지 업로드: `FormData` 사용 (`request()` 가 Content-Type 헤더 자동 제거)
- `useSearchParams()` 사용 시 Suspense 래퍼 필수 (예: feedbacks 페이지)
- eslint `react-hooks/set-state-in-effect` 주의: useEffect 안에서 prop 파생 setState 금지 → `useMemo` 파생 + cleanup 전용 effect (object URL 등)
