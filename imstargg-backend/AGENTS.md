# AGENTS.md

This file provides guidance to coding agents working with code in this repository.

## Build & Test Commands

```bash
# Build
./gradlew build                              # 전체 빌드 (테스트 포함)
./gradlew build -x test                      # 테스트 제외 빌드

# Lint
./gradlew ktlintCheck                        # Kotlin 린트 검사
./gradlew ktlintFormat                       # 린트 자동 수정

# Test
env -u SPRING_PROFILES_ACTIVE ./gradlew :architecture-test:test   # 구조 검사 — 새 위반은 실패한다, 고정 목록(ProductionPinnedViolations.kt)은 줄어들기만 한다
./gradlew test                               # CI용 테스트 (develop 태그 제외)
./gradlew unitTest                           # 단위 테스트 (context, develop 태그 제외)
./gradlew contextTest                        # Spring Context 통합 테스트
./gradlew developTest                        # 개발용 테스트 (CI에서 실행 안됨)

# 단일 테스트 실행
./gradlew :core:core-api:test --tests "com.imstargg.SomeTest"

# 실행 (실행 가능 모듈: core-api, core-admin, core-worker, core-batch)
./gradlew :core:core-api:bootRun
./gradlew :core:core-admin:bootRun
./gradlew :core:core-worker:bootRun
./gradlew :core:core-batch:bootRun
```

## Local Development

```bash
# 로컬 인프라 실행 (PostgreSQL, Valkey(Redis 호환), AWS Emulator(S3·SQS 에뮬레이터))
docker-compose up -d
```

- AWS Emulator 는 공식 이미지가 없어 `local/aws-emulator/Dockerfile` 로 빌드한다. 버전은 Dockerfile 의 `AWS_EMULATOR_VERSION` 으로 고정하며, 올린 뒤에는 `docker-compose build aws-emulator` 로 다시 빌드한다
- emulator 는 HTTPS 만 제공하므로 nginx 프록시(`aws-emulator-proxy`)가 평문 HTTP `localhost:4566` 으로 노출한다. 앱 설정의 S3·SQS endpoint 와 로컬 이미지 URL 이 이 주소를 쓴다
- 상태는 메모리에만 둔다. emulator 를 재시작하면 버킷·큐·업로드한 이미지가 모두 사라지고, 버킷·큐는 앱을 다시 띄울 때 `Local*Initializer` 가 만든다

## Project Architecture

멀티모듈 Spring Boot 4 + Kotlin 프로젝트, Java 25 (team-dodn/spring-boot-kotlin-template 기반)

```text
imstargg-backend/
├── core/                      # 핵심 도메인 모듈
│   ├── core-api/             # REST API 서버 (bootJar 실행 가능)
│   ├── core-admin/           # 관리자 API 서버 (bootJar 실행 가능)
│   ├── core-worker/          # 백그라운드 워커 (bootJar 실행 가능)
│   ├── core-batch/           # 배치 작업 (bootJar 실행 가능)
│   └── core-enum/            # 공유 Enum (외부 모듈에서 참조)
├── architecture-test/        # 구조 검사 전용 (배포하지 않음, 네 앱을 테스트 클래스패스에 싣는다)
├── infrastructure/
│   ├── db-core/              # JPA + QueryDSL (PostgreSQL)
│   ├── redis-core/           # Redis 캐시/세션
│   ├── aws-s3/               # S3 클라이언트 (이미지 업로드)
│   └── aws-sqs/              # SQS 클라이언트
├── client/
│   └── brawlstars-client/    # BrawlStars API 클라이언트 (HTTP Service Client·RestClient)
└── support/
    ├── datetime/             # 서비스의 날짜 경계 — 한국 시간대 상수와 날짜 변환 (표준 라이브러리만)
    ├── http-client/          # HTTP 클라이언트 공통 설정 — HC5·타임아웃·재시도 끔·커넥션 풀·호출 로깅
    ├── logging/              # 로깅 — kotlin-logging(api 로 노출)·Micrometer Tracing·Logback
    └── monitoring/           # 모니터링 (Actuator, Prometheus)
```

### Module Dependencies

- `core-api`, `core-worker`, `core-batch` → `core-enum`, `db-core`, `support:logging`, `support:datetime` (api·worker 는 `redis-core`, `aws-sqs`, `support:monitoring` 추가 의존)
- `core-worker`, `core-batch` → `brawlstars-client` → `support:http-client` — 앱은 `support:http-client` 를 직접 의존하지 않고 `brawlstars-client` 를 거쳐 받는다(core-api 는 둘 다 의존하지 않는다)
- `core-admin` → `core-enum`, `db-core`, `aws-s3`, `support:logging`, `support:datetime` (redis-core·monitoring 미의존)
- `redis-core`·`aws-sqs`·`aws-s3`·`brawlstars-client` → `support:logging`
- `db-core` → `core-enum`, `support:datetime`
- `brawlstars-client` → `support:http-client`, `support:logging` (HTTP Service Client·RestClient 기반). 호출 한도는 [client/brawlstars-client/README.md](client/brawlstars-client/README.md)
- `architecture-test` → `core-api`, `core-admin`, `core-worker`, `core-batch` (테스트 클래스패스에만 싣는다. 어느 모듈도 이 모듈에 의존하지 않는다). 검사의 내용과 고정 목록은 [architecture-test/README.md](architecture-test/README.md)
- **Docker 이미지**: backend 루트 단일 `Dockerfile`(`ARG GRADLE_MODULE`)이 core-api/worker/batch 를 빌드. 모듈을 추가/삭제하면 Dockerfile 의 의존성 prefetch `COPY .../build.gradle.kts` 목록도 함께 갱신해야 캐싱이 유지됨.

### Code Organization

- **파일당 1개 클래스 원칙**: 한 파일에 하나의 클래스(또는 data class)만 선언. 사용자가 명시적으로 지시하거나, 제안 후 승인된 경우에만 예외 허용.

### API 경로 컨벤션

- `/api` prefix 사용하지 않음 (예: `/v1/brawlers`, `/v1/events/rotation`)
- ID가 뒤따르지 않는 경로는 단수형 사용 (예: `/v1/brawler/search`, `/v1/event/search`)

### Key Patterns

- **패키지**: `com.imstargg.{앱}.{도메인}.{계층}[.{하위}]`. 앱은 `api`(core-api)·`admin`(core-admin)·`worker`(core-worker)·`batch`(core-batch), 도메인은 `brawlstars`·`renewal`·`statistics`·`operation`·`user`. 앱 이름 다음 자리에는 도메인 이름, `support`, `config` 만 온다. 계층은 앱마다 다르다: `api` 는 `controller`/`application`/`implement`/`domain`, `worker` 는 `consumer`·`schedule`/`application`/`implement`/`domain`, `batch` 는 `job`/`implement`/`domain`(application 없음), `admin` 은 `controller`/`application`/`implement`/`domain`. core-api 의 `v1` 은 패키지에 두지 않는다(컨트롤러 `api.{d}.controller`, 응답 `api.{d}.controller.response`. URL 의 `/v1/` 은 그대로). 루트 패키지 `com.imstargg` 에는 각 앱의 Application 클래스와 테스트 베이스 클래스만 남는다. 경계는 `architecture-test` 가 검사한다.
- **계층의 참조 방향**: 진입 계층 → Service → implement → 외부 요소의 한 방향이고, 어느 계층이든 `domain` 을 쓸 수 있다. 진입 계층(`controller`·`consumer`·`schedule`)은 `implement` 를 쓰지 않는다(배치는 Service 가 없어 `job` 이 `implement` 를 직접 쓴다). `implement` 는 같은 도메인의 Service 를 쓰지 않는다(`implement` 끼리는 된다). `application` 과 `implement` 는 진입 계층을 참조하지 않는다. `application` 에는 Service 만 두고, Service 가 돌려주려고 새로 만드는 타입은 `domain` 에 둔다(관리자의 Service 는 db-core 엔티티를 그대로 돌려줄 수 있다). Service 끼리는 아래 "Service ↛ Service" 항목을 따른다. 패키지끼리 돌아가며 의존하지 않는다.
- **`support` 와 `config`**: `{앱}.support` 는 그 앱의 여러 도메인이 함께 쓰는 코드, `{앱}.config` 는 앱을 구성하는 코드다. `support` 는 도메인을 import 하지 않는다. 도메인과 `support` 는 `config` 를 import 하지 않는다(`config` 는 도메인과 `support` 를 import 할 수 있다).
- **요청·응답 타입**: `controller` 의 하위 패키지에 두고, `application` 과 `implement` 는 요청·응답 타입을 쓰지 않는다.
- **로그인 요구**: 컨트롤러 파라미터에 `ApiUser`(`api.support`)를 두면 로그인을 요구한다. 로그인하지 않은 요청은 401 이다. 다른 도메인은 세션 · 쿠키 · 구글을 모른다. `GET` 으로 상태를 바꾸는 API 를 만들지 않는다(CSRF 토큰이 없다). `GET /v1/me` 의 세션 연장만 예외다(남이 일으켜도 로그인 기간이 늘 뿐이다).
- **공식 API 클라이언트**: brawlstars 도메인의 코드만 쓴다. 워커와 배치에서는 brawlstars 의 `implement` 만 쓴다.
- **테스트 베이스 클래스**: `CoreApiContextTest`, `BrawlStarsClientDevelopTest` 등 상속하여 사용
- **JPA Entity**: allOpen 플러그인 적용 (`@Entity`, `@MappedSuperclass`, `@Embeddable`)
- **엔티티 연관관계**: `@OneToMany` 사용 금지 (자식 컬렉션은 Repository 쿼리로 조회). 같은 도메인 내 자식→부모 참조는 `@ManyToOne(fetch = LAZY)` + `@JoinColumn(foreignKey = ForeignKey(ConstraintMode.NO_CONSTRAINT))` 사용 (DB FK 제약 없음, `optional`은 컬럼 null 여부에 맞춤 — 예: `PlayerBrawlerEntity.player`). 도메인 경계를 넘는 참조는 ID로 참조 (Domain ID Reference 원칙). 호출부가 부모 엔티티 없이 bare ID만 들고 조회해야 하는 경우에 한해 ID 컬럼 참조 허용.
- **QueryDSL**: KSP 코드 생성 (`infrastructure/db-core`). Q-Class는 로컬 변수에 할당하지 않고 static import된 인스턴스를 직접 사용 (예: `collectionResultBattleEntity.battleDate`)
- **implement 계층의 Repository**: Service(`application`)는 JPA Repository 를 직접 참조하지 않고, 같은 도메인의 `implement` 패키지(Repository·`*WithCache`·메시지 발행·외부 호출)를 거친다. 캐시가 필요한 경우 `*WithCache` 래퍼 사용 (예: `BattleEventRepository` → `BattleEventRepositoryWithCache`). `api` 에서 JPA·db-core·redis-core 는 `implement` 만 import 한다. 관리자·워커·배치는 db-core 를 `domain` 밖 어디서나 쓸 수 있고, 워커의 redis-core 는 `implement` 만 import 한다.
- **Service ↛ Service 의존 금지**: Service 는 다른 Service 를 주입받지 않는다(같은 도메인이어도). 다른 도메인의 기능이 필요하면 자기 `implement` 에서 그 도메인의 Service 로 부른다(관계 표에 '동기 호출'이 있는 방향만). 다른 도메인의 `implement` 와 진입 계층(`controller`·`consumer`·`schedule`·`job`)은 쓰지 않는다(응답 타입은 예외, QueryComposer 항목 참고). 다른 도메인의 데이터는 db-core·redis-core 의 그 도메인 패키지를 '데이터 읽기'가 있는 방향에서 읽기만 하고, 쓰기는 주인 도메인만 한다.
- **Domain ID Reference**: 도메인 클래스에서 다른 도메인의 객체는 직접 참조하지 않고 ID로 참조
- **QueryComposer**: `api.statistics.controller.query` 패키지의 `@Component`. 조회 API에서 서로 다른 도메인의 데이터를 조합하여 완성된 Response를 생성하는 읽기 전용 레이어. Controller에서 직접 호출. 다른 도메인의 Service 는 `controller.query`(하위 포함)에서만 쓰고, 다른 도메인의 응답 타입은 `controller`(하위 포함) 어디서나 쓸 수 있다. 모두 관계 표의 방향 안에서만. Repository(`implement` 패키지) 를 직접 참조하지 않고 Service 만 의존 — 데이터 접근은 Service 가 책임 (implement 계층의 Repository 패턴과 일관)
- **Named arguments**: 인자가 세개 이상인 메서드(혹은 생성자)를 호출할 경우 사용. 테스트 코드도 같다. 예외: Java 메서드·생성자(이름을 붙일 수 없다), vararg 를 받는 함수, 함수 타입 값의 호출, `Triple(…)`, enum 항목의 생성자 인자, 괄호 안 인자 둘에 끝 람다가 붙은 호출
- **로깅은 kotlin-logging**: 운영 코드는 파일 최상위의 `private val log = KotlinLogging.logger {}`(로거 이름은 그 파일의 클래스)로 로거를 두고, 메시지는 람다의 문자열 템플릿으로 쓴다 — `log.info { "date=$date 대상 ${targets.size}건" }`, 예외는 `log.warn(ex) { "…" }`. 한글이 바로 붙는 자리는 `${n}건` 처럼 중괄호를 쓰고, 이름을 직접 지정한 로거(`ImageStorageCleanup`)는 이름을 유지한다. slf4j 의 `LoggerFactory`·`Logger` 는 운영 코드에서 import 하지 않는다(테스트는 logback `ListAppender` 를 붙이려고 쓸 수 있다). 로거를 넘겨받는 곳은 `KLogger` 타입이다(`ErrorLogger.of`). `support:logging` 이 kotlin-logging 을 `api` 로 노출하므로 로그를 남기는 모듈은 그 모듈에 의존하고 버전을 따로 적지 않는다(버전은 `gradle.properties` 의 `kotlinLoggingVersion`).
- **외부 API 클라이언트**: RestClient 예외(`HttpClientErrorException`·`HttpServerErrorException` 의 상태별 하위 타입, `RestClientResponseException`, `ResourceAccessException`, `RestClientException`)를 그대로 올리고(공용 예외 계층 없음) 재시도하지 않는다. 호출부는 하위 타입(`NotFound`·`ServiceUnavailable`)을 `RestClientResponseException` 보다 먼저 잡는다. HTTP 설정(요청 팩토리·타임아웃·커넥션 풀·재시도 끔·호출 로깅)은 `support:http-client` 가 맡는다. 그룹별로 덮을 수 있는 것은 `spring.http.serviceclient.<group>.*` 의 타임아웃(`connect-timeout`·`read-timeout`) 등이고, 요청 팩토리 종류(`spring.http.clients.imperative.factory`)·커넥션 풀·재시도 끔은 `HttpClientConfig` 와 `http-client.yml` 이 앱 전역으로 정한다. 브롤스타즈 그룹의 base-url 은 `app.client.brawlstars.url` 에서 온다.

### Bounded Context & 도메인 모델

- **순수 도메인 객체의 자리**: 쓰는 앱의 `{앱}.{d}.domain` 에 둔다. `domain` 은 Kotlin·JDK 표준 라이브러리, core-enum, `support:datetime`, 같은 앱의 `domain` 패키지만 import 한다. 앱 사이에 공유하는 것은 core-enum 뿐이다(공유 도메인 모듈 없음).
- **api `domain`** — 조회(read) 컨텍스트의 도메인 모델. JPA 엔티티와 격리된 불변 모델이며 Spring 프레임워크에 의존하지 않는다 (Pageable/Slice 변환은 `api.support` 의 확장 함수 담당).
- **worker 의 작업 모델** — 수집·동기화(write) 컨텍스트의 모델. BrawlStars API 응답과 DB 상태를 diff·갱신하기 위해 JPA 엔티티를 직접 보유하는 것이 **의도된 설계**이며, 엔티티를 보유하므로 `domain` 이 아니라 `implement` 에 둔다. core-api 모델과 이름이 같아도(예: `Player`) 책임이 다른 별개 bounded context 모델이므로 통합·공유 모듈 추출을 하지 않는다.
- **통합·추상화 판정 기준**: 사본 간 불일치가 곧 버그가 되는 비즈니스 규칙(예: 픽률 분모 = 총 게임 수 계산)만 통합한다. 우연히 닮은 코드(예: Pair/Enemy 통계)는 중복을 유지하고 단위 테스트로 각 사본을 고정한다.
- **통계 로직 위치 규칙**: 조회·매핑은 리포지토리, 계산·집계는 도메인(`create()` 등).

### Cache Key Conventions

- **Redis 키 컨벤션 준수**: 로컬 캐시(Caffeine)에서도 향후 Redis 전환을 고려하여 Redis 키 컨벤션(`:` 구분자) 사용
- **로컬 캐시는 버전 관리 불필요**: Caffeine 로컬 캐시(`brawler`, `battleEvent` 등) 는 프로세스 재시작 시 비워지므로 캐싱 객체 형태가 바뀌어도 자연 무효화된다 → 키에 버전 prefix 를 두지 않는다.
- **Redis 캐시는 메서드별 버전 prefix**: Redis 영속 캐시(`statistics` 등) 는 캐싱 객체 형태 변경 시 역직렬화 오류 방지를 위해 키에 `v{N}:` prefix 를 둔다. `RedisCacheConfiguration.computePrefixWith` 같은 전역 버전이 아니라 **각 `@Cacheable(key=...)` 의 키 prefix 에 메서드 단위로** 둔다. 한 메서드의 반환 객체 구조만 바뀌어도 같은 cacheName 의 다른 메서드 캐시까지 함께 무효화되는 부담을 피하기 위함.
- **키 형식**: `cacheName::v{N}:methodKey:param1:param2:...` (예: `statistics::v1:battleEventBrawlerResult:eventId:tierRange:startDate:endDate`)
- **키-파라미터 동기화**: `@Cacheable` 메서드의 파라미터 변경 시 key 표현식도 함께 갱신 — 누락·형식 변경은 `StatisticsCacheKeyTest` 가 검증

### DB & Entity Conventions

- **스키마 관리**: DB 변경사항 발생 시 다음 두 파일에 모두 반영
  - `infrastructure/db-core/src/main/resources/schema.sql`: 전체 현재 스키마 스냅샷 (신규 환경 프로비저닝용)
  - `infrastructure/db-core/src/main/resources/db/migration/V{yyMMdd}__{title}.sql`: 증분 마이그레이션 파일 (운영 DB에 수동 적용할 DDL/DML — Flyway 등 자동 마이그레이션 미사용)
    - 예: `V260420__add_buffy_table.sql`
    - 같은 날 여러 변경이 있으면 title로 구분 (필요 시 `V260420a__...`, `V260420b__...` 형태로 순서를 드러내도 됨)
    - DDL은 `create ... if not exists`, DML은 `on conflict ... do nothing` 등 **멱등적**으로 작성
- **@Table 인덱스 명시**: schema.sql 의 인덱스(PK 제외)는 엔티티 `@Table` 어노테이션에도 모두 반영한다. 일반 인덱스(`ix_`)는 `indexes = [Index(...)]`, 유니크 인덱스(`uk_`)는 `@Index(unique = true)` 또는 `uniqueConstraints = [UniqueConstraint(...)]` (둘 다 동등 — 통계 모듈의 복합 컬럼 유니크는 `UniqueConstraint` 관행). 정렬은 `columnList = "col desc"` 로 표현. `varchar_pattern_ops` 등 JPA `@Index` 로 표현 불가한 연산자 클래스/표현식 인덱스는 `columnList` 에 컬럼명만 두고 주석으로 연산자 클래스를 명시한다 (`ddl-auto: none` 이라 어노테이션은 문서화 목적).
- **베이스 엔티티 상속**: 모든 엔티티는 `BaseTimeEntity` 상속 (createdAt, updatedAt). 게임에서 제거될 수 있는 브롤스타즈 자원(브롤러·기어·브롤러별 기어·가젯·스타파워·하이퍼차지·이벤트)은 `BaseSoftDeleteEntity` 상속 (deletedAt 추가)
  - soft-delete 는 `@SQLRestriction` 전역 필터 없이 **명시적으로** 거른다 (`...DeletedAtIsNull` 쿼리 메서드). 감지 알림 배치(`brawlerSyncJob`)·관리자는 삭제된 행도 읽어야 하기 때문 — 삭제된 항목은 API 가 계속 응답해도 신규로 감지하지 않는다
  - core-api 는 브롤러 하위 항목만 삭제분을 제외하고, 브롤러·이벤트 자체는 과거 전투 표시를 위해 거르지 않는다
- **변경 가능한 컬럼 패턴**: 생성자 파라미터 → `var` + `protected set`

```kotlin
class SomeEntity(
    @Column(name = "immutable_field", updatable = false, nullable = false)
    val immutableField: String,  // 변경 불가 필드는 val
    mutableField: String,        // 변경 가능 필드는 생성자 파라미터로
) : BaseTimeEntity() {
    @Column(name = "mutable_field", nullable = false)
    var mutableField: String = mutableField
        protected set            // 외부에서 직접 변경 방지
}
```

- **JPA 쿼리 메서드 네이밍**: 리스트 반환 시 `findAll` 접두사 사용 (예: `findAllByEndTimeAfter`), 단건 반환 시 `find` 접두사 사용 (예: `findByBrawlStarsId`)
- **JPQL 지양**: JPQL을 직접 사용하는 것은 최대한 지양. JpaRepository 쿼리 메서드(+EntityGraph)를 최대한 활용하고, 복잡한 쿼리의 경우 QueryDSL 사용

## Test Tags

```kotlin
@Tag("context")  // SpringContext 로드 필요한 통합 테스트
@Tag("develop")  // 개발 중 수동 실행 테스트 (CI 제외)
// 태그 없음     // 단위 테스트
```

## Runtime Profiles

- `local`: 로컬 Docker 인프라 연결 (기본값)
- `local-dev`: DEV 환경 연결
- `dev`: DEV 배포
- `prod`: 프로덕션 배포

## Test Code Conventions

### 검증 라이브러리
- AssertJ 사용 (`assertThat()`)

### 테스트 클래스 구조
- `@Nested` 클래스 사용 기준:
  - 메서드가 여러 개여서 테스트 구분이 어려운 경우 → 메서드명을 `@Nested` 클래스명으로 사용
  - 메서드 구현이 복잡하여 여러 조건이 발생하는 경우 → 조건을 클래스명(한글)으로 하는 등 유연하게 대응
- 테스트 메서드명은 한글로 작성(백틱\`을 사용하면 언더바'_' 없이 공백으로 구분 가능)
- 테스트 대상 변수명은 `sut` (System Under Test) 사용
- `// given`, `// when`, `// then` 주석 패턴 사용
- 타입은 직접 명시하지 않고 타입 추론 사용

### 테스트 픽스처 패턴
- `{Entity}Fixture` 클래스: `a{Entity}()` → `with{Field}()` → `build()`

```kotlin
// 사용 예시
val entity = aPlayer().withName("test").build()
val sut = SomeClass(entity)
val result = sut.someMethod()
assertThat(result).isEqualTo(expected)
```

### 테스트 베이스 클래스
- Repository: `DbCoreContextTest` (`@DataJpaTest`)
- Service/Component: `CoreApiContextTest` 등 (`@SpringBootTest`)
- 통합 테스트 정리: `CleanUp.all()` 호출로 전체 테이블 TRUNCATE (데이터 삽입은 `JpaRepository.save()` 사용)

### Service/Component 테스트 의존성 처리
의존성 종류별로 처리 방식을 가른다 — stub-and-verify(`every`/`verify`)는 호출 결합도만 검증해 행위 검증이 약하고 프로덕션 동작과 어긋날 위험이 있다.
- **내부 데이터 계층** (implement 패키지의 Repository, JPA wrapper): 실 DB (`CoreApiContextTest` + `CleanUp.all()` + `JpaRepository.save()` 로 데이터 주입)
- **외부 시스템** (HTTP client, 외부 API, queue producer 등 side-effect): MockK
- **시간**: `Clock.fixed(...)` 주입

### 예외 검증
- `catchThrowableOfType(Class, ThrowingCallable)` 사용 (Class가 첫 번째 파라미터)
- ❌ `catchThrowableOfType(ThrowingCallable, Class)` - deprecated, 사용 금지
