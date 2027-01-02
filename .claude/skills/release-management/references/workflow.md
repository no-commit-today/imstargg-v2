# Workflow Details

각 모드의 자세한 단계와 엣지 케이스 처리.

## 이슈 확인

[저장소 규칙](../../../../AGENTS.md#github-이슈)에 따라 PR을 준비할 때 적용한다. 버전 변경이 없어도 PR과 이슈를 확인한다. 이슈가 없는 작은 수정이나 정기 릴리즈 자체에 번호를 새로 붙이지 않는다.

1. **관련 이슈 찾기**. `develop` 대상 PR은 작업 이슈마다 본문에 `Refs #201`처럼 한 줄씩 적는다. 변경·검증 결과와 남은 일을 적고, 커밋과 PR 제목에는 종료 키워드를 넣지 않는다.
2. **main 반영 범위 확인**. 릴리즈는 최신 `origin/main..HEAD`에서 이번에 포함할 PR을 찾고, hotfix 등 직접 PR은 해당 변경을 확인한다. `gh pr view <PR번호> --json body,headRefName,baseRefName`으로 본문의 참조와 브랜치 번호를 대조한다. 일반적인 `#번호`는 PR 번호일 수도 있다. 번호를 중복 제거하고 `gh issue view <이슈번호> --json state,body,comments`로 같은 저장소의 열린 이슈인지 확인한다.
3. **완료 조건 대조**. 이전 릴리즈와 `main`에 따로 들어간 변경도 포함해 이슈의 각 조건을 실제 PR·테스트·운영 기록과 대조한다. 체크 표시나 브랜치 이름만으로 닫지 않는다. 이슈마다 관련 PR과 종료 근거 또는 남은 일 한 줄을 검수안에 넣는다. 여러 단계면 이번에 반영해도 되는 범위인지도 확인한다.
4. **PR 본문 작성**. 아래 기준으로 이슈당 한 줄을 쓴다. 동일 이슈에 두 표현을 함께 쓰지 않는다. 조회 실패·번호 불일치·근거 부족은 검수안에 알리고 종료를 보류한다. 이미 닫힌 이슈는 종료 대상에서 뺀다.

| 상황 | 처리 |
|---|---|
| 이번 `main` 병합으로 모든 조건 충족 | 마지막 PR 본문에만 `Closes #201`. 릴리즈·hotfix·배포 설정 PR 모두 동일하다. |
| 일부만 반영하거나 추가 PR이 필요 | `Refs #201`과 남은 일. 다음 PR에서도 같은 번호를 참조한다. |
| 배포·마이그레이션·기능 활성화·첫 실행 확인이 완료 조건에 포함 | `Refs #201`. 배포 담당자가 결과를 릴리즈 기록에 남기고 주 담당자가 근거를 연결해 수동 종료한다. |
| `develop` 병합으로 충분하다고 명시한 문서·도구 등 | `Refs #201`. 주 담당자가 병합과 검증 결과를 확인한 뒤 수동 종료한다. |

예를 들어 밴률 집계 → CronJob → 화면까지 한 이슈라면 앞 두 PR이 각각 `main`에 들어가도 참조만 한다. 화면까지 담은 최종 릴리즈 PR에서 종료한다. 운영 확인이 조건이면 그때도 열어 둔다.

**조기 종료 방지**. `develop` 대상 PR 본문의 종료 키워드는 GitHub가 무시하지만 커밋에 남으면 `main` 반영 때 작동할 수 있다.

- `main` PR을 병합하기 전 `gh pr view <PR번호> --json closingIssuesReferences`로 GitHub의 종료 대상과 검수안을 대조한다.
- `git log origin/main..HEAD --format=%B`에서 `close`, `fix`, `resolve`와 활용형 뒤의 이슈 참조도 확인한다. 의도하지 않은 종료가 예상되면 병합 전에 알린다. 공유 이력을 임의로 고치지 않는다.

**병합 후**. 병합까지 맡았다면 종료 대상의 실제 상태를 확인한다. 자동 종료가 안 됐거나 수동 확인이 남으면 담당자와 다음 확인 사항을 알린다. 권한이 없는 이슈 갱신·종료는 초안으로 남긴다. `--auto`도 이 원칙을 따른다.

---

## bump 모드

### 트리거 컨텍스트

- 현재 브랜치가 develop 대상 작업 브랜치 또는 develop
- 사용자가 작업 마무리 신호 ("PR 만들자", "커밋해줘", "버전 올려줘", "작업 끝났어") 를 보냈거나
- 명시 호출 (`/release bump`)

### 단계

1. **변경 감지**
   ```bash
   python3 scripts/detect_changed_apps.py
   ```
   결과 JSON 의 `apps` 배열이 영향 받는 앱.

   base 는 기본 `origin/main` — 로컬 `main` 은 워크트리나 오래된 체크아웃에서 뒤처지기 쉽고, diff 를 merge-base 에서 뜨기 때문에 낡은 base 는 develop 에 쌓인 변경 전체를 "내 변경"으로 잡는다. 결과의 `base_resolved` 가 `false` 면 그 ref 를 못 찾아 커밋된 변경이 통째로 빠진 것이므로, `git fetch origin main` 후 다시 돌린다.

   손대지 않은 앱이 `apps` 에 섞여 있으면 `git diff --name-only origin/develop..HEAD` 로 실제 변경 범위를 교차 확인한다.

2. **변경 없으면 즉시 종료** — `apps` 가 비어있으면 "변경된 앱 없음" 한 줄 알림 후 끝.

3. **현재 버전 조회**
   ```bash
   python3 scripts/current_versions.py
   ```

4. **각 앱별 bump 종류 판단** (Claude 가 git diff 의 코드 변경 내용을 보고 결정)
   - 가이드: [version-rules.md](version-rules.md) 의 "Bump 종류 판단 가이드"
   - breaking change 의심되면 사용자에게 명시 확인 (무인 모드라도)

5. **각 앱별 dry-run 으로 결과 미리보기**
   ```bash
   python3 scripts/bump_version.py <app> <kind> --dry-run
   ```
   결과의 `changed: false` 인 앱은 변경 없음 (이미 같거나 큰 종류 SNAPSHOT).

6. **검수** (default)
   - 변경될 앱들의 `current → new` 표를 사용자에게 표시
   - 변경 없는 앱은 표에서 제외
   - 사용자에게 승인 받기 (선택지: "적용", "수정", "취소")

7. **승인되면 실제 적용**
   ```bash
   python3 scripts/bump_version.py <app> <kind>   # without --dry-run
   ```

8. **git stage 까지가 default**. commit 은 사용자가 명시 요청 시.

### 무인 모드 (--auto)

- 단계 6 의 검수 생략, 즉시 적용
- 단, breaking 종류가 하나라도 있으면 무인 무시하고 검수 강제

---

## prepare 모드

### 트리거 컨텍스트

- 현재 브랜치가 develop (또는 main 으로 PR 준비 중)
- 사용자가 "main 으로 올리자", "릴리즈 준비", "main PR 만들자" 같은 신호
- 명시 호출 (`/release prepare`)

### 단계

1. **현재 버전 조회**
   ```bash
   python3 scripts/current_versions.py
   ```
   각 앱이 SNAPSHOT 인지 finalized 인지 확인. SNAPSHOT 앱들이 finalize 대상. 단 mobile 은 이번 릴리즈에서 Play 에 올릴 때만 대상이다([모바일 앱](version-rules.md#모바일-앱)).

2. **finalize 대상이 없으면**(mobile 만 SNAPSHOT 으로 남은 때도 같다) [이슈 확인](#이슈-확인)을 거쳐 미반영 변경과 관련 이슈가 있으면 보고하고 종료한다. 버전·노트·인덱스를 새로 만들지 않는다.

3. **develop → main 의 변경 history 수집**
   ```bash
   git log origin/main..HEAD --pretty=format:"%h %s"
   ```
   머지 커밋, PR 번호, conventional commits 가 있으면 활용. [이슈 확인](#이슈-확인)에 따라 종료 후보와 보류할 이슈를 구분한다.

4. **변경 사항 정리** (Claude 가 자연어 작성)
   - 앱별로 그룹화
   - 한 줄씩 사용자 친화적 문구로
   - PR 번호가 있으면 끝에 `(#123)` 형태로 인용

5. **CalVer 결정**
   ```bash
   ls docs/release/$(date +%Y.%m).*.md 2>/dev/null
   ```
   최대값 + 1 = 다음 N. 결과: `<YYYY>.<MM>.<N>`.

6. **검수** (default)
   - 결정된 CalVer
   - 각 앱의 `current(SNAPSHOT) → new(finalized)` 표
   - 변경 사항 초안 (markdown)
   - 관련 이슈별 종료 근거 또는 남은 일과 PR 본문 초안
   - Breaking Changes / 마이그레이션 / 롤백 주의 — Claude 가 추측해서 채움 (없으면 "없음")
   - 사용자에게 검수 요청 → 노트 본문 수정 가능

7. **승인되면 실행**
   - finalize 대상인 앱마다:
     ```bash
     python3 scripts/finalize_version.py <app>
     ```
   - 노트 파일 생성:
     ```bash
     python3 scripts/new_release_note.py <calver> --apps '<JSON>' --changed '<JSON>'
     ```
     생성된 노트의 빈 칸 (변경 사항 본문, Breaking Changes 등) 을 채움.
   - `docs/release/README.md` 의 인덱스에 한 줄 추가 ("## 인덱스" 섹션 아래 최상단에).

8. **git stage 까지가 default**. commit + PR 생성은 사용자 명시 요청 시.

---

## hotfix 모드

### 트리거 컨텍스트

- 현재 브랜치가 main (또는 hotfix 브랜치)
- 사용자가 "hotfix", "긴급 패치", "운영 버그 수정" 같은 신호
- 명시 호출 (`/release hotfix`)

### 단계

1. **사용자 확인**: main 기준 긴급 수정인지 확인한다. develop 작업이라면 bump 모드로 가야 함. [이슈 확인](#이슈-확인)은 hotfix PR에도 적용한다.

2. **변경된 앱 식별**
   ```bash
   python3 scripts/detect_changed_apps.py
   ```
   ※ 현재 main 에 있다면 working tree 변경만 잡힘.

3. **각 앱별 patch finalized bump** (SNAPSHOT 안 거침)

   현재가 finalized X.Y.Z 라면 직접 X.Y.(Z+1) 로:
   - bump_version.py 가 patch 로 SNAPSHOT 만들고
   - 곧바로 finalize_version.py 로 SNAPSHOT 떼기

   ```bash
   python3 scripts/bump_version.py <app> patch
   python3 scripts/finalize_version.py <app>
   ```

   현재가 SNAPSHOT 이라면 (있으면 안 됨, main 에는) → 사용자에게 경고.

   **mobile 은 건너뛴다.** `main` 의 mobile SNAPSHOT 은 정상이고, hotfix 로 Play 에 올리지 않는다. 공유 코드를 고치면 mobile 도 바뀐 앱으로 잡히지만 bump · finalize 를 하지 않는다.

4. **CalVer 결정** — 같은 달의 다음 N

5. **노트 생성** — 제목/내용에 "hotfix" 표시
   ```bash
   python3 scripts/new_release_note.py <calver> --apps '<JSON>' --changed '<JSON>'
   ```
   생성된 노트의 변경 사항 본문에 "hotfix: ..." 명시.

6. **develop 로 backmerge 안내**
   - develop 의 SNAPSHOT 과 main 의 finalized 가 충돌 가능
   - 사용자에게 "develop 에서 `git merge main` 후 충돌 해결 (대부분 SNAPSHOT 우선 유지)" 안내

---

## status 모드

읽기 전용. 파일 수정 X.

### 단계

1. `python3 scripts/current_versions.py` — 각 앱 현재 버전
2. `docs/release/README.md` 의 "## 인덱스" 첫 줄 — 마지막 릴리즈 (prepare 가 맨 위에 더한다)
3. `git log origin/main..HEAD --merges --oneline` — develop 누적 머지 (또는 PR)
4. **다음 prepare 시 예상 결과 미리보기**:
   - SNAPSHOT 앱들의 finalized 후보 (X.Y.Z-SNAPSHOT → X.Y.Z). mobile 은 Play 에 올릴 때만 후보다
   - 다음 CalVer 후보 (`YYYY.MM.<N+1>`)

5. 텍스트 요약 출력. 예:
   ```
   현재 버전:
     core-api    0.1.1-SNAPSHOT
     core-batch  0.1.0
     core-worker 0.1.0
     frontend    0.2.0-SNAPSHOT
     mobile      1.0.0-SNAPSHOT (출시 전)

   마지막 릴리즈: 2026.05.0 (2026-05-02)
   develop 누적: 3 PRs

   다음 prepare 시 예상:
     core-api  → 0.1.1
     frontend  → 0.2.0
     CalVer    → 2026.05.1
   ```

---

## 엣지 케이스 가이드

| 케이스 | 처리 |
|---|---|
| 변경된 앱 없음 (docs 만 수정 등) | bump: "변경 없음" 알림, 종료 |
| 공유 코드(`imstargg-frontend/shared/src`) 변경 | frontend 와 mobile 둘 다. 테스트 파일만 바뀌었으면 frontend 만 |
| Play 에 올리지 않는 릴리즈 | mobile 은 SNAPSHOT 유지. 노트의 버전 표에 `1.0.0-SNAPSHOT (출시 전)` 또는 `1.1.0-SNAPSHOT (스토어에 올리지 않음)` 으로 적는다 |
| 라이브러리 모듈 변경만 | 의존하는 모든 bootable (core-api/core-batch/core-worker) 에 같은 종류 bump |
| 모든 앱 finalized 상태 (이전 prepare 직후) | bump: 변경 앱만 판단 / prepare: 이슈와 미반영 변경 검토 후 버전·노트 생성 없이 종료 |
| 이미 격상된 SNAPSHOT 에 더 작은 변경 | 변경 없음 (현 버전 유지) |
| 같은 종류 SNAPSHOT 에 같은 종류 변경 | 변경 없음 (idempotent) |
| 새 앱이 모노레포에 추가됨 | `_config.py` 의 APPS 와 `docs/release/README.md` 의 표 동시 업데이트 |
| docs/release/ 같은 달의 N 결정 | 기존 파일들 검사 → 최대값 + 1 |
| breaking change 의심 | 사용자 명시 confirm 후 major 적용 |
| --auto 모드에서 breaking 감지 | --auto 무시, 검수 강제 |
| 사용자가 SNAPSHOT 인 앱을 직접 finalize 요청 (prepare 외) | hotfix 모드인지 재확인. 일반적으로는 prepare 가 정답 |
| 같은 PR 에 frontend + backend 변경 | 각각 독립적으로 bump 종류 판단. 같은 kind 일 필요 없음 |

---

## 안전 원칙 (모든 모드 공통)

1. **파일 수정 + git stage** 까지가 default. commit, push, PR 생성은 사용자 명시 요청 시.
2. **무인 모드라도 breaking change 는 검수 강제**.
3. **변경 없는 앱은 무시** — 노이즈 방지, idempotent.
4. **의심스러우면 보수적으로** — 작은 bump, 검수 모드 fallback.
5. **새 파일 생성 전 존재 여부 확인** — 같은 CalVer 의 노트 파일 중복 방지.
