# AGENTS.md

This file provides guidance to coding agents working with code in this repository.

## 프로젝트 개요

브롤스타즈 게임 통계 서비스. 모노레포 구조.

## 도메인 지식 (브롤스타즈)

- **브롤러**: 약 100개 존재하는 플레이어블 캐릭터
- **전투 유형**:
  - 결과형(승/패/무): 주로 3v3, 1v1/2v2/5v5도 존재
  - 순위형(1위~N위): 개인전(1명×10팀), 듀오(2명×5팀), 트리오(3명×4팀)
- **이벤트**: 전투 맵. 총 약 100개 맵 중 로테이션으로 약 10개 활성화 (활성화 시간은 맵마다 상이, 브롤패스 시즌에 따라 변경)
  - 새로운 이벤트가 시즌별로 추가
- **경쟁전(Ranked)**: 약 20개 맵, 경쟁전 시즌마다 변경 가능

## 모노레포 구조

```
imstargg-v2/
├── imstargg-backend/           # Spring Boot + Kotlin 백엔드
│   └── core/
│       ├── core-api            # 사용자용 REST API (프론트엔드: imstargg-frontend 의 web, mobile)
│       ├── core-admin          # 관리자용 REST API (프론트엔드: imstargg-admin-frontend)
│       ├── core-worker         # 백그라운드 워커 (배틀/플레이어 동기화 등)
│       └── core-batch          # 배치 작업 (스케줄링/집계 등)
├── imstargg-frontend/          # core-api 클라이언트. 설치는 web 과 mobile 이 각자 한다
│   ├── web/                    # Next.js + TypeScript — 웹
│   ├── mobile/                 # Expo(React Native) + TypeScript — 모바일 앱
│   └── shared/                 # 웹과 모바일 앱이 함께 읽는 데이터 · 계산 코드와 시험 데이터
├── imstargg-admin-frontend/    # Next.js + TypeScript — core-admin 클라이언트
└── imstargg-tools/            # 에이전트용 도구 모음
```

**API 변경 시 동기화**: 백엔드 API 스펙(요청/응답 DTO, 경로, 상태코드 등)이 변경되면 대응되는 프론트엔드에 반드시 반영

- `core-api` 변경 → `imstargg-frontend` 의 `shared`(요청 · 응답 · 계산)와 `web`, `mobile`(화면)
- `core-admin` 변경 → `imstargg-admin-frontend`

## GitHub 이슈

**한 목적에 이슈 하나**를 쓴다. 새 기능·기능 개선, 버그 수정, 주요 리팩터링은 구현 전에 이슈를 찾거나 만든다. 여러 PR·릴리즈로 나뉘거나 후속 확인이 남는 작업은 반드시 추적한다.

- 독립된 PR 하나로 끝나는 사소한 수정(문구·스타일·문서·의존성 등)과 정기 릴리즈 자체는 이슈를 생략할 수 있다. 작업이 커지면 그때 연결한다. 단순 질문·검토만으로는 발행하지 않는다.
- 사용자가 준 번호와 열린 이슈를 먼저 확인한다. 병렬 작업은 주 담당 에이전트만 이슈를 만들고 갱신하며, 다른 에이전트에게 번호를 공유한다. GitHub 쓰기가 허용되지 않으면 초안으로 진행하고 미발행 사실을 알린다.
- [공통 템플릿](.github/ISSUE_TEMPLATE/work.md)에 왜 필요한지와 확인 가능한 완료 조건을 적는다. 경계가 모호하면 제외할 일도 적는다. 기본 완료 시점은 `main` 반영이다. `develop` 병합으로 충분하거나 운영 확인까지 필요하면 완료 조건에 명시한다.
- 이슈 유형은 목적에 따라 `Feature`(기능·개선), `Bug`(기대 동작 복구), `Task`(리팩터링·조사·운영 등) 중 하나를 고른다. CLI에서는 `gh issue create --type`으로 지정한다. 유형을 라벨로 중복 표시하지 않는다. 필수 라벨은 없다.
- PR 본문에 이슈별로 `Refs #201`처럼 한 줄씩 적고 변경·검증 결과와 남은 일을 기록한다. PR 목록은 따로 관리하지 않는다. 주 담당자는 병합·검증 후 확인된 항목만 체크한다. 논의는 댓글에, 중요한 결정은 ADR에 남기고 이슈에서 연결한다.
- 커밋과 `develop` 대상 PR에는 종료 키워드를 쓰지 않는다. 모든 조건을 충족시키는 마지막 `main` 대상 PR 본문에만 `Closes #201`을 쓴다. 부분 반영·운영 확인 대기는 `Refs`로 남긴다. 완료 시점이 `develop` 병합이나 운영 확인이면 주 담당자가 해당 시점에 근거를 남기고 수동 종료한다. [릴리즈별 판단 절차](.claude/skills/release-management/references/workflow.md#이슈-확인)를 따른다.

## Git 전략

`release` 브랜치 없는 Git Flow. `main`(운영) · `develop`(통합 개발) 2개 상시 브랜치.

| 브랜치 | 역할 | 갱신 방식 |
|---|---|---|
| `main` | 운영 배포 대상. finalized 버전(SemVer). 모바일 앱은 Play 에 올리는 릴리즈에서만 확정하므로 SNAPSHOT 으로 남을 수 있다 | `develop` → `main` PR 병합 + 배포 봇 이미지 태그 커밋 |
| `develop` | 통합 개발 브랜치. SNAPSHOT 버전 | 기능 브랜치 PR 병합 (+ 필요 시 `main` backmerge) |
| `feature/<번호>-<slug>` | 기능 개발 | `develop`에서 분기 → `develop`로 PR |
| `hotfix/<번호>-<slug>` | 운영 긴급 수정 | `main`에서 분기 → `main` 반영 후 `develop` backmerge |

- **명명**. 새 작업 브랜치는 `{type}/{issue_number}-{slug}`로 짓는다. 접두사는 변경 성격에 따라 `feature/`, `fix/`, `refactor/`, `docs/`, `chore/`, `hotfix/` 중 고른다. 이슈 번호는 `#` 없이, 설명은 kebab-case로 쓴다. 같은 이슈에 `feature/201-ban-rate`, `chore/201-ban-cronjob`, `feature/201-ban-rate-screen`처럼 여러 브랜치를 쓸 수 있다.
- 이슈를 생략하거나 번호를 아직 받지 못하면 `{type}/{slug}`를 쓴다. 이미 공유한 브랜치·PR은 이름을 바꾸거나 다시 열지 않고 PR 본문에 번호를 추가한다.

**흐름**: `develop`에서 기능 브랜치 분기 → 작업 → `develop`로 PR(`pr-test.yml` 이 변경 영역만 검사한다: backend 는 ktlint·테스트, frontend 는 타입·린트·knip·테스트, admin-frontend 는 타입·린트, mobile 은 디자인 값·글꼴·그림이 원본과 같은지와 타입·린트·knip·테스트·번들·라이선스 목록·안드로이드 프리빌드, tools 는 테스트. 두 웹 프런트의 빌드는 CI 에 없다) → 배포 준비되면 `develop` → `main` PR → 병합 후 `Deploy` 워크플로로 백엔드 앱(core-api/worker/batch) 수동 배포.

**커밋·버전**: 커밋은 Conventional Commits(`feat:` `fix:` `refactor:` `docs:` `chore:` `ci:`, scope 예 `ci(deploy):`). 버전은 앱별 독립 SemVer(`develop`=SNAPSHOT, `main`=finalized, 모바일 앱은 Play 에 올릴 때만 finalized) — bump·main PR 준비·hotfix·릴리즈 노트는 `/release` 스킬로 자동화(`.claude/skills/release-management/`). core-admin·admin-frontend 는 버전 관리 대상 외.

## 하위 AGENTS.md 참조

- `imstargg-backend/AGENTS.md` - 백엔드 빌드, 테스트, 아키텍처
- `imstargg-frontend/web/AGENTS.md` - 웹 개발 가이드
- `imstargg-frontend/mobile/AGENTS.md` - 모바일 앱 개발 가이드
- `imstargg-frontend/shared/AGENTS.md` - 웹과 모바일 앱이 함께 읽는 코드의 규칙
- `imstargg-admin-frontend/AGENTS.md` - 관리자 프론트엔드 개발 가이드
- `imstargg-tools/AGENTS.md` - 에이전트용 도구 사용 지침

## 용어 사전·도메인 정의

- 용어 사전: docs/superglossary/glossary.md (이름을 짓기 전에 관련 용어를 검색해 따른다. 설계·계획 문서에 새 이름을 적었으면 사용자에게 보이기 전에 superglossary의 check 스킬로 대조한다. 사전에 없는 일반 단어는 그대로 쓰고, 고유한 뜻이 있거나 다른 표기·다른 뜻과 구분하거나 줄임말을 정해야 하는 단어만 superglossary의 glossary 스킬로 추가한다)
- 도메인 정의: docs/superdomain/DOMAIN.md (도메인의 역할·관계를 바꾸는 작업 전에 읽는다. 설계 문서의 승인을 청하기 전에 superdomain의 domain 스킬로 대조하고, 바뀌는 규칙과 관계를 승인을 청하는 메시지에 적는다. 고칠 때도 domain 스킬로 고친다)
- 결정 기록: docs/superdomain/adr/ (정해진 구조·정책을 바꾸는 제안을 하거나 받으면 먼저 `grep -rnE '^# |^## [0-9]' docs/superdomain/adr/`로 결정 제목을 훑어 관련 기록을 읽는다. 비싸거나 중요한 결정은 superdomain의 adr 스킬로 기록한다. 설계 문서를 승인받을 때 함께 확인받고, 설계 문서가 없거나 그 뒤에 정한 것은 작업을 마칠 때 제안한다. 기록에는 결정마다 정한 사람·이유·버린 안·비용을 적고, 결정이 아닌 코드 이름과 절차는 적지 않는다)
