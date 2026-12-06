# 한국 날짜 파일을 `support:datetime` 모듈로 옮기기 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 한국 시간대 상수와 날짜 변환 함수를 담은 파일을 db-core 에서 새 모듈 `support:datetime` 으로 옮긴다. 동작은 바뀌지 않는다.

**Architecture:** 파일 하나가 모듈을 넘어가는 변경이다. 새 모듈을 settings 와 Dockerfile 에 올리고, 파일을 `git mv` 로 옮겨 `package` 줄을 바꾸고, 그 파일을 쓰는 모듈 5개의 빌드 파일에 의존을 더하고, import 30줄을 바꾼다. 이 가운데 하나만 빠져도 컴파일이나 배포 빌드가 깨지므로 한 커밋으로 한다. 문서(`AGENTS.md`)와 배포 빌드 확인은 그 뒤에 따로 한다.

**Tech Stack:** Kotlin 2.3.21 · Gradle 9.9.1 멀티모듈 · Spring Boot 4.1.2 · ktlint · Docker.

**Spec:** `docs/superpowers/specs/2026-11-13-domain-centric-structure-design.md` §4.3, §9, §9.1, §10, §12. 이 설계 문서는 develop 에 아직 없다. 설계 문서가 있는 브랜치 위에서 실행한다.

## Global Constraints

- 모듈은 `support:datetime`, 패키지는 `com.imstargg.support.datetime`, 파일 이름은 `KoreaDateTimeExtensions.kt` 그대로다 (스펙 §4.3).
- 옮기는 파일에서 바뀌는 것은 `package` 줄 하나다. KDoc 과 선언 둘(`KOREA_ZONE`, `Instant.toKoreaLocalDate()`)은 글자 그대로 둔다.
- 운영 코드에서 바뀌는 것은 import 줄뿐이다. 동작, DB, `application.yml`, 배포 값은 바꾸지 않는다.
- 새 모듈의 빌드 파일에는 의존성을 적지 않는다. 표준 라이브러리만 쓰는 파일이다 (스펙 §4.3).
- 시간대 리터럴 `"Asia/Seoul"` 은 운영 코드에서 옮긴 파일 한 곳에만 있다. 다른 곳에 새로 적지 않는다.
- `docs/superpowers/plans/` 의 옛 계획에 적힌 옛 import 는 기록이라 고치지 않는다. `docs/superdomain/DOMAIN.md` 도 바꾸지 않는다 (스펙 §10).
- `gradle.properties` 의 앱 버전은 이 계획에서 올리지 않는다. PR 을 만들 때 release-management 스킬이 정한다.
- 수집 쪽 이름을 바꾸는 둘째 준비 변경(스펙 §9)은 이 변경이 끝난 뒤에 한다. db-core 의 수집 파일 3개와 워커의 집계 적용기를 두 변경이 함께 고치므로 동시에 하지 않는다.
- 백엔드 검사: `imstargg-backend` 에서 `./gradlew ktlintFormat` 뒤 `./gradlew ktlintCheck`. 테스트는 `env -u SPRING_PROFILES_ACTIVE ./gradlew ...`. 같은 워크트리에서 Gradle 을 동시에 둘 돌리지 않는다.
- 커밋 메시지 끝에 `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>` 를 넣는다. 커밋 시각은 평일 09~18시(KST) 밖이다. 이미 한 커밋을 amend 하지 않고, push 하지 않는다.

## Review Focus

1. **Dockerfile 의 COPY 목록에 새 모듈이 빠짐**: PR 검사는 `./gradlew test` 만 돌려서 통과하고, 배포 빌드에서만 드러난다. → Task 1 Step 7 의 settings·Dockerfile 대조, Task 2 Step 3 의 builder 단계 빌드.
2. **시간대 정의가 두 곳이 됨**: 옛 파일이 남거나 새 곳에 리터럴을 다시 적으면 날짜 경계가 둘이 된다. → Task 1 Step 7 의 "옛 전체 이름 0줄", "`"Asia/Seoul"` 운영 1곳", "옛 파일 없음".
3. **KST 자정의 날짜 경계**: UTC 15:00 에 날짜가 넘어간다. 옮기기 전에는 이것만 보는 테스트가 없었다. → Task 1 Step 1 의 `KoreaDateTimeExtensionsTest`.
4. **ktlintFormat 이 손대지 않은 파일을 바꿈**: import 순서를 맞추려고 돌리는 포맷이 다른 파일까지 고칠 수 있다. → Task 1 Step 8 의 `git status` 대조(39개).
5. **develop 에 옛 import 를 쓰는 새 파일이 들어옴**: 이 계획의 테스트로는 잡지 못한다. 옛 파일이 없으므로 병합 뒤 컴파일 실패로 드러난다. → Task 2 Step 4 에서 develop 을 받은 뒤 수를 다시 센다.

---

### Task 1: 모듈을 만들고 파일을 옮긴다

**Files:**
- Create: `imstargg-backend/support/datetime/build.gradle.kts`
- Create: `imstargg-backend/support/datetime/src/test/kotlin/com/imstargg/support/datetime/KoreaDateTimeExtensionsTest.kt`
- Move: `imstargg-backend/infrastructure/db-core/src/main/kotlin/com/imstargg/infrastructure/db/core/KoreaDateTimeExtensions.kt` → `imstargg-backend/support/datetime/src/main/kotlin/com/imstargg/support/datetime/KoreaDateTimeExtensions.kt`
- Modify: `imstargg-backend/settings.gradle.kts` (`include` 목록)
- Modify: `imstargg-backend/Dockerfile` (16~28행의 COPY 목록)
- Modify: `build.gradle.kts` 5개 — `imstargg-backend/infrastructure/db-core`, `imstargg-backend/core/core-api`, `imstargg-backend/core/core-admin`, `imstargg-backend/core/core-batch`, `imstargg-backend/core/core-worker`
- Modify: import 를 바꾸는 Kotlin 파일 29개. 운영 16개(관리자 1, api 3, 배치 7, 워커 2, db-core 3), 테스트 13개(관리자 1, api 1, 배치 9, 워커 2). 파일은 Step 6 의 명령이 찾는다

**Interfaces:**
- Produces: `com.imstargg.support.datetime.KOREA_ZONE: ZoneId`, `fun Instant.toKoreaLocalDate(): LocalDate` (같은 패키지). 이름과 시그니처는 옮기기 전과 같다.

아래 명령은 모두 `imstargg-backend` 에서 돌린다.

- [ ] **Step 1: 새 모듈의 뼈대와 실패하는 테스트를 둔다.**

`settings.gradle.kts` 의 `include` 목록에서 `"support:http-client",` 바로 앞에 `"support:datetime",` 한 줄을 넣는다.

`support/datetime/build.gradle.kts` 는 아래 두 줄이다. 주석만 있는 파일이 ktlint 의 빈 파일 검사에 걸리는지 확인하지 못해 선언 한 줄을 둔다.

```kotlin
// 표준 라이브러리만 쓴다. 의존성을 더하지 않는다
description = "서비스의 날짜 경계 — 한국 시간대 상수와 날짜 변환"
```

`Dockerfile` 의 `COPY support/http-client/build.gradle.kts` 줄 바로 앞에 한 줄을 넣는다. 대상 경로의 열은 위아래 줄과 맞춘다.

```dockerfile
COPY support/datetime/build.gradle.kts          ./support/datetime/
```

`KoreaDateTimeExtensionsTest.kt` 를 쓴다.

```kotlin
package com.imstargg.support.datetime

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

class KoreaDateTimeExtensionsTest {
    @Test
    fun `서비스의 시간대는 서울이다`() {
        assertThat(KOREA_ZONE).isEqualTo(ZoneId.of("Asia/Seoul"))
    }

    @Test
    fun `한국 자정 직전의 시각은 그날의 날짜다`() {
        assertThat(Instant.parse("2026-01-01T14:59:59Z").toKoreaLocalDate()).isEqualTo(LocalDate.of(2026, 1, 1))
    }

    @Test
    fun `한국 자정의 시각은 다음 날의 날짜다`() {
        assertThat(Instant.parse("2026-01-01T15:00:00Z").toKoreaLocalDate()).isEqualTo(LocalDate.of(2026, 1, 2))
    }
}
```

- [ ] **Step 2: 실패를 확인한다.** `env -u SPRING_PROFILES_ACTIVE ./gradlew :support:datetime:test` → 컴파일 실패(`Unresolved reference 'KOREA_ZONE'`, `Unresolved reference 'toKoreaLocalDate'`).

- [ ] **Step 3: 파일을 옮기고 `package` 줄을 바꾼다.**

```bash
mkdir -p support/datetime/src/main/kotlin/com/imstargg/support/datetime
git mv infrastructure/db-core/src/main/kotlin/com/imstargg/infrastructure/db/core/KoreaDateTimeExtensions.kt \
       support/datetime/src/main/kotlin/com/imstargg/support/datetime/KoreaDateTimeExtensions.kt
```

옮긴 파일의 첫 줄을 `package com.imstargg.support.datetime` 으로 바꾼다. 나머지 줄은 그대로 둔다.

- [ ] **Step 4: 새 모듈의 테스트가 통과하는지 확인한다.** Step 2 의 명령 → 테스트 3개 PASS. 이 시점에 다른 모듈은 아직 컴파일되지 않는다.

- [ ] **Step 5: 쓰는 모듈 5개에 의존을 더한다.** 다섯 `build.gradle.kts` 의 `dependencies` 블록에서 `implementation(project(":support:logging"))` 줄 바로 아래에 한 줄을 넣는다.

```kotlin
    implementation(project(":support:datetime"))
```

- [ ] **Step 6: import 30줄을 바꾼다.**

```bash
grep -rlE '^import com\.imstargg\.infrastructure\.db\.core\.(KOREA_ZONE|toKoreaLocalDate)$' \
  --include='*.kt' --exclude-dir=build core infrastructure \
  | xargs sed -i '' -E 's/^import com\.imstargg\.infrastructure\.db\.core\.(KOREA_ZONE|toKoreaLocalDate)$/import com.imstargg.support.datetime.\1/'
```

`sed -i ''` 는 macOS 의 모양이다. Linux 에서는 `sed -i -E` 로 쓴다.

- [ ] **Step 7: 수를 확인한다.** 아래가 모두 맞아야 한다.

```bash
# 옛 전체 이름: 0
grep -rnE 'infrastructure\.db\.core\.(KOREA_ZONE|toKoreaLocalDate)' --include='*.kt' --exclude-dir=build . | wc -l
# 새 import: 20 과 10
grep -rhE '^import com\.imstargg\.support\.datetime\.KOREA_ZONE$' --include='*.kt' --exclude-dir=build . | wc -l
grep -rhE '^import com\.imstargg\.support\.datetime\.toKoreaLocalDate$' --include='*.kt' --exclude-dir=build . | wc -l
# 운영 코드의 시간대 리터럴: 1
grep -rn '"Asia/Seoul"' --include='*.kt' --exclude-dir=build . | grep '/src/main/' | wc -l
# 옛 파일 없음: 출력 없이 성공
test ! -e infrastructure/db-core/src/main/kotlin/com/imstargg/infrastructure/db/core/KoreaDateTimeExtensions.kt
# settings 의 모듈 목록과 Dockerfile 의 COPY 목록: 출력 없음(같다), 모듈 수 14
diff <(grep -oE '^    "[a-z0-9-]+:[a-z0-9-]+"' settings.gradle.kts | tr -d ' "' | tr ':' '/' | sort) \
     <(grep -oE '^COPY [a-z0-9-]+/[a-z0-9-]+/build\.gradle\.kts' Dockerfile | sed -E 's/^COPY //; s#/build\.gradle\.kts##' | sort)
grep -cE '^    "[a-z0-9-]+:[a-z0-9-]+"' settings.gradle.kts
```

- [ ] **Step 8: 포맷을 맞추고 바뀐 파일을 대조한다.** `./gradlew ktlintFormat` 뒤 `./gradlew ktlintCheck` → 통과. import 줄의 자리가 바뀌는 것은 맞다. `git status --short --untracked-files=all | wc -l` 은 39 여야 한다(옮긴 것 1, 새 것 2, settings 1, Dockerfile 1, 빌드 파일 5, import 를 바꾼 29). 그 밖의 파일이 바뀌었으면 그 파일만 `git checkout -- <파일>` 로 되돌리고 `ktlintCheck` 를 다시 돌린다.

- [ ] **Step 9: 전체 테스트를 돌린다.** `env -u SPRING_PROFILES_ACTIVE ./gradlew test` → BUILD SUCCESSFUL.

- [ ] **Step 10: 커밋한다.**

```bash
git add -A .
git commit -m "refactor(backend): 한국 날짜 파일을 support:datetime 모듈로 옮긴다"
```

---

### Task 2: 문서를 맞추고 배포 빌드를 확인한다

**Files:**
- Modify: `imstargg-backend/AGENTS.md` ("Project Architecture" 의 트리, "Module Dependencies")

**Interfaces:**
- Consumes: Task 1 의 모듈 `support:datetime` 과 다섯 모듈의 의존.

아래 명령은 모두 저장소 루트에서 돌린다. Task 1 과 자리가 다르다.

- [ ] **Step 1: 모듈 트리에 새 모듈을 적는다.** `└── support/` 아래 `├── http-client/` 줄 바로 앞에 한 줄을 넣는다.

```text
    ├── datetime/             # 서비스의 날짜 경계 — 한국 시간대 상수와 날짜 변환 (표준 라이브러리만)
```

- [ ] **Step 2: 모듈 의존을 고친다.** "Module Dependencies" 의 세 줄에 `support:datetime` 을 더한다. 고친 뒤의 줄은 아래와 같다. 목록의 다른 줄은 그대로 둔다.

```markdown
- `core-api`, `core-worker`, `core-batch` → `core-enum`, `db-core`, `support:logging`, `support:datetime` (api·worker 는 `redis-core`, `aws-sqs`, `support:monitoring` 추가 의존)
- `core-admin` → `core-enum`, `db-core`, `aws-s3`, `support:logging`, `support:datetime` (redis-core·monitoring 미의존)
- `db-core` → `core-enum`, `support:datetime`
```

- [ ] **Step 3: 배포 이미지의 builder 단계를 빌드한다.** Docker 가 떠 있지 않으면 건너뛰지 말고 멈춰서 알린다.

```bash
docker build --target builder --build-arg GRADLE_MODULE=:core:core-api -t imstargg-datetime-check imstargg-backend
docker rmi imstargg-datetime-check
```

기대: 첫 명령이 끝까지 성공한다(의존성 해석과 `bootJar`). 실패하면 `settings.gradle.kts` 와 `Dockerfile` 의 COPY 목록을 다시 대조한다(Task 1 Step 7).

- [ ] **Step 4: develop 의 새 변경을 확인한다.** `git fetch origin develop` 뒤 `git diff --stat HEAD...origin/develop -- imstargg-backend | tail -1` 을 본다. 출력이 없으면 넘어간다. 출력이 있으면(develop 에 새 백엔드 변경이 있으면) 멈추고 알린다. develop 을 이 브랜치에 받는 방법은 실행을 맡긴 쪽이 정한다. 받은 뒤에는 Task 1 Step 6 의 치환과 Step 7 의 수 확인, Step 9 의 전체 테스트를 다시 한다.

- [ ] **Step 5: 커밋한다.**

```bash
git add imstargg-backend/AGENTS.md
git commit -m "docs(backend): 모듈 구조에 support:datetime 을 적는다"
```

---

## 이 계획에 없는 것

- `domain` 패키지가 이 모듈을 import 할 수 있다는 규칙(스펙 §4.1, §8.2)의 검사는 이동 단계에서 `architecture-test` 와 함께 들어온다.
- 배치의 경쟁전 시즌 캐시를 `domain` 에 두는 것(스펙 §4.3 의 표)은 이동 단계의 파일 이동이다. 이 계획에서는 그 파일의 import 줄만 바뀐다.
