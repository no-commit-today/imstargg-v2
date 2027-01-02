---
name: release-management
description: 이 모노레포(imstargg-v2)의 SemVer + SNAPSHOT 버전 관리와 CalVer 묶음 릴리즈 노트를 자동화. 사용자가 코드를 수정한 뒤 'PR 만들자', '커밋해줘', '작업 끝났어', 'main 으로 올리자', 'bump', 'release', 'SNAPSHOT', '버전' 같은 마무리/배포 신호를 보내면 즉시 트리거 — 명시 호출 없이도. 변경된 앱(core-api/core-batch/core-worker/frontend/mobile)을 git diff 로 자동 감지하고 변경 종류(patch/minor/major)를 판단해 적용. 변경 없는 앱은 조용히 무시 (idempotent — 안전하게 반복 호출 가능). main PR 단계에서는 SNAPSHOT 을 제거하고 docs/release/ 에 묶음 노트를 생성. core-admin 은 관리 대상 외.
---

# Release Management

이 모노레포(imstargg-v2)의 버전 관리와 릴리즈 노트를 자동화한다. 사용자가 작업 마무리·PR 준비·배포 신호를 보내면 자체 판단으로 트리거된다.

## 모드 분기 (현재 컨텍스트로 자동 판단)

| 컨텍스트 | 모드 |
|---|---|
| develop 대상 작업 브랜치 또는 develop에서 코드 수정 후 마무리 신호 | **bump** |
| develop → main PR 준비 (배포 전) | **prepare** |
| main 기준 hotfix 브랜치 또는 main 긴급 수정 | **hotfix** |
| 조회만 ("지금 버전 뭐야?", "다음 릴리즈 미리보기") | **status** |

명시 호출도 가능 — 슬래시 명령 `/release [bump|prepare|hotfix|status] [--auto]` 또는 자연어 ("버전 올려줘", "main PR 준비해줘"). 슬래시 명령은 [.claude/commands/release.md](.claude/commands/release.md) 에서 등록.

## 자동화 토글

- **검수 모드 (default)**: 변경 제안 표시 → 사용자에게 한 번 묻고 승인받음 → 적용
- **무인 모드**: `--auto` 플래그 또는 사용자가 "바로 적용해줘" / "그대로 진행" 같은 표현 사용
- **breaking change 의심 시**: --auto 무시하고 검수 모드 강제

## 모노레포 매핑

스크립트들이 hardcode 로 가짐 (`scripts/_config.py`). 새 앱 추가 시 `_config.py` 의 `APPS` 와 `docs/release/README.md` 의 표 동시 업데이트.

| 앱 | 위치 | 키 |
|---|---|---|
| core-api | imstargg-backend/gradle.properties | coreApiVersion |
| core-batch | imstargg-backend/gradle.properties | coreBatchVersion |
| core-worker | imstargg-backend/gradle.properties | coreWorkerVersion |
| frontend | imstargg-frontend/web/package.json | version |
| mobile | imstargg-frontend/mobile/package.json | version |

core-admin / imstargg-admin-frontend 는 관리 대상 외.

**mobile 은 Play 에 올리는 릴리즈에서만 SNAPSHOT 을 뗀다.** 올리지 않는 릴리즈에서는 `main` 에도 SNAPSHOT 으로 남는다. 자세한 규칙은 [version-rules.md](references/version-rules.md#모바일-앱) 에 있다.

## PR과 이슈

- 버전 관리 대상과 이슈 종료 대상은 따로 판단한다. PR 준비 시 [이슈 확인](references/workflow.md#이슈-확인)을 먼저 수행한다. 이슈 번호를 브랜치명에서 찾더라도 PR 본문에 명시한다.
- `develop` 대상 PR은 `Refs #201`로 참조한다. 릴리즈·hotfix 등 `main` 대상 PR은 이슈별로 종료 근거와 남은 일을 검토하고, 이번 병합으로 완료되는 이슈에만 `Closes #201`을 쓴다. 커밋 메시지에는 종료 키워드를 넣지 않는다.
- `--auto`도 GitHub 쓰기 권한을 부여하지 않는다. 승인 범위 밖의 이슈·PR 변경은 초안으로만 제시한다. `status`는 읽기 전용이다.

## bump 모드 워크플로

1. **변경 감지** — `python3 .claude/skills/release-management/scripts/detect_changed_apps.py` (base 기본값 `origin/main`. 손대지 않은 앱이 잡히거나 `base_resolved: false` 면 [workflow.md](references/workflow.md) 의 1단계 주의사항 참고)
2. **변경된 앱 없으면 조용히 종료** (한 줄 알림 후 끝). 노이즈 방지.
3. **현재 버전 조회** — `python3 .claude/skills/release-management/scripts/current_versions.py`
4. **각 앱별 bump 종류 판단** — git diff 의 코드 변경을 보고 patch/minor/major 결정. 가이드: [references/version-rules.md](references/version-rules.md)
   - 의심스러우면 보수적 (작은 쪽)
   - breaking change 의심되면 사용자 명시 confirm 필수 (무인 모드라도)
5. **dry-run 으로 결과 미리보기** — 각 앱별로:
   ```
   python3 .claude/skills/release-management/scripts/bump_version.py <app> <kind> --dry-run
   ```
   `changed: false` 인 앱은 표에서 제외 (이미 같거나 큰 종류 SNAPSHOT).
6. **검수 모드**: 변경될 앱 표 (`current → new`) 를 보여주고 사용자에게 승인받음
7. **승인되면 실제 적용** — 같은 명령에서 `--dry-run` 빼고 실행
8. **git stage 까지가 default**. commit/push/PR 은 사용자 명시 요청 시.

## prepare 모드 워크플로

1. **현재 버전 조회** — SNAPSHOT 인 앱들이 finalize 대상(mobile 은 이번에 Play 에 올릴 때만)
2. **finalize 대상이 없으면** 이슈와 미반영 변경만 검토하고 종료한다. 버전·노트·인덱스는 바꾸지 않는다.
3. **develop → main 변경 history** — `git log origin/main..HEAD --pretty=format:"%h %s"` (또는 `--merges` 로 PR 만)
4. **변경 사항 자연어 정리** — 앱별 그룹화, 사용자 친화 문구
5. **CalVer 결정** — `ls docs/release/<YYYY>.<MM>.*.md` 의 최대 N + 1
6. **검수 모드**: 결정된 CalVer + finalize 표 + 노트 초안 (Breaking/마이그레이션/롤백 섹션 포함) + 이슈별 종료·보류 근거 → 사용자 검수
7. **승인되면 실행**:
   - finalize 대상인 앱마다: `python3 .claude/skills/release-management/scripts/finalize_version.py <app>`
   - 노트 파일 생성: `python3 .claude/skills/release-management/scripts/new_release_note.py <calver> --apps '<JSON>' --changed '<JSON>'`
   - 생성된 노트의 빈 섹션 (변경 사항 본문, Breaking 등) 을 채움
   - `docs/release/README.md` 의 인덱스에 한 줄 추가 ("## 인덱스" 아래 최상단)
8. commit/push/PR 은 사용자 명시 요청 시.

## hotfix 모드 워크플로

1. **사용자 확인**: main 기준 긴급 수정인지 확인하고, hotfix PR에도 같은 이슈 종료 기준을 적용한다.
2. **변경된 앱 식별** — detect_changed_apps.py
3. **각 앱 patch finalized bump** (SNAPSHOT 안 거침. mobile 은 건너뛴다):
   ```
   python3 .claude/skills/release-management/scripts/bump_version.py <app> patch
   python3 .claude/skills/release-management/scripts/finalize_version.py <app>
   ```
4. **노트 생성** — hotfix 표시
5. **develop 로 backmerge 안내** — develop 의 SNAPSHOT 과 충돌 가능성

## status 모드 워크플로

읽기 전용. 다음을 텍스트로 요약:
- 각 앱 현재 버전 (current_versions.py)
- 마지막 릴리즈 (`docs/release/README.md` 의 "## 인덱스" 첫 줄)
- develop 누적 PR 수 (`git log origin/main..HEAD --merges --oneline | wc -l`)
- 다음 prepare 시 예상 (SNAPSHOT 앱들의 finalized 후보 + 다음 CalVer)

## 안전 원칙

- **파일 수정 + git stage** 까지가 default. commit/push/PR 은 사용자 명시 요청 시.
- **무인 모드라도 breaking change 는 검수 강제**.
- **변경 없는 앱은 무시** — idempotent, 반복 호출 안전.
- **의심스러우면 보수적**: 작은 bump, 검수 fallback.
- **노트 파일 중복 방지**: 같은 CalVer 가 이미 있으면 스크립트가 exit non-zero.

## 자세한 동작 / 엣지 케이스

자세한 모드별 단계와 엣지 케이스는 [references/workflow.md](references/workflow.md) 참고. SNAPSHOT 매트릭스와 bump 종류 판단 가이드는 [references/version-rules.md](references/version-rules.md).
