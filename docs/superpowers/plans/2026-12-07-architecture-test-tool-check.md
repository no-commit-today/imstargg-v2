# `architecture-test` 모듈과 검사 도구 확인 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 테스트 전용 모듈 `architecture-test` 를 만들고, 설계 문서 §9.1 의 여섯 확인을 작은 예제 코드에서 통과시킨다. 통과한 뒤에야 운영 파일을 옮길 수 있다. 이 계획은 운영 코드를 옮기지 않는다.

**Architecture:** 목표 구조(`{앱}.{도메인}.{계층}`)를 흉내 낸 예제 코드를 모듈 안에 두고, 예제에 일부러 넣은 위반을 검사가 빠짐없이 짚는지 본다. 검사 코드는 바탕 패키지를 인자로 받는다. 지금은 예제의 패키지를 주고, 이동 단계에서는 `com.imstargg` 를 준다. 예제와 그 테스트는 검사 자체의 회귀 테스트로 남는다. 도메인 사이의 방향과 공개 범위는 Spring Modulith 가, 소스 수준의 자리 규칙은 Konsist 가, 호출 단위의 쓰기 검사는 ArchUnit(Modulith 가 싣고 온다)이 맡는 것에서 시작하고, 통과하지 못한 검사만 도구를 바꾼다.

**Tech Stack:** Kotlin 2.3.21 · Java 25 · Gradle 9.9.1 · Spring Boot 4.1.2 · Spring Modulith 2.1.1 · Konsist 0.17.3 · JUnit 5 · AssertJ.

**Spec:** `docs/superpowers/specs/2026-11-13-domain-centric-structure-design.md` §5.2~§5.4, §8, §9.1. 이 설계 문서는 develop 에 아직 없다. 설계 문서가 있는 브랜치 위에서 실행한다. 두 준비 변경과 순서는 없지만 동시에 하지 않는다. 첫 준비 변경도 `settings.gradle.kts` 와 `Dockerfile` 을 고친다.

## Global Constraints

- 운영 코드는 한 줄도 바꾸지 않는다. 더하는 것은 모듈 `imstargg-backend/architecture-test`, `settings.gradle.kts` 한 줄, `Dockerfile` 한 줄, `gradle.properties` 의 버전 둘이다. Modulith 의 BOM 은 이 모듈의 빌드 파일 안에서만 건다. 루트 빌드에 걸면 배포하는 세 앱의 의존 관리에도 걸린다.
- 버전은 `springModulithVersion=2.1.1`, `konsistVersion=0.17.3` 에서 시작한다. 2026-12-07 에 확인한 것: start.spring.io 가 Spring Boot 4.1.x 에 Modulith 2.1.1 을 주고, 같은 Kotlin 2.3.21·Java 25 를 쓰는 noguesstoday-backend(Spring Boot 4.1.1)의 `architecture-test` 가 이 두 버전으로 돈다. 이 저장소에서 도는지는 Task 1 이 확인한다.
- 예제는 `architecture-test/src/main/kotlin/com/imstargg/archexample/` 에 둔다. 바탕 패키지는 `com.imstargg.archexample` 이다. 이 모듈의 `main` 에는 예제만 있고, 어느 모듈도 이 모듈에 의존하지 않는다.
- 검사 코드는 `architecture-test/src/test/kotlin/com/imstargg/architecture/` 에 둔다.
- 허용 관계는 넷이다(DOMAIN.md 의 관계 표). `renewal → brawlstars`(동기 호출, 데이터 읽기), `renewal → statistics`(동기 호출), `statistics → brawlstars`(동기 호출, 데이터 읽기), `operation → brawlstars`(데이터 읽기). 테스트 코드에 한 번만 적는다.
- 공개 범위: 다른 도메인이 볼 수 있는 것은 `domain`·`application` 과 그 하위, 그리고 응답 타입의 패키지다. 응답 타입의 패키지는 `controller` 아래에서 마지막 마디가 `response` 인 패키지다. 지금 core-api 의 응답은 `controller.v1.response` 에 있고 관리자의 응답은 옮기면 `controller.response` 가 된다. 옮긴 뒤 `v1` 을 남길지는 이동 단계 문서의 대응표에서 정하므로, 검사는 두 모양을 모두 받는다. 요청 타입의 패키지(마지막 마디가 `request`)는 공개가 아니다. 예제 코드에 공개 범위를 알리는 표시(애너테이션, `package-info`)를 달지 않는다(스펙 §8.1).
- 모든 검사는 읽은 것이 비어 있지 않음을 먼저 단언한다. 모듈 경로나 패키지 이름이 틀리면 두 도구 모두 빈 결과를 내고, 빈 결과에는 위반이 없다.
- 위반은 `(규칙, 출발 파일, 대상)` 으로 적는다(스펙 §8.3). 출발 파일은 `패키지 경로/파일 이름`(예: `com/imstargg/archexample/api/operation/implement/ExOperationPeek.kt`), 대상은 타입의 전체 이름이고, 쓰기 검사는 `타입#메서드` 다.
- 통과하지 못한 확인은 그 확인에 한해 도구나 방법을 바꾼다. 바꾼 것도 같은 예제와 같은 기대 목록을 통과해야 한다. 기대 목록을 고쳐서 통과시키지 않는다. 고쳐야 한다고 보면 멈추고 알린다.
- 백엔드 검사: `imstargg-backend` 에서 `./gradlew ktlintFormat` 뒤 `./gradlew ktlintCheck`. 테스트는 `env -u SPRING_PROFILES_ACTIVE ./gradlew ...`. 같은 워크트리에서 Gradle 을 동시에 둘 돌리지 않는다.
- 커밋 메시지 끝에 `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>` 를 넣는다. 커밋 시각은 평일 09~18시(KST) 밖이다. 이미 한 커밋을 amend 하지 않고, push 하지 않는다.

## Review Focus

1. **빈 결과가 통과로 보임**: Modulith 는 기본으로 테스트 출력 폴더의 클래스를 빼고 읽고, Konsist 는 없는 모듈 경로에 빈 범위를 준다. → 모든 태스크의 첫 단언이 "읽은 모듈·파일의 이름이 기대와 같다"다(Task 2 Step 1, Task 3 Step 1).
2. **import 줄에 보이지 않는 의존과 두 규칙이 겹치는 의존**: 타입 인자로만 쓰는 타입(`List<…>`)은 놓치기 쉽고, 방향이 없는 Service 호출은 두 규칙에 함께 걸려 고정 목록의 줄 수가 달라진다. → 예제의 8번(타입 인자로만 쓴 비공개 타입)과 9·10번(규칙 하나만 적는다)이 기대대로 나와야 한다(Task 3).
3. **물려받은 메서드와 속성 대입**: `save` 는 Spring Data 의 상위 인터페이스에 있고, Kotlin 의 `entity.name = …` 은 바이트코드에서 `setName` 호출이다. → Task 5 의 기대 목록에 둘 다 있다.
4. **같은 이름의 도메인이 두 앱에 있음**: `api.brawlstars` 와 `worker.brawlstars` 가 한 모듈로 합쳐지면 앱을 넘는 의존이 도메인 안의 일로 보인다. → Task 2 의 "worker 의 타입은 api 의 모듈에 없다".
5. **목록 대조가 한쪽만 봄**: 새 위반만 막고 사라진 항목을 놓치면 목록이 줄지 않는다. → Task 4 의 세 테스트(같음, 새 위반, 사라진 항목).

---

### Task 1: 모듈 뼈대와 도구가 도는지 확인 (첫째 확인)

**Files** (`imstargg-backend` 아래):
- Create: `architecture-test/build.gradle.kts`
- Create: `architecture-test/src/test/kotlin/com/imstargg/architecture/ToolchainTest.kt`
- Create: `architecture-test/src/test/kotlin/com/imstargg/architecture/DockerfilePrefetchTest.kt`
- Modify: `settings.gradle.kts` (`include` 에 `"architecture-test"`)
- Modify: `Dockerfile` (COPY 목록에 `COPY architecture-test/build.gradle.kts ./architecture-test/`)
- Modify: `gradle.properties` (`springModulithVersion=2.1.1`, `konsistVersion=0.17.3`)

**Interfaces:**
- Produces: Gradle 모듈 `:architecture-test`. 명령 `./gradlew :architecture-test:test` 가 구조 검사 전체를 돌린다.

`architecture-test/build.gradle.kts` 는 아래와 같다.

```kotlin
dependencyManagement {
    imports {
        mavenBom("org.springframework.modulith:spring-modulith-bom:${property("springModulithVersion")}")
    }
}

dependencies {
    // 예제 코드(src/main)가 JPA·QueryDSL·JDBC 타입을 쓴다
    implementation(project(":infrastructure:db-core"))

    // 네 앱을 한 테스트 클래스패스에 싣는다
    testImplementation(project(":core:core-api"))
    testImplementation(project(":core:core-admin"))
    testImplementation(project(":core:core-worker"))
    testImplementation(project(":core:core-batch"))

    testImplementation("org.springframework.modulith:spring-modulith-core")
    testImplementation("com.lemonappdev:konsist:${property("konsistVersion")}")
}
```

- [ ] **Step 1: 실패하는 테스트를 쓴다.** `ToolchainTest` 에 셋을 둔다.
  - `네 앱의 클래스가 한 클래스패스에 실린다`: `Class.forName` 으로 `com.imstargg.CoreApiApplication`, `CoreAdminApplication`, `CoreWorkerApplication`, `CoreBatchApplication` 을 읽는다(이름은 각 앱의 Application 클래스를 보고 맞춘다).
  - `Modulith 가 패키지 이름으로 모듈을 읽는다`: `ApplicationModules.of("com.imstargg.archexample")` 이 예외 없이 만들어진다(Step 3 의 표시 클래스가 든 패키지다).
  - `Konsist 가 네 앱 모듈의 소스를 읽는다`: Konsist 가 읽은 운영 소스 가운데 경로에 `/core/core-api/src/main/`, `/core/core-admin/src/main/`, `/core/core-worker/src/main/`, `/core/core-batch/src/main/` 이 든 파일이 각각 있고, 그 가운데 각 앱의 Application 클래스 파일이 있다. 파일은 경로 조각으로 고른다. Konsist 가 프로젝트 루트를 저장소 루트로 잡든 `imstargg-backend` 로 잡든 같게 동작해야 한다.

  `DockerfilePrefetchTest` 에 하나를 둔다.
  - `Dockerfile 의 COPY 목록은 settings 의 include 와 같다`: `settings.gradle.kts` 의 `include` 에 적힌 모듈 경로(`:` 를 `/` 로 바꾼 것)와 `Dockerfile` 의 `COPY …/build.gradle.kts` 줄의 경로가 같은 집합이고 비어 있지 않다.

- [ ] **Step 2: 실패를 확인한다.** `env -u SPRING_PROFILES_ACTIVE ./gradlew :architecture-test:test` → 모듈이 없어 실패(`project ':architecture-test' not found`).

- [ ] **Step 3: 모듈을 만든다.** 위 Files 의 빌드 파일과 설정 셋을 넣는다. `main` 소스가 아직 없으므로 Step 4 가 통과하도록 빈 표시 클래스 하나(`com.imstargg.archexample.ArchExample`)를 `src/main` 에 둔다.

- [ ] **Step 4: 통과를 확인한다.** Step 2 의 명령 → 테스트 4개 PASS. 힙이 모자라 실패하면(`OutOfMemoryError`) `tasks.test { maxHeapSize = "2g" }` 를 빌드 파일에 넣고 그렇게 했다고 기록한다.

- [ ] **Step 5: 전체 빌드가 깨지지 않았는지 본다.** `./gradlew ktlintFormat`, `./gradlew ktlintCheck`, `env -u SPRING_PROFILES_ACTIVE ./gradlew test` → BUILD SUCCESSFUL.

- [ ] **Step 6: 커밋한다.**

```bash
git add -A .
git commit -m "test(architecture): 구조 검사 모듈을 만들고 도구가 도는지 확인한다"
```

---

### Task 2: 예제 코드와 앱별 모듈 읽기 (둘째 확인)

**Files** (`imstargg-backend/architecture-test` 아래):
- Create: `src/main/kotlin/com/imstargg/archexample/…` 의 예제 파일(아래 표). Task 1 의 `ArchExample` 은 지운다
- Create: `src/test/kotlin/com/imstargg/architecture/AppModules.kt`
- Create: `src/test/resources/application.yml` (모듈을 가르는 전략의 등록)
- Create: `src/test/kotlin/com/imstargg/architecture/AppModulesTest.kt`

**Interfaces:**
- Produces: `fun appModules(basePackage: String, app: String): ApplicationModules` — `"$basePackage.$app"` 바로 아래 패키지 가운데 `support`·`config` 를 뺀 것을 모듈로 읽는다. 공개 범위는 Global Constraints 대로다.
- Produces: `val APPS = listOf("api", "admin", "worker", "batch")`, `val NON_DOMAIN_PACKAGES = setOf("support", "config")`.

예제 파일은 아래와 같다. 경로는 `com/imstargg/archexample/` 뒤다. 내용은 적힌 타입을 생성자 인자나 반환 타입으로 쓰는 빈 클래스면 된다. "쓰는 것"이 비어 있으면 아무것도 쓰지 않는다.

| 파일 | 쓰는 것 | 뜻 |
|---|---|---|
| `api/support/ExPage.kt` | | 도메인이 아니다 |
| `api/config/ExConfig.kt` | | 도메인이 아니다 |
| `api/brawlstars/domain/ExBrawler.kt` | | 공개 |
| `api/brawlstars/application/ExBrawlerService.kt` | `ExBrawler`, `ExPage` | 공개 |
| `api/brawlstars/implement/ExBrawlerRepository.kt` | | 비공개 |
| `api/brawlstars/implement/ExBrawlerCache.kt` | | 비공개 |
| `api/brawlstars/controller/v1/response/ExBrawlerResponse.kt` | | 응답 타입(`v1` 이 있는 모양) |
| `api/brawlstars/controller/v1/request/ExBrawlerRequest.kt` | | 요청 타입, 비공개 |
| `api/statistics/domain/ExTier.kt` | | 공개 |
| `api/statistics/application/ExStatisticsService.kt` | | 공개 |
| `api/statistics/implement/ExBrawlerReader.kt` | brawlstars 의 `ExBrawlerService` | 허용 |
| `api/statistics/controller/response/ExStatisticsResponse.kt` | `List<ExBrawlerResponse>` | 허용. 응답 타입(`v1` 이 없는 모양) |
| `api/statistics/controller/query/ExStatisticsComposer.kt` | brawlstars 의 `ExBrawlerService`, `ExBrawlerResponse` | 허용 |
| `api/statistics/controller/ExStatisticsController.kt` | `ExStatisticsComposer` | 허용 |
| `api/renewal/application/ExRenewalService.kt` | (Task 3 에서 채운다) | |
| `api/operation/application/ExOperationService.kt` | (Task 3 에서 채운다) | |
| `worker/brawlstars/domain/ExBrawler.kt` | | api 의 것과 이름이 같다 |
| `worker/renewal/implement/ExRenewalExecutor.kt` | worker 의 `ExBrawler` | 허용 |

- [ ] **Step 1: 실패하는 테스트를 쓴다.** `AppModulesTest` 에 넷을 둔다. 바탕 패키지는 `com.imstargg.archexample` 이다.
  - `api 의 모듈은 도메인 넷이다`: 모듈 이름이 정확히 `brawlstars`, `statistics`, `renewal`, `operation`.
  - `worker 의 모듈은 도메인 둘이다`: 정확히 `brawlstars`, `renewal`.
  - `support 와 config 는 모듈이 아니다`: 두 앱 어디에도 없다.
  - `worker 의 타입은 api 의 모듈에 없다`: api 의 `brawlstars` 모듈이 `…archexample.worker.brawlstars.domain.ExBrawler` 를 담지 않고, worker 의 `brawlstars` 모듈이 담는다.

- [ ] **Step 2: 실패를 확인한다.** `env -u SPRING_PROFILES_ACTIVE ./gradlew :architecture-test:test --tests '*AppModulesTest'` → 컴파일 실패(`appModules` 가 없다).

- [ ] **Step 3: 예제 파일을 만들고 `appModules` 를 쓴다.** 모듈을 가르는 방법은 Modulith 의 `ApplicationModuleDetectionStrategy` 를 구현해 테스트 쪽 설정(`src/test/resources/application.yml` 의 `spring.modulith.detection-strategy`)으로 거는 것에서 시작한다. 네 앱의 `application.yml` 도 같은 클래스패스에 있다. 등록이 읽혔는지는 Step 1 의 셋째 테스트가 확인한다. 모듈의 바탕 패키지는 넘겨받은 패키지의 바로 아래 패키지에서 `NON_DOMAIN_PACKAGES` 를 뺀 것이고, 공개 범위는 Global Constraints 대로다.

- [ ] **Step 4: 통과를 확인한다.** Step 2 의 명령 → 4개 PASS.

- [ ] **Step 5: 커밋한다.**

```bash
git add -A .
git commit -m "test(architecture): 예제 코드에서 앱별로 도메인 모듈을 읽는다"
```

---

### Task 3: 도메인 사이의 위반을 출발 파일과 대상 타입으로 꺼낸다 (셋째 확인)

**Files** (`imstargg-backend/architecture-test` 아래):
- Create: `src/main/kotlin/com/imstargg/archexample/…` 의 위반 예제(아래 표)
- Create: `src/test/kotlin/com/imstargg/architecture/Violation.kt`, `Relations.kt`, `CrossDomainRules.kt`
- Create: `src/test/kotlin/com/imstargg/architecture/CrossDomainRulesTest.kt`

**Interfaces:**
- Consumes: Task 2 의 `appModules`, `APPS`.
- Produces: `data class Violation(val rule: String, val source: String, val target: String)`.
- Produces: `enum class Access { SYNC_CALL, DATA_READ }`, `val ALLOWED_RELATIONS: Map<String, Map<String, Set<Access>>>` (Global Constraints 의 넷).
- Produces: `fun crossDomainViolations(basePackage: String, sourceRoots: List<String>): Set<Violation>` — `sourceRoots` 는 Konsist 가 읽을 파일을 고르는 경로 조각이다. 예제에서는 `/architecture-test/src/main/kotlin/` 이다.

규칙의 이름과 맡는 도구는 아래에서 시작한다.

| 규칙 | 뜻 | 도구 |
|---|---|---|
| `DIRECTION` | 관계 표에 없는 방향으로 다른 도메인의 타입을 쓴다 | Modulith |
| `NON_PUBLIC` | 다른 도메인의 공개 범위 밖 타입(implement, 진입 계층, 요청 타입)을 쓴다 | Modulith |
| `SERVICE_SYNC_CALL` | '동기 호출'이 없는 방향으로 다른 도메인의 `application` 을 쓴다 | Konsist |
| `SERVICE_CALLER` | implement 와 `controller.query`(하위 포함) 밖에서 다른 도메인의 `application` 을 쓴다 | Konsist |
| `RESPONSE_USER` | `controller`(하위 포함) 밖에서 다른 도메인의 응답 타입을 쓴다 | Konsist |

한 (출발 파일, 대상 타입)에는 규칙 하나만 적는다. 위 표의 차례대로 보고 먼저 걸린 규칙을 적는다. 방향이 없으면 `DIRECTION` 하나이고, 방향이 있을 때만 나머지를 본다. 앞선 규칙이 풀리면 다음 규칙이 새 위반으로 드러난다. 이 계획에서 정한 것이다.

위반 예제는 아래와 같다(경로는 `com/imstargg/archexample/` 뒤, 대상은 `com.imstargg.archexample.` 뒤).

| 번호 | 파일 | 쓰는 것 | 규칙 | 대상 |
|---|---|---|---|---|
| 1 | `api/brawlstars/implement/ExBackward.kt` | statistics 의 `ExTier` | `DIRECTION` | `api.statistics.domain.ExTier` |
| 2 | `api/operation/implement/ExOperationPeek.kt` | brawlstars 의 `ExBrawlerRepository` | `NON_PUBLIC` | `api.brawlstars.implement.ExBrawlerRepository` |
| 3 | 같은 파일 | brawlstars 의 `ExBrawlerCache` | `NON_PUBLIC` | `api.brawlstars.implement.ExBrawlerCache` |
| 4 | `api/operation/controller/ExOperationController.kt` | brawlstars 의 `ExBrawlerRequest` | `NON_PUBLIC` | `api.brawlstars.controller.v1.request.ExBrawlerRequest` |
| 5 | `api/operation/implement/ExOperationReader.kt` | brawlstars 의 `ExBrawlerService` | `SERVICE_SYNC_CALL` | `api.brawlstars.application.ExBrawlerService` |
| 6 | `api/renewal/controller/ExRenewalController.kt` | brawlstars 의 `ExBrawlerService` | `SERVICE_CALLER` | `api.brawlstars.application.ExBrawlerService` |
| 7 | `api/renewal/application/ExRenewalService.kt` | statistics 의 `ExStatisticsResponse` | `RESPONSE_USER` | `api.statistics.controller.response.ExStatisticsResponse` |
| 8 | `api/operation/application/ExOperationService.kt` | 반환 타입 `List<ExBrawlerCache>` | `NON_PUBLIC` | `api.brawlstars.implement.ExBrawlerCache` |
| 9 | `api/brawlstars/implement/ExBackwardCaller.kt` | statistics 의 `ExStatisticsService` | `DIRECTION` (`SERVICE_SYNC_CALL` 도 해당하지만 앞선 규칙만 적는다) | `api.statistics.application.ExStatisticsService` |
| 10 | `api/operation/controller/ExOperationController.kt` (4번과 같은 파일) | brawlstars 의 `ExBrawlerService` | `SERVICE_SYNC_CALL` (`SERVICE_CALLER` 도 해당하지만 앞선 규칙만 적는다) | `api.brawlstars.application.ExBrawlerService` |

- [ ] **Step 1: 실패하는 테스트를 쓴다.** `CrossDomainRulesTest` 에 둘을 둔다.
  - `예제의 위반은 정확히 열이다`: `crossDomainViolations("com.imstargg.archexample", listOf("/architecture-test/src/main/kotlin/"))` 의 결과가 위 표의 열 `Violation` 과 같은 집합이다(`containsExactlyInAnyOrder`). 같은 (출발 파일, 대상 타입)이 두 규칙으로 나오지 않는다. 9번과 10번이 이것을 본다.
  - `허용된 참조는 위반이 아니다`: 결과의 출발 파일에 `ExBrawlerReader.kt`, `ExStatisticsComposer.kt`, `ExStatisticsController.kt`, `ExStatisticsResponse.kt`, `ExRenewalExecutor.kt`, `ExBrawlerService.kt` 가 없다.

- [ ] **Step 2: 실패를 확인한다.** `env -u SPRING_PROFILES_ACTIVE ./gradlew :architecture-test:test --tests '*CrossDomainRulesTest'` → 컴파일 실패.

- [ ] **Step 3: 위반 예제를 만들고 규칙을 쓴다.** Modulith 쪽은 모듈의 의존을 출발 타입과 대상 타입으로 꺼내(`getDirectDependencies` 가 주는 의존의 출발·대상 타입) 방향과 공개 범위를 판정한다. 출발 타입에서 출발 파일을 얻는 방법(클래스 파일의 소스 파일 이름과 패키지)을 이 단계에서 정한다. Konsist 쪽은 파일의 패키지와 import 로 판정한다. 같은 패키지라 import 가 없는 경우는 도메인 사이에서는 생기지 않는다.

- [ ] **Step 4: 통과를 확인한다.** Step 2 의 명령 → 2개 PASS. 8번이 잡히지 않으면(타입 인자로만 쓴 의존) Modulith·ArchUnit 의 설정이나 버전을 바꿔 잡히게 하고 기록한다.

- [ ] **Step 5: 커밋한다.**

```bash
git add -A .
git commit -m "test(architecture): 도메인 사이의 위반을 출발 파일과 대상 타입으로 꺼낸다"
```

---

### Task 4: 알려진 위반 목록과 대조한다 (넷째 확인)

**Files** (`imstargg-backend/architecture-test/src/test/kotlin/com/imstargg/architecture/` 아래):
- Create: `PinnedViolations.kt`, `PinnedViolationsTest.kt`

**Interfaces:**
- Consumes: Task 3 의 `Violation`.
- Produces: `data class PinnedDiff(val added: Set<Violation>, val vanished: Set<Violation>) { val isSame: Boolean }`.
- Produces: `fun comparePinned(found: Set<Violation>, pinned: Set<Violation>): PinnedDiff` — `added` 는 목록에 없는 새 위반, `vanished` 는 목록에 있는데 코드에서 사라진 항목이다.
- Produces: `fun assertPinned(found: Set<Violation>, pinned: Set<Violation>)` — 둘 가운데 하나라도 비어 있지 않으면 실패하고, 메시지에 `added` 와 `vanished` 를 따로 적는다.

- [ ] **Step 1: 실패하는 테스트를 쓴다.** `PinnedViolationsTest` 에 넷을 둔다.
  - `한 파일이 같은 패키지의 두 타입을 쓰면 두 건이다`: Task 3 의 결과에서 출발 파일이 `ExOperationPeek.kt` 인 것이 2번과 3번, 정확히 둘이다.
  - `목록과 같으면 통과한다`: `found` 와 `pinned` 가 같은 열이면 `isSame` 이 참이고 `assertPinned` 가 던지지 않는다.
  - `새 위반이 있으면 실패한다`: `pinned` 에서 3번을 빼면 `added` 가 3번 하나이고 `assertPinned` 가 던진다.
  - `사라진 항목이 있으면 실패한다`: `found` 에서 1번을 빼면 `vanished` 가 1번 하나이고 `assertPinned` 가 던진다.

- [ ] **Step 2: 실패를 확인한다.** `env -u SPRING_PROFILES_ACTIVE ./gradlew :architecture-test:test --tests '*PinnedViolationsTest'` → 컴파일 실패.

- [ ] **Step 3: `comparePinned` 와 `assertPinned` 를 쓴다.**

- [ ] **Step 4: 통과를 확인한다.** Step 2 의 명령 → 4개 PASS.

- [ ] **Step 5: 커밋한다.**

```bash
git add -A .
git commit -m "test(architecture): 위반을 고정 목록과 양쪽으로 대조한다"
```

---

### Task 5: 다른 도메인에 쓰는 호출을 짚는다 (다섯째 확인)

**Files** (`imstargg-backend/architecture-test` 아래):
- Create: `src/main/kotlin/com/imstargg/archexample/…` 의 예제(아래 표)
- Create: `src/test/kotlin/com/imstargg/architecture/WriteOwnerRules.kt`, `WriteOwnerRulesTest.kt`

**Interfaces:**
- Consumes: `Violation`.
- Produces: `fun writeOwnerViolations(basePackage: String): Set<Violation>` — `"$basePackage.{앱}.{도메인}"` 의 코드가 `"$basePackage.infrastructure.db.core.{다른 도메인}"` 과 `"$basePackage.infrastructure.redis.core.{다른 도메인}"` 의 타입에 하는 호출 가운데 쓰기를 돌려준다. `target` 은 `타입#메서드` 다.

읽기와 쓰기는 메서드 이름으로 가른다. 이 계획에서 정한 것이고, Task 7 의 기록에 적는다.

| 대상 타입 | 읽기로 보는 메서드 | 그 밖 |
|---|---|---|
| 저장소·캐시 저장소(이름이 `Repository` 로 끝나는 타입) | 이름이 `find`, `exists`, `count`, `get` 으로 시작 | 쓰기 |
| 엔티티(`@Entity`, `@MappedSuperclass`, `@Embeddable`) | getter(`get…`, `is…`), 이름이 `to` 로 시작하는 변환, `equals`·`hashCode`·`toString`, data class 의 `copy`·`component…` | 쓰기 |

예제는 아래와 같다(경로는 `com/imstargg/archexample/` 뒤).

| 파일 | 내용 |
|---|---|
| `infrastructure/db/core/brawlstars/ExBrawlerEntity.kt` | `@Entity`. 속성 `var name: String`, 메서드 `updateName(name: String)`, `toLabel(): String` |
| `infrastructure/db/core/brawlstars/ExBrawlerJpaRepository.kt` | `JpaRepository<ExBrawlerEntity, Long>` 를 잇고 `findAllByName(name: String)` 을 둔다 |
| `infrastructure/redis/core/brawlstars/ExBrawlerCacheRepository.kt` | 메서드 `find(id: Long)`, `evict(id: Long)` |
| `api/operation/implement/ExOperationDataReader.kt` | `findAllByName`, `existsById`, `find`, `entity.name` 읽기, `entity.toLabel()` 을 부른다. 허용 |
| `api/operation/implement/ExOperationDataWriter.kt` | `save`, `deleteById`, `evict`, `entity.updateName(…)`, `entity.name = …` 을 부른다. 위반 다섯 |
| `api/brawlstars/implement/ExBrawlerStore.kt` | 자기 도메인의 `save` 와 `evict` 를 부른다. 허용 |

- [ ] **Step 1: 실패하는 테스트를 쓴다.** `WriteOwnerRulesTest` 에 둘을 둔다.
  - `다른 도메인에 쓰는 호출은 정확히 다섯이다`: 출발 파일은 모두 `com/imstargg/archexample/api/operation/implement/ExOperationDataWriter.kt` 이고, `(규칙, 대상)` 은 아래와 같다(대상은 `com.imstargg.archexample.infrastructure.` 뒤).
    - `WRITE_REPOSITORY`, `db.core.brawlstars.ExBrawlerJpaRepository#save`
    - `WRITE_REPOSITORY`, `db.core.brawlstars.ExBrawlerJpaRepository#deleteById`
    - `WRITE_CACHE`, `redis.core.brawlstars.ExBrawlerCacheRepository#evict`
    - `WRITE_ENTITY`, `db.core.brawlstars.ExBrawlerEntity#updateName`
    - `WRITE_ENTITY`, `db.core.brawlstars.ExBrawlerEntity#setName`
  - `읽기와 자기 도메인의 쓰기는 위반이 아니다`: 결과의 출발 파일에 `ExOperationDataReader.kt` 와 `ExBrawlerStore.kt` 가 없다.

- [ ] **Step 2: 실패를 확인한다.** `env -u SPRING_PROFILES_ACTIVE ./gradlew :architecture-test:test --tests '*WriteOwnerRulesTest'` → 컴파일 실패.

- [ ] **Step 3: 예제를 만들고 규칙을 쓴다.** 호출의 대상 타입과 메서드 이름이 필요하므로 클래스 파일을 읽는 도구로 시작한다(ArchUnit 의 메서드 호출 목록). `save` 처럼 상위 인터페이스에 선언된 메서드는 호출부에 적힌 타입(`ExBrawlerJpaRepository`)을 대상으로 적는다.

- [ ] **Step 4: 통과를 확인한다.** Step 2 의 명령 → 2개 PASS.

- [ ] **Step 5: 이름 규칙을 지금 운영 코드에 대 본다.** 단언하지 않고 출력만 한다. 네 앱의 코드가 `com.imstargg.infrastructure.db.core` 와 `com.imstargg.infrastructure.redis.core` 의 타입에 부르는 메서드를 (대상 타입의 종류, 메서드 이름)으로 모아 규칙이 읽기와 쓰기 어느 쪽으로 가르는지 본다. 지금은 앱의 패키지에 도메인이 없어 '다른 도메인'은 가르지 못한다. 볼 것은 셋이다. 읽기인데 쓰기로 갈린 이름이 있는가(`aggregate…`, `stream…` 같은 조회). 통계 캐시를 지우는 호출의 대상 타입이 `Repository` 로 끝나는가. `@Embeddable` data class 의 `copy`·`component…` 가 읽기로 갈리는가. 어긋난 것은 규칙 표를 고치지 말고 Task 7 의 기록에 적는다.

- [ ] **Step 6: 커밋한다.**

```bash
git add -A .
git commit -m "test(architecture): 다른 도메인의 저장소·캐시·엔티티에 쓰는 호출을 짚는다"
```

---

### Task 6: QueryDSL 쓰기와 문자열 SQL 을 쓰는 파일을 목록으로 고정한다 (여섯째 확인)

**Files** (`imstargg-backend/architecture-test` 아래):
- Create: `src/main/kotlin/com/imstargg/archexample/api/statistics/implement/ExStatsQuery.kt`, `ExStatsEraser.kt`, `ExStatsBulkWriter.kt`
- Create: `src/test/kotlin/com/imstargg/architecture/SqlWriteFiles.kt`, `SqlWriteFilesTest.kt`

**Interfaces:**
- Consumes: `Violation`, Task 4 의 `comparePinned`.
- Produces: `fun sqlWriteFiles(sourceRoots: List<String>): Set<Violation>` — `sourceRoots` 는 Task 3 과 같은 경로 조각이다. 규칙은 `QUERYDSL_WRITE` 와 `STRING_SQL` 이고, `target` 은 빈 문자열이다.

판정은 소스로 한다. 이 계획에서 정한 것이고, Task 7 의 기록에 적는다.

| 규칙 | 파일이 이것을 하면 |
|---|---|
| `QUERYDSL_WRITE` | 이름이 `JPAUpdateClause`·`JPADeleteClause`·`SQLUpdateClause`·`SQLDeleteClause`·`SQLInsertClause` 인 타입을 import 한다. 또는 이름이 `JPAQueryFactory`·`SQLQueryFactory` 인 타입을 import 하고 본문에 `.update(`·`.delete(`·`.insert(` 가 있다 |
| `STRING_SQL` | `org.springframework.jdbc` 의 타입을 import 하거나, `createNativeQuery(` 를 부르거나, `nativeQuery = true` 를 적거나, `prepareStatement(` 를 부른다 |

예제는 셋이다. `ExStatsQuery.kt` 는 QueryDSL 로 조회만 한다(목록에 없다). `ExStatsEraser.kt` 는 `JPAQueryFactory` 의 `delete(…)` 를 부른다. `ExStatsBulkWriter.kt` 는 `JdbcTemplate` 의 `update("…")` 를 부른다.

- [ ] **Step 1: 실패하는 테스트를 쓴다.** `SqlWriteFilesTest` 에 셋을 둔다.
  - `예제에서 쓰는 파일은 정확히 둘이다`: `sqlWriteFiles(listOf("/architecture-test/src/main/kotlin/"))` 이 `(QUERYDSL_WRITE, …/api/statistics/implement/ExStatsEraser.kt, "")` 와 `(STRING_SQL, …/api/statistics/implement/ExStatsBulkWriter.kt, "")` 둘이다.
  - `목록에 있는 파일이면 통과한다`: 위 둘을 `pinned` 로 주면 `comparePinned(...).isSame` 이 참이다.
  - `목록에 없는 새 파일이면 실패한다`: `pinned` 에 `ExStatsEraser.kt` 만 주면 `added` 가 `ExStatsBulkWriter.kt` 하나다.

- [ ] **Step 2: 실패를 확인한다.** `env -u SPRING_PROFILES_ACTIVE ./gradlew :architecture-test:test --tests '*SqlWriteFilesTest'` → 컴파일 실패.

- [ ] **Step 3: 예제를 만들고 `sqlWriteFiles` 를 쓴다.**

- [ ] **Step 4: 통과를 확인한다.** Step 2 의 명령 → 3개 PASS.

- [ ] **Step 5: 지금 운영 코드에 대 본다.** 같은 함수에 네 앱과 db-core 의 운영 소스 경로 조각(`/core/core-api/src/main/kotlin/` 등 넷과 `/infrastructure/db-core/src/main/kotlin/`)을 주고 결과를 출력만 한다(단언하지 않는다). 2026-12-07 에 낱말로 찾은 것은 `STRING_SQL` 넷이다. 배치의 파티션 관리 잡 구성과 패치 통계 쓰기, db-core 의 수집 전투 팀원 행 저장소, db-core 의 잠금 템플릿(`PostgresAdvisoryLockTemplate`)이다. 설계 문서 §8.4 는 셋으로 적었고 잠금 템플릿이 빠져 있다. 결과가 이 넷과 다르면 Task 7 의 기록에 적는다.

- [ ] **Step 6: 커밋한다.**

```bash
git add -A .
git commit -m "test(architecture): QueryDSL 쓰기와 문자열 SQL 을 쓰는 파일을 목록으로 고정한다"
```

---

### Task 7: 결과를 기록한다

**Files:**
- Create: `imstargg-backend/architecture-test/README.md`

- [ ] **Step 1: 여섯 확인의 결과를 적는다.** 확인마다 한 줄씩이다. 통과시킨 도구와 버전, 쓴 방법(모듈을 가르는 방법, 공개 범위를 여는 방법, 의존을 출발 파일과 대상 타입으로 꺼내는 방법, 호출을 읽는 방법), 계획에서 시작한 것과 달라진 점을 적는다. 한 (출발 파일, 대상 타입)에 규칙 하나만 적는 차례(Task 3), 읽기·쓰기를 가르는 메서드 이름 규칙(Task 5)과 SQL 판정 규칙(Task 6), Task 5 Step 5 와 Task 6 Step 5 에서 본 운영 코드의 결과도 적는다. 이동 단계 문서가 이 파일을 근거로 쓴다(스펙 §9.1 의 "여섯 확인에서 정해지는 것").

- [ ] **Step 2: 모듈을 돌리는 방법을 적는다.** `./gradlew :architecture-test:test`, 예제의 자리와 뜻(검사의 회귀 테스트), 검사에 바탕 패키지를 넘기는 방식.

- [ ] **Step 3: 전체 검사를 돌린다.** `imstargg-backend` 에서 `./gradlew ktlintCheck`, `env -u SPRING_PROFILES_ACTIVE ./gradlew test` → BUILD SUCCESSFUL.

- [ ] **Step 4: 배포 이미지의 builder 단계를 빌드한다.** 저장소 루트에서 `docker build --target builder --build-arg GRADLE_MODULE=:core:core-api -t imstargg-archtest-check imstargg-backend` 뒤 `docker rmi imstargg-archtest-check`. 끝까지 성공해야 한다. Docker 가 떠 있지 않으면 건너뛰지 말고 멈춰서 알린다.

- [ ] **Step 5: 커밋한다.**

```bash
git add imstargg-backend/architecture-test/README.md
git commit -m "docs(architecture): 검사 도구 확인의 결과와 모듈 사용법을 적는다"
```

---

## 이 계획에 없는 것

- 운영 파일의 이동과 파일별 대응표(이동 단계 문서. 두 준비 변경과 이 계획이 끝난 뒤에 쓴다).
- 운영 코드에 검사를 켜고 알려진 위반을 고정하는 일.
- 스펙 §8.2 의 나머지 Konsist 검사(`domain` 의 순수성, JPA 의 자리, 계층 방향, 데이터의 주인, 공식 API, `support`, `config`). import 만 보는 검사라 이동 단계에서 쓴다.
- `imstargg-backend/AGENTS.md` 에 모듈과 실행 방법을 적는 일(스펙 §10. 이동 단계의 변경에서 한다).
