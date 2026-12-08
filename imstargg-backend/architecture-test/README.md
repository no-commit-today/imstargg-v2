# architecture-test

도메인 중심 구조(스펙 §8)의 검사 도구가 이 저장소에서 도는지 확인하는 테스트 전용 모듈이다. 운영 코드는 읽기만 하고, 어느 모듈도 이 모듈에 의존하지 않는다.
`src/main` 에는 위반과 허용 사례를 일부러 섞은 예제(`com.imstargg.archexample`)만 있고, 검사는 `src/test/kotlin/com/imstargg/architecture/` 에 있다.
예제는 검사의 회귀 테스트다. 검사가 예제에서 정해진 위반을 정확히 내고(기대 목록과 양쪽으로 대조) 허용 사례는 내지 않음을 확인한다.
이동 단계 문서는 이 파일을 근거로 쓴다(스펙 §9.1 "여섯 확인에서 정해지는 것").

## 사용 도구

- Spring Modulith 2.1.1(`springModulithVersion`), Konsist 0.17.3(`konsistVersion`). 둘 다 `gradle.properties` 에 있다.
- Java 25, Kotlin 2.3.21, Gradle 9.9.1 에서 그대로 해석되고 돈다. 힙을 늘릴 필요는 없었다.
- Modulith 의 BOM 은 이 모듈의 `build.gradle.kts` 안에서만 건다. 루트에 걸면 배포하는 세 앱의 의존 관리에도 걸린다.
- Modulith 가 싣고 오는 ArchUnit 1.4.2 로 클래스 파일의 호출을 읽는다.

## 여섯 확인의 결과

모두 같은 예제와 같은 기대 목록으로 통과했다.

1. 모듈 가르기: Modulith
   - 앱(`api`·`admin`·`worker`·`batch`)마다 `ApplicationModules.of("{바탕}.{앱}")`. 앱의 바로 아래 패키지에서 `support`·`config` 를 뺀 것이 도메인 모듈이다.
   - 가르는 규칙은 테스트 쪽 `DomainModuleDetectionStrategy` 이고 `src/test/resources/application.yml` 의 `spring.modulith.detection-strategy` 로 등록한다. 운영 코드에 Modulith 애노테이션을 두지 않는다.
2. 공개 범위 열기: Modulith 의 named interface
   - 다른 도메인이 볼 수 있는 것은 도메인 아래 첫 마디가 `domain`·`application` 인 패키지(하위 포함)와, `controller` 아래에서 마지막 마디가 `response` 인 패키지다. `request` 는 공개가 아니다.
   - 위 패키지를 named interface 로 만들어 Modulith 가 공개로 판정하게 한다. 예제에 공개 표시(애너테이션, `package-info`)를 달지 않는다.
   - 도메인 루트(`{앱}.{도메인}` 바로 아래)에 둔 타입은 공개가 아니다. Modulith 는 바탕 패키지를 이름 없는 인터페이스로 늘 더해 그 타입을 노출로 보지만, `isPublicType` 이 덮는다. 공개 판단은 이 함수 하나로 한다.
   - 응답 패키지의 정의는 `isResponsePackage` 하나이고 공개 판정과 응답 사용 규칙이 같이 쓴다.
3. 도메인 사이 규칙 다섯(`CrossDomainRule` 의 차례): Modulith 둘, Konsist 셋. 예제의 위반 열두 건을 정확히 낸다.
   - Modulith 가 클래스 파일의 의존을 `(출발 클래스, 대상 클래스)` 로 준다(`getDirectDependencies`). `DIRECTION`(관계 표에 없는 방향), `NON_PUBLIC`(공개가 아닌 타입 사용). 제네릭 타입 인자로만 쓴 의존도 ArchUnit 1.4.2 에서 설정 없이 잡힌다.
   - Konsist 가 파일의 package·import 를 읽어 `SERVICE_SYNC_CALL`(동기 호출 방식이 없는 방향에서 다른 도메인 `application` 사용), `SERVICE_CALLER`(`implement`·`controller.query` 가 아닌 곳에서 다른 도메인 `application` 사용), `RESPONSE_USER`(`controller` 가 아닌 곳에서 다른 도메인의 응답 사용).
   - 허용 관계는 `Relations.kt` 에 한 번만 적는다(`DATA_READ` 는 이동 단계의 `DATA_OWNER` 검사가 쓴다): `renewal → brawlstars`(동기 호출·데이터 읽기), `renewal → statistics`(동기 호출), `statistics → brawlstars`(동기 호출·데이터 읽기), `operation → brawlstars`(데이터 읽기).
   - 출발 파일: 클래스 파일에서는 `패키지 경로/SourceFile 속성`, 파일에서는 `package 지시문 경로/파일 이름`. 중첩·람다·최상위 함수 클래스도 SourceFile 속성 덕에 바깥 파일로 모인다. 속성이 없으면 추측하지 않고 실패한다.
   - 대상: 타입의 전체 이름. Modulith 쪽 `Outer$Inner` 는 import 와 맞추려 `Outer.Inner` 로 바꾼다.
   - **한 (출발 파일, 대상 타입)에는 규칙 하나만 적는다.** 두 도구에서 모은 뒤 `CrossDomainRule` 선언 차례가 가장 앞선 하나만 남긴다(`DIRECTION` → `NON_PUBLIC` → `SERVICE_SYNC_CALL` → `SERVICE_CALLER` → `RESPONSE_USER`). 차례는 이 한 곳에서만 정한다.
4. 다른 도메인의 저장소·캐시·엔티티에 쓰는 호출: ArchUnit 1.4.2 의 `methodCallsFromSelf`(`ClassFileImporter`). 예제의 위반 일곱.
   - 대상은 호출부에 적힌 타입이다(`repo.save(x)` 의 `repo` 가 선언된 타입). 속성 대입은 `setXxx` 호출로 읽힌다.
   - 출발 코드의 도메인은 앱 패키지 아래 도메인 마디(`placeOf`), 인프라 타입의 도메인은 `infrastructure.db.core.`·`infrastructure.redis.core.` 바로 뒤 마디다. 둘이 다르면 다른 도메인이다.
   - 읽기·쓰기를 가르는 메서드 이름 규칙(계획의 이름 표를 바꿨다. 아래 "계획에서 달라진 것"):
     - 엔티티(`@Entity`·`@MappedSuperclass`·`@Embeddable`): 반환 타입이 `void`(Unit)면 쓰기(`WRITE_ENTITY`), 값을 돌려주면 읽기. 이름 목록은 없다.
     - 캐시 저장소: `redis.core` 아래 모든 타입(이름 무관). `find`·`exists`·`count`·`get` 으로 시작하면 읽기, 그 밖은 쓰기(`WRITE_CACHE`).
     - 저장소: `db.core` 아래 이름이 `Repository` 로 끝나는 타입. `find`·`exists`·`count`·`get`·`aggregate` 로 시작하면 읽기, 그 밖은 쓰기(`WRITE_REPOSITORY`).
   - 위반은 `(규칙, 출발 파일, 타입#메서드)` 다.
   - 운영 코드에 대 본 결과(던져 버린 프로브, 테스트로 남기지 않았다): 네 앱이 `db.core`·`redis.core` 타입에 부르는 호출 가운데
     - 엔티티 쓰기: `check`·`uncheck`·`delete`·`restore`·`markBattleLogUnavailable`·`update`·`updateContent`·`updateType`, 그리고 상태 전이 `toCompleted`·`toExecuting`·`toFailed`·`toNotFound`·`toDeleted`·`toPending`(20개 호출 지점). `getXxx`·`rankCounts` 는 읽기로 풀렸다. `@MappedSuperclass`·`@Embeddable` 에는 쓰기 호출이 없었다.
     - 저장소 쓰기: `delete`·`deleteById`·`deleteAllByTypeAndBrawlStarsId`·`deleteAllInBatch`·`deleteByBrawlerBrawlStarsIdAndType`·`deleteByTypeAndBrawlStarsId`·`flush`·`save`·`saveAll`·`saveAllAndFlush`. `aggregatePlayerBrawlerResults` 는 읽기로 풀렸다. 오분류로 보이는 것은 없었다.
     - 캐시 쓰기: `PlayerBrawlerStatsCacheStore` 의 `evict`(스펙 §8.4 가 알려 둔 1곳. 출발 클래스 이름이 빈 익명 클래스 호출 포함)와 `put`. `find` 는 읽기. 이름이 `Store` 여도 `redis.core` 라서 잡힌다.
5. QueryDSL 쓰기: Konsist 로 파일의 import 와 본문을 본다. 예제의 `QUERYDSL_WRITE` 는 `ExStatsEraser` 한 파일이다.
   - `JPAUpdateClause`·`JPADeleteClause`·`SQLUpdateClause`·`SQLDeleteClause`·`SQLInsertClause` 를 import 하거나, `JPAQueryFactory`·`SQLQueryFactory` 를 import 하고 본문에 `.update(`·`.delete(`·`.insert(` 가 있으면 걸린다.
6. 문자열 SQL: 같은 방법. 예제의 `STRING_SQL` 은 `ExStatsBulkWriter` 한 파일이다. 파일 단위라 대상은 빈 문자열이다.
   - `org.springframework.jdbc` 를 import 하거나, 본문에 `createNativeQuery(`·`prepareStatement(`·`nativeQuery = true` 가 있으면 걸린다.
   - 운영 코드(네 앱 + `db-core` 의 `src/main/kotlin`)에 대 본 결과(테스트로 남기지 않았다): `STRING_SQL` 넷, `QUERYDSL_WRITE` 0.
     - `PartitionManageJobConfig`, `PatchStatsWriter`, `PostgresAdvisoryLockTemplate`, `CollectionBattleTeamPlayerJdbcRepository`
     - 스펙 §8.4 는 셋으로 적었고 잠금 템플릿(`PostgresAdvisoryLockTemplate`)이 빠져 있었다.

고정 목록 비교는 `assertPinned`/`comparePinned` 가 한다. 새 위반(added)과 사라진 항목(vanished)을 양쪽으로 보고, 실패 메시지는 개수와 함께 정렬해 한 줄에 위반 하나씩 적는다. 운영에서 알려진 위반을 이 방식으로 고정한다.

## 이동 단계에서 더한 검사

`SourceRules.kt` 의 `SourceRule` 열두 개. 위반은 `(규칙, 출발 파일, 대상)` 이고, 한 (출발 파일, 대상)에는 선언 차례가 앞선 규칙 하나만 남는다. 앞의 여덟은 import 와 패키지 자리, 뒤의 넷은 계층 방향이다.

| 규칙 | 판정 |
|---|---|
| `APP_NEXT_SEGMENT` | 앱 이름 다음 자리에 도메인·`support`·`config` 가 아닌 패키지(또는 앱 바로 아래 파일)가 온다. 대상은 어긋난 패키지 |
| `DOMAIN_NEXT_SEGMENT` | `{앱}.{도메인}` 바로 아래 파일이거나, 도메인 다음 마디가 그 앱의 계층(`api`·`admin` 은 `controller`·`application`·`implement`·`domain`, `worker` 는 `consumer`·`schedule`·`application`·`implement`·`domain`, `batch` 는 `job`·`implement`·`domain`)이 아니다. 계층 아래 하위 마디는 무엇이든 된다. 대상은 그 파일의 패키지 |
| `SUPPORT_TO_DOMAIN` | `support` 가 도메인 패키지를 import 한다 |
| `TO_CONFIG` | 도메인과 `support` 가 `config` 를 import 한다 |
| `DOMAIN_PURITY` | `domain` 패키지가 Kotlin·JDK 표준 라이브러리, core-enum, `support:datetime`, 같은 앱의 `domain` 밖을 import 한다 |
| `JPA_LAYER` | `api` 에서 JPA·db-core·redis-core 를, 워커에서 redis-core 를 `implement` 밖에서 import 한다 |
| `OFFICIAL_API` | 공식 API 클라이언트를 brawlstars 밖에서(워커와 배치는 brawlstars 의 `implement` 밖에서) import 한다 |
| `DATA_OWNER` | `{d}` 의 코드가 관계 표에 '데이터 읽기'가 없는 다른 도메인의 db-core·redis-core 패키지를 import 한다 |
| `IMPLEMENT_TO_OWN_SERVICE` | `{앱}.{d}.implement` 와 하위 파일이 `{앱}.{d}.application` 으로 시작하는 import 를 한다(같은 도메인) |
| `ENTRY_TO_IMPLEMENT` | `{앱}.{d}.{controller\|consumer\|schedule}` 와 하위 파일이 `{앱}.{d}.implement` 로 시작하는 import 를 한다(같은 도메인). 배치의 `job` 은 뺀다 |
| `TO_ENTRY_LAYER` | `{앱}.{d}.{application\|implement}` 와 하위 파일이 `{앱}.{d}.{controller\|consumer\|schedule\|job}` 으로 시작하는 import 를 한다(같은 도메인) |
| `SERVICE_TO_SERVICE` | `{앱}.{d}.application` 과 하위 패키지의 클래스가 생성자 인자로 같은 앱의 어느 도메인이든 `application` 과 하위 패키지의 클래스(자기 자신 제외)를 받는다. ArchUnit 이 읽고, 대상은 인자 타입의 전체 이름이다 |

- 계층 방향 앞의 셋은 같은 도메인만 본다. 다른 도메인의 `implement`·진입 계층은 도메인 사이 규칙(`NON_PUBLIC`)이 이미 짚는다.
- Service 끼리의 의존은 같은 패키지에서 import 없이 쓸 수 있어 import 가 아니라 생성자 인자로 본다. 자기 자신에는 중첩·람다 클래스가 받는 바깥 클래스를 포함한다.
- 읽은 `application` 클래스가 하나도 없으면 실패한다.

## 운영에 켠 검사

`ProductionArchitectureTest` 의 여덟 테스트가 운영 코드(`com.imstargg`, 네 앱)에 검사를 건다. 새 위반은 실패하고, 알려진 위반은 `ProductionPinnedViolations.kt` 의 고정 목록과 양쪽으로 대조한다.

| 테스트 | 목록 |
|---|---|
| 도메인 사이 위반 | `PINNED_CROSS_DOMAIN` (0) |
| 소스 규칙 위반 | `PINNED_SOURCE_RULES` (0) |
| 쓰기 위반 | `PINNED_WRITE_OWNER` (0) |
| SQL 로 쓰는 파일 | `PINNED_SQL_WRITE_FILES` (4) |
| 허용 관계 선언 | 코드의 도메인마다 선언돼 있어야 한다(`undeclaredDomains`) |
| 앱 루트의 파일 자리 | 네 앱의 루트(`core-api`→`api` 등)에서 읽은 Kotlin 파일의 패키지가 `com.imstargg.{앱}` 과 하위이거나, `com.imstargg` 이면서 파일 이름이 `Application.kt` 로 끝나야 한다(`misplacedAppFiles`). 앱 패키지 밖(옛 패키지·다른 앱·루트의 다른 파일)은 소스 규칙이 보지 못해 이 테스트가 본다 |
| 네 앱 읽힘 | `api`·`admin`·`worker`·`batch` 모듈을 모두 읽고 건너뛴 앱이 없어야 한다 |
| Modulith `verify()` | 앱마다 `ApplicationModules.verify()` 가 통과해야 한다(순환, 비공개 패키지 접근). 해소 단계의 끝 조건이다(스펙 §9.2) |

- 목록의 줄마다 `// §7-N:` 주석으로 이유를 단다. 번호는 이동 단계 계획 문서(`docs/superpowers/plans/2026-12-07-move-phase.md`)의 "§7 과 규칙의 대응" 표가 정한다(스펙 §7 의 표에는 번호가 없다). SQL 로 쓰는 파일의 목록(`PINNED_SQL_WRITE_FILES`)만 `// §8.4:` 로 스펙 §8.4 를 가리킨다.
- 목록은 줄어들기만 한다. 위반을 풀면 그 줄을 지우고, 새 위반은 목록에 넣지 않고 코드를 고친다.

## 모듈을 돌리는 방법

```bash
cd imstargg-backend
env -u SPRING_PROFILES_ACTIVE ./gradlew :architecture-test:test
```

- 로컬 셸의 `SPRING_PROFILES_ACTIVE` 가 있으면 다른 모듈의 테스트가 실패하므로 `env -u` 로 뺀다.
- 검사 함수는 바탕 패키지를 인자로 받는다: `crossDomainViolations(basePackage, sourceRoots)`, `writeOwnerViolations(basePackage)`, `sqlWriteFiles(sourceRoots)`. 예제는 `com.imstargg.archexample`, 운영은 `com.imstargg` 를 넘긴다.
- `sourceRoots` 는 Konsist 가 읽을 파일을 고르는 경로 조각이다(예제: `/architecture-test/src/main/kotlin/`). Konsist 의 루트는 `imstargg-backend` 이고, 운영에서는 네 앱의 `/src/main/kotlin/` 를 모두 덮어야 한다. 일부만 주면 두 도구가 읽은 도메인이 달라 일부러 실패한다.
- 모든 검사는 읽은 것이 비어 있지 않음을 먼저 단언한다. 패키지 이름이 틀리면 두 도구 모두 빈 결과를 내고, 빈 결과에는 위반이 없기 때문이다.
- `Dockerfile` 의 의존성 선받기 단계에 이 모듈의 `build.gradle.kts` COPY 한 줄이 있고, `DockerfilePrefetchTest` 가 settings 의 모듈과 COPY 줄이 맞는지 본다.

## 계획에서 달라진 것

- 공개 범위의 응답 패키지: 계획은 `controller.response`·`controller.v1.response` 두 모양을 예로 들었다. 지금은 `controller` 아래에서 마지막 마디가 `response` 인 패키지 전부다.
- 도메인 사이 규칙의 차례: Konsist 세 규칙(`SERVICE_SYNC_CALL`·`SERVICE_CALLER`·`RESPONSE_USER`)은 관계 표에 그 방향이 있을 때만 판정한다. 방향이 없으면 Modulith 의 `DIRECTION` 하나뿐이다.
- 읽기·쓰기 판정: 계획의 이름 표를 위 규칙으로 바꿨다. 엔티티는 반환 타입, 캐시 저장소는 `redis.core` 의 타입 전부, 저장소는 `db.core` 의 `Repository` 접미사 타입이다. 이유는 운영의 `to…` 상태 전이(예: `PlayerEntity.toDeleted`)와 통계 캐시 지우기(`PlayerBrawlerStatsCacheStore#evict`, 스펙 §8.4 의 알려진 1곳)를 계획의 이름 표가 놓쳤기 때문이다. 이 때문에 예제의 기대 쓰기가 다섯에서 일곱이 됐다.
- 응답 패키지의 열기: 스펙 §8.1 은 응답 패키지를 이름을 붙여 따로 연다고 적었지만, 구현은 `domain`·`application` 과 같은 이름 없는 인터페이스로 합친다. 응답을 쓰는 자리는 `RESPONSE_USER` 가 맡아 결과는 같다.
- 운영 코드에 대 보기(호출·SQL)는 단언 없는 테스트가 되므로 테스트로 남기지 않았다. 결과는 이 문서에 있다.

## 알려진 한계

- Konsist 세 규칙은 import 만 본다. import 없이 전체 이름으로 쓴 다른 도메인의 `application`·응답 사용은 지나간다(스펙이 정한 방식이다. `DIRECTION`·`NON_PUBLIC` 은 클래스 파일을 읽는 Modulith 가 본다). 다른 도메인을 가리키는 와일드카드 import 는 넘기지 않고 실패한다.
- import 이름에서 패키지를 떼는 데 패키지 마디가 소문자로 시작한다는 관례에 기댄다.
- 저장소 판정은 이름이 `Repository` 로 끝나는 타입만 본다. `…JpaRepositoryCustom` 같은 타입으로 선언한 참조로 부르는 쓰기는 빠진다.
- 쓰기 검사는 호출부에 적힌 타입을 본다. 상위 타입(`JpaRepository` 등)으로 선언한 필드를 통한 호출, 생성자·필드 직접 접근은 잡지 못한다. 값을 돌려주면서 상태를 바꾸는 엔티티 메서드는 읽기로 갈린다(운영에는 없었다).
- `support`·`config`·`infrastructure` 의 코드는 출발 도메인이 없어 쓰기 검사에서 빠진다(`support` 는 도메인을 import 하지 않는 규칙이 따로 있다). `db.core`·`redis.core` 바로 아래 타입은 도메인 마디가 없다. `redis.core` 의 값 타입 정적 팩터리도 `WRITE_CACHE` 로 잡힐 수 있다.
- 익명 클래스(이름이 빈 클래스)에서 나온 호출의 출발 파일 도출은 운영 기준으로 확인되지 않았다. 람다·익명 클래스 이름(`Foo$bar$1`)은 대상 이름에서 `Foo.bar.1` 이 된다.
- SQL 판정은 파일 본문 전체를 보아 주석·문자열 속 `.update(` 등을 오탐할 수 있다. 와일드카드·별칭 import, import 없는 전체 이름은 놓친다.
- `SERVICE_TO_SERVICE` 는 생성자 주입만 본다. 필드 주입·메서드 인자·본문에서 만든 인스턴스는 보지 않는다.
- import 규칙(`SourceRule`)은 import 없이 전체 이름으로 쓴 참조를 놓친다(Konsist 세 규칙의 한계와 같다).
