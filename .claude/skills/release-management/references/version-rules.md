# Version Rules

이 모노레포의 버전 규칙. 스킬과 스크립트 모두 이 규칙을 따른다.

## 형식

각 앱은 SemVer 2.0 의 `MAJOR.MINOR.PATCH` 또는 SNAPSHOT 형태:

- `0.1.0` — finalized (운영 배포 가능 상태)
- `0.1.0-SNAPSHOT` — develop 단계 (다음 main PR 에서 finalize 될 후보. mobile 은 예외, [모바일 앱](#모바일-앱))

## SNAPSHOT bump 매트릭스

| 현재 상태 | 요청된 bump | 결과 | 비고 |
|---|---|---|---|
| `X.Y.Z` (finalized) | patch | `X.Y.(Z+1)-SNAPSHOT` | 첫 작업 시 SNAPSHOT 으로 진입 |
| `X.Y.Z` (finalized) | minor | `X.(Y+1).0-SNAPSHOT` | |
| `X.Y.Z` (finalized) | major | `(X+1).0.0-SNAPSHOT` | |
| `X.Y.Z-SNAPSHOT` (patch kind) | patch | **변경 없음** | 같은 종류 누적 |
| `X.Y.Z-SNAPSHOT` (patch kind) | minor | `X.(Y+1).0-SNAPSHOT` | 격상 |
| `X.Y.Z-SNAPSHOT` (patch kind) | major | `(X+1).0.0-SNAPSHOT` | 격상 |
| `X.Y.0-SNAPSHOT` (minor kind) | patch | **변경 없음** | 더 작은 종류 무시 |
| `X.Y.0-SNAPSHOT` (minor kind) | minor | **변경 없음** | 같은 종류 |
| `X.Y.0-SNAPSHOT` (minor kind) | major | `(X+1).0.0-SNAPSHOT` | 격상 |
| `X.0.0-SNAPSHOT` (major kind) | 어느 것 | **변경 없음** | 이미 최대 |

### "Snapshot kind" 추론

스크립트는 SNAPSHOT 의 종류를 다음 규칙으로 추론한다 (이전 finalized 버전을 모를 때):

- `X.0.0-SNAPSHOT` → major kind
- `X.Y.0-SNAPSHOT` (Y > 0) → minor kind
- `X.Y.Z-SNAPSHOT` (Z > 0) → patch kind

이 휴리스틱은 대부분 정확하지만 완벽하진 않다. 더 정밀하게 하려면 `bump_version.py` 의 `--prev` 옵션으로 직전 finalized 버전을 명시하면 된다.

## Bump 종류 판단 가이드 (Claude 가 diff 보고 결정)

| 종류 | 신호 (변경 내용) | 예시 |
|---|---|---|
| **patch** | 버그 수정, 내부 리팩토링, 문서, 테스트 추가, dependency patch up | "fix: 갱신 polling race condition", 변수명 변경, JSDoc 추가 |
| **minor** | 새 기능 추가, 호환 유지된 변경, public API 추가, config 옵션 추가 | 새 엔드포인트 추가, 새 옵션 prop 추가, 새 페이지 |
| **major** | breaking change | API 응답 형식 변경, env 필수 추가, DB 스키마 forward-only, 메서드 시그니처 변경, default 동작 변경, 컴포넌트 prop 제거 |

### 판단 원칙

- **의심스러우면 작은 쪽으로** (patch). 격상은 나중에 또 가능.
- **breaking 의심되면 사용자 명시 confirm**. 무인 모드라도 강제 검수.
- **0.x.y 는 SemVer spec 상 minor 도 breaking 가능**하지만, 운영 안정성을 위해 같은 규칙 적용.
- **여러 종류 변경이 한 PR 에 섞이면 가장 큰 종류로** (예: patch fix + minor 새 기능 → minor).

## 라이브러리 / 공통 모듈 변경

`imstargg-backend/{infrastructure,support,client,core/core-enum}/` 의 변경은 의존하는 모든 bootable backend 앱에 같은 종류로 bump 적용:

- 영향 받는 앱: core-api, core-batch, core-worker
- core-admin 은 관리 대상 외이므로 영향 받아도 무시

## 웹과 모바일 앱이 함께 쓰는 코드

`imstargg-frontend/shared/src/` 는 웹(frontend)과 모바일 앱이 함께 읽고, 웹의 `web/public/assets/` 는 모바일 앱에도 들어간다. 바뀌면 frontend 와 mobile 둘 다 같은 종류로 bump 한다. 경로는 `scripts/_config.py` 의 `DIRECT_PATH_MAP` 이다.

- `shared` 의 테스트 파일(`*.test.ts`, `*.test.tsx`)과 `shared/tests/` 만 바뀌었으면 frontend 만 bump 한다.

## 모바일 앱

- mobile 은 Play 에 올리는 릴리즈에서만 SNAPSHOT 을 뗀다. 올리지 않는 릴리즈에서는 `main` 에도 SNAPSHOT 으로 남는다.
- 버전을 정할 때 'Play 에 올린다' 는 정식 출시를 말한다. 내부 · 비공개 테스트에는 SNAPSHOT 인 채로 `versionCode` 만 올려 보내고, 정식으로 옮기는 릴리즈에서 뗀다. 테스트를 통과한 AAB 를 그대로 옮기고 다시 만들지 않는다. 앱과 스토어에는 처음부터 `-SNAPSHOT` 없이 보인다(`imstargg-frontend/mobile/app.config.js` 가 뗀다). 올리는 차례는 [스토어에 올리기](../../../../imstargg-frontend/mobile/docs/store.md)에 있다.
- 처음 출시하기 전까지는 `1.0.0-SNAPSHOT` 이다. major kind 라 어떤 bump 도 바꾸지 않는다.
- 노트의 버전 표에는 남겨 둔 버전 뒤에 까닭을 붙여 `1.0.0-SNAPSHOT (출시 전)` 으로 적는다(첫 출시 뒤에는 `1.1.0-SNAPSHOT (스토어에 올리지 않음)`).
- SNAPSHOT 으로 남은 앱이 mobile 뿐이고 이번에 Play 에 올리지 않으면 릴리즈 노트를 만들지 않는다. mobile 만 Play 에 올리는 릴리즈에서는 노트를 만든다.
- hotfix 에서는 mobile 의 bump · finalize 를 건너뛴다.
- 스토어가 요구하는 정수 버전은 `imstargg-frontend/mobile/app.json` 의 `android.versionCode` 다. AAB 를 올릴 때마다 만들기 전에 하나씩 올려 커밋한다(첫 업로드는 1). 노트에는 `1.1.0 (versionCode 4)` 로 적는다.

### 더는 쓸 수 없는 버전

앱은 켤 때와 돌아올 때 웹의 `imstargg-frontend/web/public/mobile/minimum-version.json` 을 읽는다. 적힌 것보다 낮은 버전에는 업데이트 안내만 보인다. 옛 버전이 더는 돌지 않을 때만 값을 올린다.

1. 새 버전을 Play 에 올린다.
2. 모든 사용자가 받을 수 있는지 확인한다. 단계적 출시면 100% 가 된 뒤다.
3. 파일의 값을 새 버전으로 고쳐 웹을 배포한다.

- 차례가 바뀌면 받을 것이 없는 안내에 갇힌다. 값은 기기마다 따로이므로 올린 스토어의 것만 고친다.
- 파일의 모양은 `{ "android": "1.0.0", "ios": "1.0.0" }` 이다. 출시한 옛 버전이 계속 읽으므로 두 이름을 바꾸거나 지우지 않는다. 다른 칸을 더하는 것은 된다.
- 값은 숫자 셋이다. SNAPSHOT 이나 다른 모양을 적으면 아무도 막지 않는다.
- 파일만 바뀌면 frontend 만 bump 한다.

## 무시되는 변경

다음은 bump 대상이 아님:

- `imstargg-backend/core/core-admin/**`
- `imstargg-admin-frontend/**`
- `docs/**`
- `.github/**`
- root 설정 (`.gitignore`, `README.md` at root, etc.)
- `.claude/**` (스킬 자체 변경 등)

## CalVer 결정 (묶음 릴리즈 노트)

- 형식: `YYYY.MM.N` (예: `2026.05.0`, `2026.05.1`)
- N 은 같은 달의 0-based 카운터
- 결정 방법: `ls docs/release/<YYYY>.<MM>.*.md` 의 최대값 + 1
