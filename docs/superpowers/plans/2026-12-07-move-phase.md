# 이동 단계 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 네 앱의 Kotlin 파일을 `com.imstargg.{앱}.{도메인}.{계층}` 패키지로 옮기고, 스펙 §8 의 경계 검사를 운영 코드에 켠 뒤 그때의 위반을 고정 목록으로 묶는다.

**Architecture:** 먼저 `architecture-test` 에 남은 검사(§8.1 의 허용 관계 선언, §8.2 의 소스 수준 검사)를 예제로 더한다. 운영 코드는 그대로다. 다음으로 대응표(`2026-12-07-move-phase-mapping.tsv`)를 읽어 파일을 옮기는 도구를 만들고, 앱마다 옮긴 뒤 컴파일·테스트를 통과시킨다. 그 앱의 위반은 운영 검사의 고정 목록에 더한다. 마지막에 네 앱이 모두 읽히는지 단언하고, 옮기기만 했는지 diff 로 확인하고, AGENTS.md 와 DOMAIN.md 를 맞춘다.

**Tech Stack:** Kotlin 2.3.21 · Java 25 · Gradle 9.9.1 · Spring Boot 4.1.2 · Spring Modulith 2.1.1 · Konsist 0.17.3 · ArchUnit 1.4.2(Modulith 가 싣고 온다) · JUnit 5 · AssertJ · Python 3 표준 라이브러리(옮기는 도구. 패키지를 설치하지 않는다).

**Spec:** `docs/superpowers/specs/2026-11-13-domain-centric-structure-design.md` §2, §3, §4, §5, §7, §8, §9.1, §10. 검사 도구의 확인 결과와 한계는 `imstargg-backend/architecture-test/README.md` 에 있다.

## Global Constraints

- 패키지 규약: `com.imstargg.{앱}.{도메인}.{계층}[.{하위}]`. 앱은 `api`(core-api)·`admin`(core-admin)·`worker`(core-worker)·`batch`(core-batch), 도메인은 `brawlstars`·`renewal`·`statistics`·`operation`. 앱 이름 다음 자리에는 도메인 이름, `support`, `config` 만 온다.
- 앱별 계층(스펙 §3): `api` 는 `controller`/`application`/`implement`/`domain`, `worker` 는 `consumer`·`schedule`/`application`/`implement`/`domain`, `batch` 는 `job`/`implement`/`domain`(application 없음), `admin` 은 `controller`/`application`/`implement`/`domain`.
- core-api 의 `v1` 마디는 패키지에서 뺀다(2026-12-07 사용자 결정). 컨트롤러는 `api.{d}.controller`, 응답은 `api.{d}.controller.response`, 통계 조합기는 `api.statistics.controller.query`. URL 의 `/v1/` 은 그대로다.
- 이동 단계는 PR 하나로 내고, 앱마다 태스크와 커밋을 나눈다(2026-12-07 사용자 결정). 커밋마다 백엔드 전체 테스트가 통과한다.
- 로거 이름이 바뀌어도 맞출 알림·대시보드는 없다(2026-12-07 사용자 답). 다만 클래스 이름이 바뀌어 Sentry 가 같은 오류를 새 이슈로 묶고, 클래스 이름을 태그로 다는 지표(스케줄 실행 등)의 태그가 바뀐다. PR 본문에 적는다.
- **운영 코드는 옮기기만 한다**(스펙 §9.1). 고치는 줄은 `package`·`import` 줄, Redis 통계 캐시 키의 버전 6개와 그 키를 값으로 고정한 테스트 1개, 주석이 전체 이름으로 가리키는 줄뿐이다. 관리자의 이미지 정리 로거 이름(`ImageStorageCleanup`)은 그대로 둔다.
- 규칙 위반은 고치지 않고 고정한다(스펙 §7, §8.3). 고정 목록의 줄마다 이유를 주석으로 단다.
- 루트 패키지 `com.imstargg` 의 파일(네 앱의 Application 클래스와 테스트 베이스 클래스)은 옮기지 않는다.
- 파일의 자리는 대응표가 정한다. 대응표에 없는 파일을 옮기거나 대응표와 다른 자리에 두지 않는다. 대응표가 틀렸다고 보면 멈추고 알린다.
- 검사의 내용(스펙 §8.2 표, 이 계획이 더하는 것):

  | 검사 | 내용 |
  |---|---|
  | 앱 이름 다음 자리 | 도메인 이름, `support`, `config` 만 온다 |
  | `domain` 의 순수성 | `domain` 패키지는 Kotlin 과 JDK 의 표준 라이브러리, core-enum, `support:datetime`, 같은 앱의 `domain` 패키지만 import 한다 |
  | JPA 의 자리 | `api` 에서 JPA, db-core, redis-core 는 implement 만 import 한다. 워커에서 redis-core 는 implement 만 import 한다 |
  | 계층 방향 | Service 는 다른 Service 를, implement 는 같은 도메인의 Service 를, 진입 계층은 implement 를 import 하지 않는다(배치의 `job` 은 뺀다). application 과 implement 는 진입 계층(`controller`, `consumer`, `schedule`, `job`)을 import 하지 않는다. Service 는 `{앱}.{도메인}.application` 패키지의 클래스로 판정한다. 다른 Service 를 쓰는지는 import 가 아니라 주입받는 타입으로 본다. 같은 패키지의 Service 는 import 없이 쓸 수 있다 |
  | 데이터의 주인 | `{d}` 의 코드는 db-core·redis-core 의 `{d}` 패키지와, 관계 표에 '데이터 읽기'가 있는 도메인의 패키지만 import 한다 |
  | 공식 API | 공식 API 클라이언트(`brawlstars-client`)는 brawlstars 의 코드만 import 한다. 워커와 배치에서는 brawlstars 의 implement 만 import 한다 |
  | support | `support` 는 도메인을 import 하지 않는다 |
  | config | 도메인과 `support` 는 `config` 를 import 하지 않는다 |
  | 허용 관계 선언(§8.1) | 코드의 도메인마다 허용 관계가 선언돼 있다 |

- 위반은 `(규칙, 출발 파일, 대상)` 이다(스펙 §8.3, 기존 `Violation`). 한 검사 묶음 안에서 한 (출발 파일, 대상)에는 규칙 하나만 남긴다. 규칙 enum 의 선언 차례가 앞선 것이다.
- 모든 검사는 읽은 것이 비어 있지 않음을 먼저 단언한다.
- 검사의 예제는 `architecture-test/src/main/kotlin/com/imstargg/archexample/` 에 둔다. 예제의 기대 목록을 고쳐서 검사를 통과시키지 않는다. 이 계획이 더하는 예제 파일은 다른 도메인 타입의 메서드를 부르지 않는다(import 와 생성자 인자로만 쓴다). 그래서 기존 기대 목록(도메인 사이 열두 건, 쓰기 일곱 건, SQL 여섯 파일)은 그대로다.
- 백엔드 검사: `imstargg-backend` 에서 `./gradlew ktlintFormat` 뒤 `./gradlew ktlintCheck`. 테스트는 `env -u SPRING_PROFILES_ACTIVE ./gradlew ...`. 같은 워크트리에서 Gradle 을 동시에 둘 돌리지 않는다. ktlintFormat 은 보이지 않는 문자(특수 공백·BOM)를 지운다. 문자열에 필요하면 `\uXXXX` 로 쓴다.
- 커밋 메시지 끝에 실행하는 세션이 주는 `Co-Authored-By` 줄을 넣는다. 커밋 시각은 `CLAUDE.local.md` 를 따른다(사용자가 그날 따로 허락하지 않으면 평일 09~18시 KST 밖). amend 하지 않고, push 하지 않는다.

## Review Focus

1. **패키지가 바뀐 클래스 이름이 Redis 에 남음**: 통계 캐시는 값과 함께 클래스 이름(`@class`)을 저장한다. 키 버전을 올리지 않으면 배포 직후 옛 값이 새 클래스 이름으로 읽히지 않아 통계 조회가 캐시 오류를 낸다. → Task 7 의 키 버전 6개와 `StatisticsCacheKeyTest`.
2. **테스트가 조용히 빠짐**: 옮긴 뒤 컴파일은 되는데 테스트 클래스가 실행 대상에서 빠지면(패키지로 거르는 설정, 태그) 통과로 보인다. → Task 3 이 옮기기 전 테스트 수를 적고, 앱마다 같은 수인지 본다.
3. **같은 패키지에서 import 없이 쓰던 타입이 갈라짐**: 한 패키지의 파일이 두 패키지로 나뉘면 import 가 없던 참조가 컴파일 오류가 된다. → Task 3 의 도구가 import 를 더하고, 앱마다 컴파일로 확인한다.
4. **package·import 줄 밖에 남은 옛 패키지 이름**: 주석·문자열·설정 파일의 전체 이름은 컴파일이 잡지 않는다. → Task 8 의 diff 허용 목록과 옛 패키지 이름 grep.
5. **운영 검사가 일부 앱만 읽고 통과**: `readApps` 는 클래스가 없는 앱을 건너뛰고, Konsist 의 `sourceRoots` 가 모자라면 읽은 도메인이 줄어든다. → Task 8 의 "네 앱 모두 읽힘" 단언과 `sourceRoots` 넷.

---

## 1부: 남은 검사 (운영 코드는 그대로)

### Task 1: 허용 관계 선언과 import 자리 검사

`architecture-test` 에 스펙 §8.1 의 "도메인마다 허용 관계가 선언돼 있다"와 §8.2 의 import 자리 검사 일곱(앱 이름 다음 자리, support, config, `domain` 의 순수성, JPA 의 자리, 공식 API, 데이터의 주인)을 더한다.

**Files** (`imstargg-backend/architecture-test` 아래):
- Modify: `src/test/kotlin/com/imstargg/architecture/AppModules.kt` (`DOMAINS` 상수)
- Modify: `src/test/kotlin/com/imstargg/architecture/Relations.kt` (`brawlstars` 선언, `undeclaredDomains`)
- Create: `src/test/kotlin/com/imstargg/architecture/SourceRules.kt`
- Create: `src/test/kotlin/com/imstargg/architecture/SourceRulesTest.kt`
- Create: `src/test/kotlin/com/imstargg/architecture/RelationsTest.kt`
- Modify: `src/test/kotlin/com/imstargg/architecture/ExpectedViolations.kt` (`EXPECTED_SOURCE_RULE_VIOLATIONS`)
- Modify: `src/test/kotlin/com/imstargg/architecture/CrossDomainRulesTest.kt` (읽은 앱에 `batch` 가 더해진다)
- Create: 예제 파일(아래 표)

**Interfaces:**
- Produces:
  - `val DOMAINS: List<String> = listOf("brawlstars", "renewal", "statistics", "operation")` (AppModules.kt)
  - `ALLOWED_RELATIONS` 에 `"brawlstars" to emptyMap()` 이 더해진다. 키는 `DOMAINS` 와 같은 집합이다.
  - `fun undeclaredDomains(basePackage: String): Set<Pair<String, String>>` — `readApps(basePackage)` 로 읽은 (앱, 도메인 모듈) 가운데 `ALLOWED_RELATIONS` 의 키에 없는 것.
  - `enum class SourceRule` — 선언 차례: `APP_NEXT_SEGMENT`, `SUPPORT_TO_DOMAIN`, `TO_CONFIG`, `DOMAIN_PURITY`, `JPA_LAYER`, `OFFICIAL_API`, `DATA_OWNER` (Task 2 가 뒤에 넷을 더한다).
  - `fun sourceRuleViolations(basePackage: String, sourceRoots: List<String>): Set<Violation>` — 규칙마다 걸리는 것을 모은 뒤 (출발 파일, 대상)마다 차례가 가장 앞선 하나만 남긴다.
  - `internal fun importRulesOf(basePackage: String, sourcePackage: String, importName: String): List<SourceRule>` — 단위 테스트용. 차례를 정리하기 전이라 여럿일 수 있다.
  - `internal fun appNextSegmentOf(basePackage: String, packageName: String): String?` — 규칙에 어긋나면 대상(어긋난 패키지 `"$basePackage.{앱}.{마디}"`, 앱 바로 아래면 `"$basePackage.{앱}"`), 아니면 `null`.

규칙의 판정(`{base}` 는 바탕 패키지, 출발 파일의 패키지를 `placeOf` 와 같은 방식으로 읽는다. import 대상은 import 이름 그대로 접두어로 본다):

| 규칙 | 출발 | 걸리는 import / 조건 | 대상 |
|---|---|---|---|
| `APP_NEXT_SEGMENT` | `{base}.{앱}` 또는 그 아래 파일 | 패키지가 `{base}.{앱}` 바로 아래이거나, 다음 마디가 `DOMAINS`·`support`·`config` 밖 | `appNextSegmentOf` 의 값 |
| `SUPPORT_TO_DOMAIN` | `{base}.{앱}.support` 와 하위 | `{base}.{앱}.{DOMAINS 의 하나}` 로 시작 | import 이름 |
| `TO_CONFIG` | `{base}.{앱}.{d}` 와 `{base}.{앱}.support` 와 하위 | `{base}.{앱}.config` 로 시작 | import 이름 |
| `DOMAIN_PURITY` | `{base}.{앱}.{d}.domain` 과 하위 | 아래 허용 접두어 밖. 허용: `kotlin.`, `java.`, `{base}.core.enums.`, `{base}.support.datetime.`, `{base}.{같은 앱}.{DOMAINS 의 하나}.domain.` (`kotlinx.`·`javax.` 는 허용 밖) | import 이름 |
| `JPA_LAYER` | 앱 `api` 의 모든 파일(support·config 포함) 가운데 `{base}.api.{d}.implement` 와 하위가 아닌 것 / 앱 `worker` 의 같은 조건 | api: `jakarta.persistence.`, `org.springframework.data.jpa.`, `{base}.infrastructure.db.core.`, `{base}.infrastructure.redis.core.` 로 시작. worker: `{base}.infrastructure.redis.core.` 로 시작 | import 이름 |
| `OFFICIAL_API` | 앱의 모든 파일 | `{base}.client.brawlstars.` 로 시작하고, 출발이 `{base}.{앱}.brawlstars` 와 하위가 아니거나, 앱이 `worker`·`batch` 인데 출발이 `{base}.{앱}.brawlstars.implement` 와 하위가 아님 | import 이름 |
| `DATA_OWNER` | `{base}.{앱}.{d}` 와 하위 | `{base}.infrastructure.db.core.{x}.` 또는 `{base}.infrastructure.redis.core.{x}.` 로 시작하고, `x` 가 `DOMAINS` 의 하나이며 `x != d` 이고 `allowedAccess(d, x)` 에 `DATA_READ` 가 없음(`x` 가 도메인이 아니면 보지 않는다) | import 이름 |

예제 파일(`archexample/` 아래. "위반"은 기대 목록에 들어가는 줄, "허용"은 아무 위반도 내지 않는 파일):

| 파일 | 내용 | 기대 |
|---|---|---|
| `core/enums/ExMode.kt` | `enum class ExMode` (core-enum 대역) | — |
| `support/datetime/ExKoreaDate.kt` | 최상위 함수 `fun exKoreaToday(): java.time.LocalDate` (support:datetime 대역) | — |
| `client/brawlstars/ExBrawlStarsClient.kt` | `class ExBrawlStarsClient` (공식 API 클라이언트 대역) | — |
| `infrastructure/db/core/statistics/ExStatsEntity.kt` | `class ExStatsEntity(val id: Long)` (애너테이션 없음) | — |
| `batch/misc/ExBatchMisc.kt` | 빈 클래스 | 위반 `APP_NEXT_SEGMENT` → `{base}.batch.misc`. `undeclaredDomains` 에 `("batch", "misc")` |
| `batch/ExBatchRoot.kt` | 패키지 `{base}.batch` 의 빈 클래스 | 위반 `APP_NEXT_SEGMENT` → `{base}.batch` |
| `api/support/ExSupportPeek.kt` | `api.brawlstars.domain.ExBrawler`, `api.config.ExConfig` 를 import 해 생성자 인자로 받는다 | 위반 `SUPPORT_TO_DOMAIN` → `…api.brawlstars.domain.ExBrawler`, `TO_CONFIG` → `…api.config.ExConfig` |
| `api/brawlstars/implement/ExConfigUser.kt` | `api.config.ExConfig` 를 생성자 인자로 | 위반 `TO_CONFIG` → `…api.config.ExConfig` |
| `api/config/ExWebConfig.kt` | `api.brawlstars.domain.ExBrawler`, `api.support.ExPage` 를 생성자 인자로 | 허용(config 는 도메인과 support 를 쓸 수 있다) |
| `api/statistics/domain/ExImpureTier.kt` | `infrastructure.db.core.brawlstars.ExBrawlerEntity`, `api.support.ExPage` 를 생성자 인자로 | 위반 `DOMAIN_PURITY` 둘(각 대상). 엔티티 쪽은 `JPA_LAYER` 에도 걸리지만 차례로 `DOMAIN_PURITY` 만 남는다 |
| `api/statistics/domain/ExPureTier.kt` | `kotlin.math.max`, `java.time.Instant`, `core.enums.ExMode`, `support.datetime.exKoreaToday`, `api.brawlstars.domain.ExBrawler` 를 import 해 쓴다 | 허용 |
| `api/brawlstars/application/ExBrawlerEntityPeek.kt` | `infrastructure.db.core.brawlstars.ExBrawlerEntity` 를 생성자 인자로 | 위반 `JPA_LAYER` |
| `api/config/ExJpaConfig.kt` | `jakarta.persistence.EntityManager` 를 생성자 인자로 | 위반 `JPA_LAYER` |
| `worker/brawlstars/application/ExWorkerCacheUser.kt` | `infrastructure.redis.core.brawlstars.ExBrawlerCacheRepository` 를 생성자 인자로 | 위반 `JPA_LAYER` |
| `worker/brawlstars/implement/ExWorkerCacheWriter.kt` | 같은 캐시 저장소를 생성자 인자로 | 허용 |
| `worker/brawlstars/application/ExWorkerDbUser.kt` | `infrastructure.db.core.brawlstars.ExBrawlerEntity` 를 생성자 인자로 | 허용(워커는 db-core 를 domain 밖 어디서나 쓴다) |
| `api/operation/implement/ExGameReader.kt` | `client.brawlstars.ExBrawlStarsClient` 를 생성자 인자로 | 위반 `OFFICIAL_API` |
| `worker/brawlstars/application/ExWorkerRefreshService.kt` | 같은 클라이언트를 생성자 인자로 | 위반 `OFFICIAL_API` |
| `worker/brawlstars/implement/ExWorkerApiCaller.kt` | 같은 클라이언트를 생성자 인자로 | 허용 |
| `batch/operation/implement/ExDetectTask.kt` | 같은 클라이언트를 생성자 인자로 | 위반 `OFFICIAL_API` |
| `batch/brawlstars/implement/ExCollectTask.kt` | 같은 클라이언트를 생성자 인자로 | 허용 |
| `api/operation/implement/ExStatsPeek.kt` | `infrastructure.db.core.statistics.ExStatsEntity` 를 생성자 인자로 | 위반 `DATA_OWNER`(operation → statistics 는 관계가 없다) |
| `api/renewal/implement/ExRenewalStatsPeek.kt` | 같은 엔티티를 생성자 인자로 | 위반 `DATA_OWNER`(renewal → statistics 는 '동기 호출'뿐이다) |

기대 위반은 열다섯 건이다(`APP_NEXT_SEGMENT` 2, `SUPPORT_TO_DOMAIN` 1, `TO_CONFIG` 2, `DOMAIN_PURITY` 2, `JPA_LAYER` 3, `OFFICIAL_API` 3, `DATA_OWNER` 2).

- [ ] **Step 1: 실패하는 테스트를 쓴다.** `RelationsTest`:
  - `허용 관계 선언의 도메인은 넷이다`: `assertThat(ALLOWED_RELATIONS.keys).containsExactlyInAnyOrderElementsOf(DOMAINS)`, 모든 대상 도메인이 `DOMAINS` 안에 있다.
  - `선언이 없는 도메인을 짚는다`: `assertThat(undeclaredDomains(EXAMPLE_BASE_PACKAGE)).containsExactly("batch" to "misc")`.

  `SourceRulesTest`:
  - `예제의 위반은 정확히 열다섯 건이다`: `assertThat(sourceRuleViolations(EXAMPLE_BASE_PACKAGE, listOf("/architecture-test/src/main/kotlin/"))).containsExactlyInAnyOrderElementsOf(EXPECTED_SOURCE_RULE_VIOLATIONS)`.
  - `허용된 파일은 위반이 아니다`: 위반의 출발 파일 이름에 `ExWebConfig.kt`, `ExPureTier.kt`, `ExWorkerCacheWriter.kt`, `ExWorkerDbUser.kt`, `ExWorkerApiCaller.kt`, `ExCollectTask.kt`, `ExPage.kt`, `ExBrawlerReader.kt`, `ExOperationDataReader.kt` 가 없다.
  - `domain 의 허용 접두어`: `importRulesOf(base, "$base.api.statistics.domain", …)` 가 `kotlinx.coroutines.flow.Flow`·`javax.annotation.Nullable`·`$base.worker.brawlstars.domain.ExBrawler`(다른 앱) 에는 `DOMAIN_PURITY` 를, `kotlin.collections.List`·`java.time.Instant`·`$base.core.enums.ExMode`·`$base.api.brawlstars.domain.ExBrawler` 에는 빈 목록을 준다.
  - `앱 이름 다음 자리`: `appNextSegmentOf(base, "$base.api.brawlstars.domain")`·`"$base.api.support"`·`"$base.api.config.sub"`·`"$base.core.enums"` 는 `null`, `"$base.api"` 는 `"$base.api"`, `"$base.api.misc.sub"` 는 `"$base.api.misc"`.
  - `도메인이 아닌 인프라 패키지는 데이터의 주인 검사 밖이다`: `importRulesOf(base, "$base.api.operation.implement", "$base.infrastructure.db.core.config.ExDbConfig")` 는 빈 목록.

  `ExpectedViolations.kt` 에 위 표의 열다섯 건으로 `EXPECTED_SOURCE_RULE_VIOLATIONS` 를 적는다(기존 `violation(...)` 도우미를 쓴다. `APP_NEXT_SEGMENT` 의 대상은 패키지 이름이라 도우미의 `"$EXAMPLE_BASE_PACKAGE.$target"` 그대로 맞는다).

- [ ] **Step 2: 실패를 확인한다.** `env -u SPRING_PROFILES_ACTIVE ./gradlew :architecture-test:test` → 새 테스트가 컴파일 오류(선언 없음)로 실패.

- [ ] **Step 3: 구현한다.** `DOMAINS`, `ALLOWED_RELATIONS` 의 `brawlstars`, `undeclaredDomains`, `SourceRule`·`sourceRuleViolations`·`importRulesOf`·`appNextSegmentOf`, 예제 파일. 파일은 `readSourceFiles(sourceRoots)` 로 읽고 출발 파일은 `sourceFileOf(file)` 로 얻는다. 패키지가 `"$basePackage."` 로 시작하는 앱 파일(앱 = `APPS`)을 하나도 못 읽으면 실패한다. 와일드카드 import 는 import 이름(패키지)을 그대로 접두어 판정에 쓴다.

- [ ] **Step 4: 기존 테스트를 맞춘다.** 예제에 배치 앱이 생겨 `CrossDomainRulesTest` 의 `readApps` 단언이 `api`·`worker`·`batch` 와 건너뛴 `admin` 으로 바뀐다. 다른 기존 기대 목록(도메인 사이 열두 건, 쓰기 일곱 건, SQL 여섯 파일)은 바꾸지 않는다. 바뀌어야 통과한다면 예제 파일이 다른 도메인의 메서드를 부르는지 보고, 그래도 바뀌면 멈추고 알린다.

- [ ] **Step 5: 통과를 확인한다.** `./gradlew :architecture-test:ktlintFormat :architecture-test:ktlintCheck` 뒤 `env -u SPRING_PROFILES_ACTIVE ./gradlew :architecture-test:test` → BUILD SUCCESSFUL.

- [ ] **Step 6: 커밋한다.**

```bash
git add imstargg-backend/architecture-test
git commit -m "test(architecture): 허용 관계 선언과 import 자리 검사를 더한다"
```

### Task 2: 계층 방향 검사

스펙 §8.2 의 '계층 방향' 넷을 더한다. 셋은 import 로, Service 끼리의 의존은 주입받는 타입(클래스 파일의 생성자 인자)으로 본다.

**Files** (`imstargg-backend/architecture-test` 아래):
- Modify: `src/test/kotlin/com/imstargg/architecture/SourceRules.kt`
- Modify: `src/test/kotlin/com/imstargg/architecture/SourceRulesTest.kt`
- Modify: `src/test/kotlin/com/imstargg/architecture/ExpectedViolations.kt`
- Modify: `README.md` (검사 목록, 한계)
- Create: 예제 파일(아래 표)

**Interfaces:**
- Consumes: Task 1 의 `SourceRule`, `sourceRuleViolations`, `importRulesOf`.
- Produces: `SourceRule` 의 뒤에 차례대로 `IMPLEMENT_TO_OWN_SERVICE`, `ENTRY_TO_IMPLEMENT`, `TO_ENTRY_LAYER`, `SERVICE_TO_SERVICE`. `sourceRuleViolations` 가 이 넷도 낸다(시그니처 그대로).

| 규칙 | 출발 | 조건 | 대상 |
|---|---|---|---|
| `IMPLEMENT_TO_OWN_SERVICE` | `{base}.{앱}.{d}.implement` 와 하위 파일 | `{base}.{앱}.{d}.application` 으로 시작하는 import(같은 도메인) | import 이름 |
| `ENTRY_TO_IMPLEMENT` | `{base}.{앱}.{d}.{controller\|consumer\|schedule}` 와 하위 파일(`job` 은 뺀다) | `{base}.{앱}.{d}.implement` 로 시작하는 import(같은 도메인) | import 이름 |
| `TO_ENTRY_LAYER` | `{base}.{앱}.{d}.{application\|implement}` 와 하위 파일 | `{base}.{앱}.{d}.{controller\|consumer\|schedule\|job}` 로 시작하는 import(같은 도메인) | import 이름 |
| `SERVICE_TO_SERVICE` | `{base}.{앱}.{d}.application` 과 하위 패키지의 클래스(ArchUnit `ClassFileImporter().importPackages(basePackage)`) | 생성자 인자의 원시 타입이 같은 앱의 어느 도메인이든 `application` 과 하위 패키지의 클래스이고 자기 자신이 아님 | 인자 타입의 전체 이름(`typeNameOf`). 출발은 `sourceFileOf(class)` |

다른 도메인의 implement·진입 계층은 도메인 사이 규칙(`NON_PUBLIC`)이 이미 짚으므로 앞의 셋은 같은 도메인만 본다.

| 예제 파일 | 내용 | 기대 |
|---|---|---|
| `api/statistics/implement/ExStatsServiceUser.kt` | `api.statistics.application.ExStatisticsService` 를 생성자 인자로 | 위반 `IMPLEMENT_TO_OWN_SERVICE` |
| `api/statistics/controller/ExStatsAdminController.kt` | `api.statistics.implement.ExStatsQuery` 를 생성자 인자로 | 위반 `ENTRY_TO_IMPLEMENT` |
| `worker/brawlstars/schedule/ExReloadScheduler.kt` | `worker.brawlstars.implement.ExWorkerApiCaller` 를 생성자 인자로 | 위반 `ENTRY_TO_IMPLEMENT` |
| `batch/statistics/implement/ExStatsTask.kt` | 빈 클래스 | — |
| `batch/statistics/job/ExStatsJobConfig.kt` | `ExStatsTask` 를 생성자 인자로, `companion object { const val JOB_NAME = "exStatsJob" }` | 허용(배치의 `job` 은 implement 를 쓸 수 있다) |
| `batch/statistics/implement/ExStatsWriter.kt` | `batch.statistics.job.ExStatsJobConfig` 를 import 해 `JOB_NAME` 을 읽는다 | 위반 `TO_ENTRY_LAYER` |
| `api/brawlstars/application/ExBrawlerResponseMaker.kt` | `api.brawlstars.controller.v1.response.ExBrawlerResponse` 를 생성자 인자로 | 위반 `TO_ENTRY_LAYER` |
| `api/statistics/application/ExStatsSummaryService.kt` | 같은 패키지의 `ExStatisticsService` 를 import 없이 생성자 인자로 | 위반 `SERVICE_TO_SERVICE` → `…api.statistics.application.ExStatisticsService` |

기대 위반은 Task 1 의 열다섯 건에 여섯 건을 더해 스물한 건이다. 지금 예제의 `ExBrawlerService`(생성자에 implement 타입을 받는다)는 허용이다.

- [ ] **Step 1: 실패하는 테스트를 쓴다.** `SourceRulesTest` 의 `예제의 위반은 정확히 열다섯 건이다` 를 `스물한 건이다` 로 바꾸고, `EXPECTED_SOURCE_RULE_VIOLATIONS` 에 위 여섯 건을 더한다. 허용 파일 목록에 `ExStatsJobConfig.kt`, `ExStatsTask.kt`, `ExBrawlerService.kt` 를 더한다. 단위 테스트 `계층 방향은 같은 도메인만 본다`: `importRulesOf(base, "$base.api.renewal.controller", "$base.api.brawlstars.implement.ExBrawlerRepository")` 는 빈 목록, `importRulesOf(base, "$base.batch.statistics.job", "$base.batch.statistics.implement.ExStatsTask")` 는 빈 목록.

- [ ] **Step 2: 실패를 확인한다.** `env -u SPRING_PROFILES_ACTIVE ./gradlew :architecture-test:test --tests '*SourceRulesTest'` → 새 규칙과 예제가 없어 실패.

- [ ] **Step 3: 구현한다.** 규칙 넷과 예제 파일. `SERVICE_TO_SERVICE` 는 클래스의 모든 생성자(`JavaClass.constructors` 의 `rawParameterTypes`)를 본다. Kotlin 의 기본값 생성자가 만드는 합성 인자(`Int`, `DefaultConstructorMarker`)는 앱 패키지 밖이라 저절로 빠진다. ArchUnit 이 읽은 `application` 클래스가 하나도 없으면 실패한다.

- [ ] **Step 4: README 를 맞춘다.** "여섯 확인의 결과" 다음에 "이동 단계에서 더한 검사" 절을 두고, 규칙 열한 개의 판정을 위 두 표의 말로 적는다. "알려진 한계"에 둘을 더한다: `SERVICE_TO_SERVICE` 는 생성자 주입만 본다(필드 주입·메서드 인자는 보지 않는다), import 규칙은 import 없이 전체 이름으로 쓴 참조를 놓친다(기존 한계와 같다). `Relations.kt` 의 `DATA_READ` 가 아직 쓰이지 않는다는 문장은 지운다(`DATA_OWNER` 가 쓴다).

- [ ] **Step 5: 통과를 확인한다.** `./gradlew :architecture-test:ktlintFormat :architecture-test:ktlintCheck` 뒤 `env -u SPRING_PROFILES_ACTIVE ./gradlew :architecture-test:test` → BUILD SUCCESSFUL.

- [ ] **Step 6: 커밋한다.**

```bash
git add imstargg-backend/architecture-test
git commit -m "test(architecture): 계층 방향 검사를 더한다"
```

---

## 2부: 옮기기

### Task 3: 옮기는 도구와 기준선

대응표를 검사하고, 앱 하나를 대응표대로 옮기는 도구를 만든다. 옮기기 전의 테스트 수를 적어 둔다. 운영 코드는 아직 그대로다.

**Files:**
- Create: `docs/superpowers/plans/2026-12-07-move-phase-apply.py`
- 읽기: `docs/superpowers/plans/2026-12-07-move-phase-mapping.tsv` (열: `module	source_set	current_path	target_package	target_path	basis	note`, 경로는 `imstargg-backend/` 부터. `basis` 가 `stay` 인 줄은 옮기지 않는다)

**Interfaces:**
- Produces: 저장소 루트에서 돌리는 세 명령. `python3 docs/superpowers/plans/2026-12-07-move-phase-apply.py --check`, `… --module <core-api|core-admin|core-worker|core-batch>`, `… --verify <모듈|all> [--base <커밋>]`.

`--check` 는 아래를 모두 보고, 하나라도 어긋나면 어긋난 줄을 모두 찍고 0 이 아닌 값으로 끝난다. 다 맞으면 `OK <줄 수> rows` 를 찍는다.

1. 네 앱의 `src/{main,test,testFixtures}/kotlin` 아래 git 이 추적하는 `.kt` 파일이 대응표에 한 번씩만 있고, 대응표에 없는 파일이 없다.
2. `target_path` 가 겹치지 않고, `target_path` 의 폴더가 `…/kotlin/` 뒤에 `target_package` 를 폴더로 펼친 것과 같다. `stay` 줄은 `target_path == current_path` 다.
3. `target_package` 가 `com.imstargg` 이거나 `com.imstargg.{앱}.{도메인|support|config}[.…]` 이고, 앱이 그 줄의 모듈과 맞는다(core-api → api 등). 도메인 패키지면 도메인 다음 마디가 그 앱의 계층이다(Global Constraints 의 앱별 계층).
4. 옮긴 뒤 전체 이름이 겹치지 않는다. 파일마다 최상위 선언 이름(클래스·인터페이스·object·typealias)과, 최상위 함수·속성이 있는 파일의 파사드 클래스 이름(`{파일 이름}Kt`)을 새 패키지에 붙여 네 앱 전체에서 센다.

`--module M` 은 모듈 M 의 줄만 적용한다. 알고리즘:

1. M 의 모든 파일(`stay` 포함, 세 소스 세트)을 읽어, 파일마다 지금 패키지와 최상위 선언 이름(위 4번의 것과 최상위 `fun`·`val`·`var` 의 이름, 확장 함수는 점 뒤 이름)을 모은다. `private` 최상위 선언은 다른 파일이 쓸 수 없으므로 뺀다(파일마다 있는 `private val log` 가 다른 파일의 import 로 더해지면 안 된다). 이것으로 `옛 전체 이름 → 새 전체 이름` 표와 `옛 패키지 → [(이름, 새 패키지)]` 표를 만든다.
2. M 의 모든 파일에 대해:
   - 옮기는 파일이면 `package` 줄을 `target_package` 로 바꾼다.
   - import 줄의 이름이 옮기는 선언의 옛 전체 이름이거나 그 뒤에 `.` 로 이어지면(중첩 타입, companion 멤버) 그 앞부분을 새 전체 이름으로 바꾼다. `as` 별칭은 그대로 둔다.
   - 옮기는 패키지를 가리키는 와일드카드 import 가 있으면 바꾸지 않고 파일과 줄을 찍은 뒤 0 이 아닌 값으로 끝난다(손으로 푼다).
   - 같은 옛 패키지에 있던 선언 가운데 새 패키지가 이 파일의 새 패키지와 다르고 이 파일이 직접 선언하지 않은 것의 이름이 본문(package·import 줄 밖)에 낱말로 나오면 `import 새패키지.이름` 을 더한다. 주석에만 나온 이름 때문에 쓰지 않는 import 가 더해질 수 있는데, 뒤의 `ktlintFormat` 이 지운다.
3. 내용을 쓴 뒤 옮기는 파일을 `git mv current_path target_path` 로 옮긴다(빈 폴더는 남기지 않는다).
4. 다른 모듈의 파일은 고치지 않는다. 네 앱은 서로 의존하지 않고, `architecture-test` 는 앱의 클래스를 import 하지 않는다.

`--verify X [--base B]` 는 옮기기만 했는지 대응표 기준으로 본다(git 의 이름 변경 감지에 기대지 않는다. 작은 파일은 package·import 줄만 바뀌어도 삭제와 추가로 잡힌다). `B` 의 기본값은 `HEAD`. 모듈 X(또는 `all` 이면 네 앱)의 옮기는 줄마다 `git show B:current_path` 와 작업 트리의 `target_path` 를 읽고, 둘 다에서 `package` 줄, `import` 줄, 빈 줄을 뺀 나머지를 줄 단위로 견준다. 다른 줄을 `target_path:줄번호` 와 함께 `- 옛 줄` / `+ 새 줄` 로 찍는다. 다른 곳이 없으면 아무것도 찍지 않는다. 끝 상태는 언제나 0 이다(무엇이 허용인지는 태스크가 정한다).

- [ ] **Step 1: 도구를 쓰고 `--check` 를 돌린다.** `python3 docs/superpowers/plans/2026-12-07-move-phase-apply.py --check` → `OK <대응표의 줄 수> rows`. 어긋나면 대응표를 고치지 말고 멈추고 알린다.

- [ ] **Step 2: 기준선을 잰다.** `imstargg-backend` 에서 `env -u SPRING_PROFILES_ACTIVE ./gradlew test --rerun-tasks` → BUILD SUCCESSFUL. 이어서 모듈마다 테스트 결과 파일의 `tests`·`skipped`·`failures`·`errors` 합을 센다.

```bash
cd imstargg-backend
for m in core/core-api core/core-admin core/core-worker core/core-batch architecture-test; do
  printf '%s ' "$m"
  cat "$m"/build/test-results/test/*.xml | grep -o 'tests="[0-9]*" skipped="[0-9]*" failures="[0-9]*" errors="[0-9]*"' \
    | awk -F'"' '{t+=$2;s+=$4;f+=$6;e+=$8} END {print "tests="t" skipped="s" failures="f" errors="e}'
done
```

  다섯 줄을 보고서와 실행 원장에 그대로 적는다. 앱 태스크(Task 4~7)가 같은 수와 견준다.

- [ ] **Step 3: 커밋한다.**

```bash
git add docs/superpowers/plans/2026-12-07-move-phase-apply.py
git commit -m "chore: 이동 단계의 파일 옮기는 도구를 더한다"
```

### 대응표에서 정한 것

대응표(`2026-12-07-move-phase-mapping.tsv`, 609줄 = 옮김 596 + 그대로 13)는 스펙 §2.4·§3·§4.2 의 규칙으로 정했다. 규칙만으로 정할 수 없던 93줄은 `basis=judgment` 이고 `note` 에 이유가 있다.

사용자가 정한 것(2026-12-07):

- core-api 의 `v1` 마디는 뺀다.
- 수집 쪽 코드(수집 전투·수집 대상 플레이어·수집 유형, 파티션 관리 잡 포함)는 `{앱}.brawlstars.{계층}.collection` 에 둔다.
- 역할이 정해지지 않은 순수 파일 가운데 배치 패치 집계의 저장·실행 보조 6개는 `domain`(§4.2), 외부 호출의 응답·예외 타입 4개는 `implement`(§4.1 3번)에 둔다.

계획을 쓴 조정자가 판정한 것(사용자 검토 대상):

- 하위 패키지는 지금 이름을 그대로 붙인다(`api.support.jpa`, `api.renewal.implement.sqs`, `batch.*.implement.task`, `admin.*.controller.support` 등). 스펙 §2.4 표는 하위 없이 적었지만 §2.1 의 하위 규칙을 따른다.
- 패키지에 도메인이 없는 core-api 응답 9개와 `SeasonController` 는 쓰는 곳으로 도메인을 정했다(통계 응답 5 → statistics, 시즌·버피 등 4와 시즌 컨트롤러 → brawlstars).
- 도메인 코드가 import 하는 설정 파일은 쓰는 도메인의 implement 로 보낸다: api `CloudFrontProperties` → `api.brawlstars.implement`, worker `PlayerRefreshScheduleProperties` → `worker.brawlstars.implement`, `CollectionBattleScheduleProperties` → `worker.brawlstars.implement.collection`, batch `CoreApiRestClientConfig` → `batch.renewal.implement.coreapi`. 예외 처리기만 쓰는 `ErrorLogger`·`FieldErrorResponse` 는 `api.config`.
- 배치의 경쟁전 시즌 캐시(`RankedSeasonCache`)는 쓰는 곳이 brawlstars 의 이벤트 동기화뿐이라 `batch.brawlstars.domain.battle`.
- §7 이 대응표에 맡긴 패치 집계 정의(`PatchStatsAggregations`)는 잡 구성 둘만 쓰는 Step 조립 정의라 `batch.statistics.job.patch`.
- 같은 이름의 운영 클래스가 없거나 여러 도메인이 쓰는 테스트·픽스처 16개는 시험 대상이나 많이 쓰는 곳을 따른다(`note` 참고).
- 검사를 스펙보다 넓히거나 좁힌 곳: `JPA_LAYER` 는 `jakarta.persistence` 에 더해 `org.springframework.data.jpa` 도 본다(Spring Data Commons 의 `org.springframework.data.domain` 은 보지 않는다). 계층 방향의 import 규칙 셋은 같은 도메인만 본다(다른 도메인은 `NON_PUBLIC` 이 짚는다). `SERVICE_TO_SERVICE` 는 생성자 주입만 본다.

미리 대 본 고정 목록(2026-12-07, 대응표대로 import 를 바꿔 import 규칙을 근사로 돌린 값. 실행에서 다시 뽑는다): 도메인 사이 17(`NON_PUBLIC` 15, `DIRECTION` 2), 소스 규칙 47(`OFFICIAL_API` 11, `TO_ENTRY_LAYER` 33, `ENTRY_TO_IMPLEMENT` 2, `DATA_OWNER` 1), SQL 파일 4, `SERVICE_TO_SERVICE` 0. 줄마다 §7-1~§7-15 와 §8.4 에 대응했고 §7 에 없는 위반은 나오지 않았다. 쓰기의 주인(호출 단위)은 돌리지 않았다. 스펙 §8.4 는 §7-6 의 캐시 지우기 1곳을 적고 있다.

진행 중인 브랜치(2026-12-07 확인): develop 에 합쳐지지 않은 원격 브랜치와 열린 PR 은 없다. 로컬 워크트리 브랜치 가운데 백엔드를 고친 것은 둘(`claude/asset-store-24ca3e` 11-20, `feature/combo-stats-correction` 11-11)이고 develop 보다 600커밋 넘게 뒤처져 있다.

### 앱 태스크(Task 4~7)의 공통 절차

앱 하나를 옮기는 태스크는 같은 단계를 밟는다. 태스크마다 다른 것(모듈, 손으로 고칠 줄, 고정 목록에 더할 것)은 그 태스크에 적는다.

1. `python3 docs/superpowers/plans/2026-12-07-move-phase-apply.py --module <모듈>` → 0 으로 끝나고 옮긴 파일 수가 태스크에 적은 수와 같다.
2. 태스크에 적은 손으로 고칠 줄을 고친다. 그 밖의 줄은 고치지 않는다.
3. `imstargg-backend` 에서 `./gradlew :core:<모듈>:ktlintFormat` 뒤 `./gradlew :core:<모듈>:compileTestKotlin` → 성공. 실패하면 도구가 놓친 import 를 더하는 것만 한다(파일 내용을 바꾸지 않는다). 도구가 같은 원인으로 둘 넘게 놓치면 도구를 고치고 그 모듈을 처음부터 다시 옮긴다. 되돌리기는 `git reset -q HEAD -- imstargg-backend/core/<모듈>`, `git checkout -- imstargg-backend/core/<모듈>`, `git clean -fd imstargg-backend/core/<모듈>` 순서다(`git mv` 로 스테이지된 이름 변경까지 되돌린다). 그 뒤 1번부터.
4. `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:<모듈>:test --rerun-tasks` → 성공하고, Task 3 의 셈법으로 센 그 모듈의 `tests`·`skipped` 가 기준선과 같다.
5. 운영 검사를 돌린다: `env -u SPRING_PROFILES_ACTIVE ./gradlew :architecture-test:test --tests '*ProductionArchitectureTest'`. 실패 메시지의 `added` 줄을 `ProductionPinnedViolations.kt` 의 해당 목록에 더하고, `vanished` 줄(옮겨서 출발 파일 경로가 바뀐 SQL 파일 등)은 새 경로로 바꾼다. 더하는 줄마다 위에 주석으로 이유를 단다. 이유는 아래 "§7 과 규칙의 대응"의 줄 번호(`// §7-3: …`)다. 대응에 없는 위반은 `// §7 에 없음: <한 구절>` 로 달고, 보고서의 "§7 에 없는 위반" 절에 모두 적는다(상태는 DONE_WITH_CONCERNS).
6. 옮기기만 했는지 본다: `python3 docs/superpowers/plans/2026-12-07-move-phase-apply.py --verify <모듈>` 의 출력이 태스크에 적은 줄과 정확히 같다(손으로 고칠 줄이 없으면 비어 있다).

7. 백엔드 전체: `./gradlew ktlintCheck` 뒤 `env -u SPRING_PROFILES_ACTIVE ./gradlew test` → BUILD SUCCESSFUL.
8. 커밋한다: `refactor(<모듈>): 패키지를 도메인 중심 구조로 옮긴다`.

### §7 과 규칙의 대응

운영 검사가 짚는 위반을 스펙 §7 의 줄과 맞춘 표다. 고정 목록의 주석은 이 번호를 쓴다. 옮긴 뒤의 규칙 이름으로 적었다.

| 번호 | §7 의 줄 | 걸리는 규칙(목록) |
|---|---|---|
| §7-1 | core-api 의 갱신 Service 가 brawlstars 의 Repository 3개를 주입받는다 | `NON_PUBLIC`(도메인 사이) 3건 |
| §7-2 | 워커의 갱신 실행 Service 2개가 brawlstars 의 점검 확인·점검 등록·반영·삭제 표시 컴포넌트를 부른다 | `NON_PUBLIC`(도메인 사이) |
| §7-3 | 워커의 갱신 실행 Service 2개가 공식 API 를 직접 부른다 | `OFFICIAL_API`(소스 규칙) |
| §7-4 | 배치의 브롤러·모드 감지 태스크 2개(operation)가 공식 API 를 부른다 | `OFFICIAL_API`(소스 규칙) |
| §7-5 | 워커의 플레이어 갱신 실행 Service 가 brawlstars 의 수집 컴포넌트를 부른다 | `NON_PUBLIC`(도메인 사이) |
| §7-6 | 워커의 플레이어 반영 컴포넌트가 statistics 의 캐시를 지운다 | `DATA_OWNER`(소스 규칙), `WRITE_CACHE`(쓰기) |
| §7-7 | 워커의 플레이어 갱신 실행 Service 가 brawlstars 의 전투 생성 코드를 만든다 | `NON_PUBLIC`(도메인 사이) |
| §7-8 | 워커의 brawlstars Service 2개가 공식 API 클라이언트를 부른다 | `OFFICIAL_API`(소스 규칙) |
| §7-9 | 워커의 스케줄러 1개(수집 유형 다시 읽기)가 implement 를 부른다 | `ENTRY_TO_IMPLEMENT`(소스 규칙) |
| §7-10 | 배치의 operation 잡 구성 2개가 brawlstars 의 `job` 에 있는 공식 API 태스크릿을 만든다 | `NON_PUBLIC`(도메인 사이) |
| §7-11 | 배치의 operation 태스크 3개와 Writer 1개가 잡 구성의 상수를 쓴다 | `TO_ENTRY_LAYER`(소스 규칙) |
| §7-12 | 관리자의 이미지 컨트롤러가 이미지 대상을 읽는 컴포넌트의 상수를 읽는다 | `ENTRY_TO_IMPLEMENT`(소스 규칙) |
| §7-13 | 관리자의 Service 가 응답·요청 타입을 import 한다 | `TO_ENTRY_LAYER`(소스 규칙) |
| §7-14 | 배치의 패치 집계 정의 파일이 잡 이름 상수를 쓴다 | 대응표가 이 파일을 `batch.statistics.job.patch` 에 두어 걸리지 않는다. 걸리면 §7 에 없음으로 적는다 |
| §7-15 | 배치의 수집 대상 플레이어 잡(brawlstars)이 statistics 의 전투 조립기와 전투 모델을 쓴다 | `DIRECTION`(도메인 사이) |
| §8.4 | 문자열 SQL 을 쓰는 파일 넷(`PartitionManageJobConfig`, `PatchStatsWriter`, `PostgresAdvisoryLockTemplate`, `CollectionBattleTeamPlayerJdbcRepository`) | `STRING_SQL`(SQL 파일) |

### Task 4: worker 옮기기와 운영 검사 켜기

**Files:**
- 옮김: 대응표의 `core-worker` 줄(운영 35, 테스트 22)
- 손으로 고침: `CollectionEventModeSnapshot.kt` 의 KDoc 한 줄 — `[CollectionEventModeReloadScheduler][com.imstargg.core.worker.schedule.CollectionEventModeReloadScheduler]` 의 전체 이름을 대응표의 새 패키지(`com.imstargg.worker.brawlstars.schedule.collection`)로 바꾼다
- Create: `imstargg-backend/architecture-test/src/test/kotlin/com/imstargg/architecture/ProductionArchitectureTest.kt`
- Create: `imstargg-backend/architecture-test/src/test/kotlin/com/imstargg/architecture/ProductionPinnedViolations.kt`

**Interfaces:**
- Consumes: Task 1·2 의 `sourceRuleViolations`, `undeclaredDomains`, 기존 `crossDomainViolations`, `writeOwnerViolations`, `sqlWriteFiles`, `assertPinned`.
- Produces:
  - `const val PRODUCTION_BASE_PACKAGE = "com.imstargg"`
  - `val PRODUCTION_APP_SOURCE_ROOTS = listOf("/core/core-api/src/main/kotlin/", "/core/core-admin/src/main/kotlin/", "/core/core-worker/src/main/kotlin/", "/core/core-batch/src/main/kotlin/")`
  - `val PRODUCTION_SQL_SOURCE_ROOTS = PRODUCTION_APP_SOURCE_ROOTS + "/infrastructure/db-core/src/main/kotlin/"`
  - `ProductionPinnedViolations.kt` 의 `val PINNED_CROSS_DOMAIN: Set<Violation>`, `val PINNED_SOURCE_RULES: Set<Violation>`, `val PINNED_WRITE_OWNER: Set<Violation>`, `val PINNED_SQL_WRITE_FILES: Set<Violation>`. 뒤 태스크가 줄을 더한다.

`ProductionArchitectureTest` 의 테스트(앞의 셋은 앱이 하나라도 옮겨진 뒤에만 돈다. 옮겨진 앱이 없으면 `readApps` 가 실패한다):

- `운영의 도메인 사이 위반은 고정 목록과 같다`: `assertPinned(crossDomainViolations(PRODUCTION_BASE_PACKAGE, PRODUCTION_APP_SOURCE_ROOTS), PINNED_CROSS_DOMAIN)`
- `운영의 소스 규칙 위반은 고정 목록과 같다`: `assertPinned(sourceRuleViolations(PRODUCTION_BASE_PACKAGE, PRODUCTION_APP_SOURCE_ROOTS), PINNED_SOURCE_RULES)`
- `운영의 쓰기 위반은 고정 목록과 같다`: `assertPinned(writeOwnerViolations(PRODUCTION_BASE_PACKAGE), PINNED_WRITE_OWNER)`
- `운영에서 SQL 로 쓰는 파일은 고정 목록과 같다`: `assertPinned(sqlWriteFiles(PRODUCTION_SQL_SOURCE_ROOTS), PINNED_SQL_WRITE_FILES)`
- `운영의 도메인은 모두 허용 관계가 선언돼 있다`: `assertThat(undeclaredDomains(PRODUCTION_BASE_PACKAGE)).isEmpty()`

- [ ] **Step 1~4:** 공통 절차 1~4. 옮긴 파일 수는 57(운영 35, 테스트 22).
- [ ] **Step 5: 운영 검사를 만든다.** 위 두 파일을 만들고 네 목록을 비운 채 돌려 실패를 본 뒤, 공통 절차 5 대로 채운다. 이 시점에 짚히는 것은 worker 의 위반과 SQL 파일 넷이다. 대응상 worker 에서 나와야 하는 것: §7-2, §7-3, §7-5, §7-6, §7-7, §7-8, §7-9, §8.4 의 넷(배치·db-core 의 파일은 아직 옛 경로).
- [ ] **Step 6:** 공통 절차 6. 출력은 `CollectionEventModeSnapshot.kt` 주석의 `-`·`+` 한 쌍이다.
- [ ] **Step 7~8:** 공통 절차 7·8. `architecture-test` 의 두 파일도 함께 커밋한다.

### Task 5: admin 옮기기

**Files:**
- 옮김: 대응표의 `core-admin` 줄(운영 77, 테스트 14)
- 손으로 고칠 줄: 없다. `ImageStorageServiceExtensions.kt` 의 로거 이름 문자열 `"com.imstargg.core.admin.application.ImageStorageCleanup"` 은 그대로 둔다(스펙 §9.1).
- Modify: `ProductionPinnedViolations.kt`

- [ ] **Step 1~4:** 공통 절차 1~4. 옮긴 파일 수는 91.
- [ ] **Step 5:** 공통 절차 5. 대응상 admin 에서 나와야 하는 것: §7-12, §7-13.
- [ ] **Step 6:** 공통 절차 6. 출력은 비어 있다.
- [ ] **Step 7~8:** 공통 절차 7·8.

### Task 6: batch 옮기기

**Files:**
- 옮김: 대응표의 `core-batch` 줄(운영 124, 테스트 78)
- 손으로 고침: KDoc 의 전체 이름 두 줄을 대응표의 새 패키지로 바꾼다.
  - `PatchStatsTable.kt` 의 `[com.imstargg.core.batch.domain.statistics.patch.PatchStatsCount]`
  - `PatchStatsAggregator.kt` 의 `[com.imstargg.core.batch.domain.statistics.StatsBotBattlePolicy]`
- Modify: `ProductionPinnedViolations.kt`

- [ ] **Step 1~4:** 공통 절차 1~4. 옮긴 파일 수는 202.
- [ ] **Step 5:** 공통 절차 5. 대응상 batch 에서 나와야 하는 것: §7-4, §7-10, §7-11, §7-15. §8.4 의 `PartitionManageJobConfig`·`PatchStatsWriter` 는 `vanished`(옛 경로)와 `added`(새 경로)로 나오므로 경로를 바꾼다.
- [ ] **Step 6:** 공통 절차 6. 출력은 두 주석의 `-`·`+` 두 쌍이다.
- [ ] **Step 7~8:** 공통 절차 7·8.

### Task 7: api 옮기기와 통계 캐시 키 버전

**Files:**
- 옮김: 대응표의 `core-api` 줄(운영 185, 테스트 61)
- 손으로 고침: Redis 통계 캐시 키의 버전 여섯을 하나씩 올린다(값과 함께 저장된 클래스 이름이 바뀌므로. 스펙 §9.1). 파일은 옮긴 뒤의 자리다.
  - `StatisticsPatchRepositoryWithCache`: `'v1:statisticsPatches'` → `'v2:statisticsPatches'`
  - `BattleRankStatisticsRepositoryWithCache`: `'v2:brawlerRankStats:'` → `'v3:brawlerRankStats:'`
  - `BattleResultStatisticsRepositoryWithCache`: `'v6:brawlerResultStats:'` → `'v7:…'`, `'v4:brawlerPairResultStats:'` → `'v5:…'`, `'v2:brawlerTrioResultStats:'` → `'v3:…'`, `'v4:brawlerEnemyResultStats:'` → `'v5:…'`
  - `StatisticsCacheKeyTest`: 같은 여섯 값
- Modify: `ProductionPinnedViolations.kt`

- [ ] **Step 1: 키 고정 테스트부터 바꾼다.** 공통 절차 1 로 옮긴 뒤, `StatisticsCacheKeyTest` 의 여섯 값을 새 버전으로 바꾸고 `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-api:test --tests '*StatisticsCacheKeyTest'` → 실패(운영 키가 아직 옛 버전).
- [ ] **Step 2:** 운영 키 여섯을 바꾸고 같은 테스트 → 통과.
- [ ] **Step 3~4:** 공통 절차 3·4. 옮긴 파일 수는 246.
- [ ] **Step 5:** 공통 절차 5. 대응상 api 에서 나와야 하는 것: §7-1.
- [ ] **Step 6:** 공통 절차 6. 출력은 키 여섯 줄의 `-`·`+` 여섯 쌍(운영)과 테스트의 여섯 쌍이다.
- [ ] **Step 7~8:** 공통 절차 7·8.

### Task 8: 네 앱 모두 읽힘과 전체 확인

**Files:**
- Modify: `imstargg-backend/architecture-test/src/test/kotlin/com/imstargg/architecture/ProductionArchitectureTest.kt`

- [ ] **Step 1: 단언을 더한다.** 테스트 `운영은 네 앱을 모두 읽는다`: `readApps(PRODUCTION_BASE_PACKAGE)` 의 `modules.keys` 가 `api`·`admin`·`worker`·`batch` 와 같고 `skipped` 가 비어 있다. → `env -u SPRING_PROFILES_ACTIVE ./gradlew :architecture-test:test` 통과.
- [ ] **Step 2: 옮기기만 했는지 전체로 본다.** Task 3 의 커밋을 `BASE3` 라 할 때, `python3 docs/superpowers/plans/2026-12-07-move-phase-apply.py --verify all --base BASE3` 의 출력이 Task 4·6·7 에 적은 줄의 합(주석 세 쌍, 캐시 키 여섯 쌍, 테스트의 여섯 쌍)과 정확히 같다.
- [ ] **Step 3: 옛 패키지 이름이 남지 않았는지 본다.**
  - 저장소 전체에서 `git grep -nE 'com\.imstargg\.core([^.]|\.[a-z]+|$)' -- . ':!docs/superpowers' | grep -v 'com\.imstargg\.core\.enums'` → `ImageStorageServiceExtensions.kt` 의 로거 이름 한 줄만 남는다(`core.` 뒤에 마디가 없는 문자열, 배포 값·프런트·설정 파일까지 본다).
  - `ls -d imstargg-backend/core/core-{api,admin,worker,batch}/src/*/kotlin/com/imstargg/core 2>/dev/null` → 출력 없음.
- [ ] **Step 4: 테스트 수를 견준다.** `env -u SPRING_PROFILES_ACTIVE ./gradlew test --rerun-tasks` 뒤 Task 3 의 셈법. 네 앱의 `tests`·`skipped` 가 기준선과 같고, `architecture-test` 는 기준선보다 이 계획이 더한 테스트 수만큼 많다.
- [ ] **Step 5: §7 대조를 적는다.** 보고서에 §7-1~§7-15 와 §8.4 마다 고정 목록의 줄 수를 적고, 줄이 없는 §7 항목과 `// §7 에 없음` 줄을 따로 모은다.
- [ ] **Step 6: 커밋한다.** `test(architecture): 운영에서 네 앱을 모두 읽는지 단언한다`

### Task 9: 문서

스펙 §10 의 '이동' 행을 문서에 옮긴다. DOMAIN.md 는 이 태스크의 구현자가 고치지 않는다(아래 Step 4).

**Files:**
- Modify: `imstargg-backend/AGENTS.md`
- Modify: `imstargg-backend/architecture-test/README.md`
- Modify: `imstargg-backend/docs/worker-concurrency-strategy.md`, `imstargg-backend/docs/stats-battle-data-strategy.md`

- [ ] **Step 1: AGENTS.md 를 고친다.** 바꾸는 곳과 담을 내용:
  - 모듈 구조 트리와 Module Dependencies: `architecture-test/`(구조 검사 전용, 배포하지 않음, 네 앱을 테스트 클래스패스에 싣는다)를 더한다. Build & Test Commands 에 `env -u SPRING_PROFILES_ACTIVE ./gradlew :architecture-test:test` 와 "새 위반은 실패한다, 고정 목록(`ProductionPinnedViolations.kt`)은 줄어들기만 한다"를 더한다.
  - Key Patterns 의 "패키지": `com.imstargg.{앱}.{도메인}.{계층}[.{하위}]`, 앱·도메인 이름, 앱 다음 자리 규칙, 앱별 계층(Global Constraints 의 줄), 루트 패키지에 남는 Application·테스트 베이스.
  - "Application Layer Repository": Service 는 같은 도메인의 implement(Repository·`*WithCache`·메시지 발행·외부 호출)를 거친다. api 에서 JPA·db-core·redis-core 는 implement 만 import 한다. 관리자·워커·배치는 db-core 를 `domain` 밖 어디서나 쓰고, 워커의 redis-core 는 implement 만.
  - "Service ↛ Service 의존 금지": "다른 도메인의 Repository 를 직접 주입" 부분을 바꾼다. 다른 도메인은 자기 implement 에서 그 도메인의 Service 로 부른다(관계 표에 '동기 호출'이 있는 방향만). 다른 도메인의 implement·진입 계층은 쓰지 않는다. 다른 도메인의 데이터는 db-core·redis-core 의 그 패키지를 '데이터 읽기'가 있는 방향에서 읽기만 하고, 쓰기는 주인 도메인만 한다.
  - "QueryComposer": 자리를 `api.statistics.controller.query` 로. 다른 도메인의 Service 는 `controller.query`(하위 포함)에서만, 응답 타입은 `controller`(하위 포함) 어디서나, 모두 관계 표의 방향 안에서.
  - "Bounded Context & 도메인 모델": 순수 도메인 객체는 쓰는 앱의 `{앱}.{d}.domain`, `domain` 이 import 할 수 있는 것(Global Constraints 의 표), 앱 사이 공유는 core-enum 뿐. 워커의 엔티티를 보유한 작업 모델은 `implement`. 페이지 변환은 `api.support`.
  - Test Code Conventions 의 "application 패키지의 Repository" → "implement 의 Repository".
- [ ] **Step 2: README 를 고친다.** "운영에 켠 검사" 절: `ProductionArchitectureTest` 의 다섯 테스트, 네 목록과 주석 규칙(§7 번호), 목록을 고치는 때(위반을 풀면 지운다, 새 위반은 목록에 넣지 않고 고친다). "알려진 한계"의 "`crossDomainViolations` 는 건너뛴 앱을 결과에 담지 않는다"와 "`controller.query` 만 … `controller.v1.query`" 두 줄을 지운다(네 앱 단언이 생겼고, `v1` 을 뺐다).
- [ ] **Step 3: 문서의 옛 패키지 경로를 고친다.** `worker-concurrency-strategy.md:106` 의 `application/renewal`, `stats-battle-data-strategy.md:205·263·363` 의 `domain/statistics` 를 대응표의 새 패키지로. `imstargg-frontend/src/api/types.ts` 첫 줄 주석의 `com.imstargg.core.api.controller.v1.response.*` 를 `com.imstargg.api.{도메인}.controller.response.*` 로(주석만, 프런트 코드는 바꾸지 않는다).
- [ ] **Step 4: DOMAIN.md 는 조정자가 고친다.** 구현자는 손대지 않는다. 조정자가 superdomain 의 domain 스킬(수정 모드)로 사용자 확인을 받아 같은 브랜치에서 고친다: 네 도메인의 `패키지:` 줄 전부(스펙 §10), '의존으로 세지 않는 코드'에서 core-api 의 `query`, core-admin 의 컨트롤러, core-batch 의 Job 구성을 뺀다(core-enum 은 남는다).
- [ ] **Step 5: 커밋한다.** `docs(backend): 이동 단계의 규칙을 AGENTS.md 와 문서에 옮긴다`
