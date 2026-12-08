# core-domain 모듈 도입 설계 (1단계: 옮기기)

- 작성일: 2026-11-13
- 대상: `imstargg-backend` 의 모듈 구조. `core:core-enum`, `core:core-api` 의 `domain` 패키지, 빌드·배포·릴리즈 설정, 구조 문서
- 상태: 설계 검토 중. 구현 전이다. 규칙(§2.1)은 대화에서 정했고, 버전 동작과 병합 시점(§6)은 2026-11-13 에 확인받았다. 2026-11-23 과 2026-11-30 에 그날의 develop 기준으로 다시 검토했다
- 2026-12-03: 이 단계는 하지 않는다. 순수 도메인 객체를 그것을 쓰는 앱 모듈 안에 두기로 했다([목표 구조 문서](2026-11-13-domain-centric-structure-design.md) §4, §14.1). 아래는 그 전의 설계다
- 기준 커밋: develop `0a665686`
- 전체 그림: [도메인 중심 구조 설계](2026-11-13-domain-centric-structure-design.md)(아래에서 '목표 구조 문서'). 이 문서는 그 문서의 1단계다
- 관련: `docs/superdomain/DOMAIN.md`, `imstargg-backend/AGENTS.md` 의 "Bounded Context & 도메인 모델"

## 1. 배경

지금 백엔드에서 순수 도메인 객체가 있는 곳은 세 군데이고, 모양이 서로 다르다.

| 위치 | 내용 | 누가 쓰나 |
|---|---|---|
| `core:core-enum` (30개) | enum 26개와 enum 이 아닌 것 4개(`BrawlPassSeason`, `RankedSeason`, `ParsedFameTier`, `EnumCodeType`) | 네 앱, db-core, redis-core |
| `core:core-api` 의 `core.domain` 패키지 (64개) | 값 타입, 모델, 통계 계산. 표준 라이브러리, 자기 패키지, enum 만 import 한다 | core-api 만 |
| core-worker `domain` (4개), core-batch `domain` (43개) | 작업 모델과 집계·판정 로직. 워커는 JPA 엔티티와 공식 API 응답 위에 만든 모델이다. 배치는 33개가 db-core 도 외부 라이브러리도 쓰지 않는다 | 각 앱 |

여러 앱이 함께 쓸 수 있는 통로가 core-enum 과 db-core 뿐이라, 공유해야 하는 규칙이 enum 이나 엔티티 메서드 모양이 된다.

- 통계 수집 유형별 규칙(결과형·순위형, 팀 수, 팀당 인원)이 `StatsEventModeType` enum 에 있다.
- 갱신 상태 전이가 core-api 의 `Renewal`(요청), db-core 의 `RenewalEntity`(실행), `RenewalStatus` enum(완료 판정) 세 곳에 나뉘어 있다. `RenewalEntity` 주석에 "모듈 경계상 도메인 객체 대신 필드를 받는다"고 적혀 있다.
- 전투 키 생성이 db-core 의 statistics 패키지에 있다.

core-enum 은 이름과 달리 이미 날짜를 계산하는 클래스를 담고 있다. 그런데 이름이 enum 이라 새 규칙을 둘 자리가 분명하지 않다.

## 2. 결정

### 2.1 규칙

1. **순수 도메인 객체는 core-domain 에만 둔다.** enum, 값 타입, 모델, 정책·계산이 모두 해당한다. 어느 앱에서 필요해졌든 여기에 만든다.
2. **core-domain 은 순수 Kotlin 이다.** 표준 라이브러리(`java.`, `kotlin.`)와 자기 패키지만 import 한다. Spring, JPA, db-core, brawlstars-client 를 모른다.
3. **앱 모듈에는 `domain` 패키지를 새로 만들지 않는다.** 엔티티나 외부 API 응답을 직접 다루는 코드는 도메인 객체가 아니라 그 앱의 코드다.

"어디에 두는가"를 클래스마다 따지지 않게 하는 것이 목적이다. 순수한 도메인 객체인지 하나만 보면 자리가 정해진다.

### 2.2 예외

core-worker 의 `domain`(4개)과 core-batch 의 `domain`(43개)은 이 단계에서 지금 자리에 둔다. 이 두 패키지는 아키텍처 테스트의 예외 목록에 적고, 2단계에서 없애며 목록에서 지운다. 2단계에서 순수한 파일은 core-domain 으로, 나머지는 implement 계층으로 간다(목표 구조 문서 §4.2).

- 워커는 3개가 엔티티와 공식 API 응답을 직접 다루고, 남은 1개는 core-domain 의 클래스와 이름이 겹친다.
- 배치는 10개가 db-core 나 배치의 알림 발송 코드, 외부 라이브러리에 직접 또는 다른 파일을 거쳐 기대고, 1개는 db-core 의 한국 시간대 상수만 쓴다. core-domain 은 db-core 를 볼 수 없어 통째로는 옮길 수 없다.
- 배치의 순수한 30개는 한국 날짜 파일과 함께 패키지 이름을 그대로 두고 core-domain 으로 옮겨도 컴파일된다. 그래도 이 단계에서 옮기지 않는다. core-domain 에 `com.imstargg.core.batch.domain` 패키지가 생기고, 같은 패키지가 두 모듈에 걸치기 때문이다.

superdomain 컨벤션의 「JPA는 인프라에 둔다」도 워커·배치에는 엔티티를 직접 쓰는 예외를 둔다. 이 설계는 그 예외를 그대로 쓴다.

### 2.3 옮기는 것과 합치는 것은 다르다

core-domain 에 `Player` 가 생겨도 워커의 `Player` 와 합치지 않는다. 로직을 합칠지의 기준은 지금 AGENTS.md 에 있는 "사본 간 불일치가 곧 버그가 되는 규칙만 통합한다"를 그대로 쓴다.

### 2.4 여러 도메인을 합치는 코드는 이 단계에서 옮기지 않는다

여러 도메인의 조회 결과를 합치는 `QueryComposer` 는 이 단계에서 core-api 의 `api.query` 에 그대로 둔다. 끝 모습은 `front` 이고 3단계에서 만든다(목표 구조 문서 §6).

## 3. 단계와 이 문서의 범위

| 단계 | 내용 | 문서 |
|---|---|---|
| 1 | 모듈 이름을 바꾸고 core-api 의 도메인 패키지를 옮긴다. 동작은 바뀌지 않는다 | 이 문서 |
| 2 | 패키지를 도메인 먼저로 옮기고 implement 계층을 둔다 | 따로 쓴다 |
| 3 | front 를 만든다 | 따로 쓴다 |
| 4 | 알려진 위반을 풀고 흩어진 규칙을 모은다 | 항목마다 쓴다 |

단계의 내용과 순서는 목표 구조 문서 §9 가 정한다. 이 문서는 1단계만 정한다.

## 4. 1단계 변경 내용

### 4.1 모듈 이름

`core/core-enum` 디렉터리를 `core/core-domain` 으로 옮기고 Gradle 모듈 이름을 `:core:core-domain` 으로 바꾼다. 패키지 `com.imstargg.core.enums` 와 그 안의 파일 37개(운영 30, 테스트 7)는 내용을 고치지 않는다.

### 4.2 도메인 패키지 이동

core-api 의 `com.imstargg.core.domain` 패키지 전체를 core-domain 으로 옮긴다.

- 운영 코드 64개: `core-api/src/main/kotlin/com/imstargg/core/domain/**` → `core-domain/src/main/kotlin/com/imstargg/core/domain/**`
- 테스트 15개(테스트 14, `RenewalFixture` 1): 같은 방식으로 `src/test` 아래로 옮긴다. `RenewalFixture` 는 `RenewalTest` 만 쓴다.
- 패키지 이름을 유지한다. 그래서 옮긴 파일과 그것을 쓰는 파일 모두 내용이 바뀌지 않는다.
- 2026-11-30 에 기준 커밋에서 이 이동과 §4.1·§4.3 의 변경만 임시로 적용해 확인하고 되돌렸다. Kotlin 파일을 한 줄도 고치지 않은 상태에서 모든 모듈의 운영·테스트 코드가 컴파일됐고, core-domain 의 테스트 150건이 통과했다.

옮긴 뒤 core-api 에 남는 패키지는 `api`, `application`, `config`, `error`, `infrastructure` 다. 엔티티를 도메인 모델로 바꾸는 확장 함수(`infrastructure.jpa`)는 core-api 에 남는다.

패키지 이름을 유지하는 이유가 하나 더 있다. Redis 통계 캐시는 값과 함께 클래스 이름을 저장한다(`GenericJacksonJsonRedisSerializer` 의 default typing). 패키지가 그대로면 저장된 이름도 그대로라 캐시 키 버전을 올리지 않아도 된다. 패키지를 바꾸는 2단계에서는 올린다.

### 4.3 의존 선언

`project(":core:core-enum")` 을 쓰는 여섯 모듈의 선언을 `project(":core:core-domain")` 으로 바꾼다: core-api, core-admin, core-worker, core-batch, db-core(`implementation`, `testFixturesImplementation`), redis-core.

```text
이전: core-api ─┬─> core-enum <── db-core, redis-core, core-admin, core-worker, core-batch
               └─ (domain 패키지를 자기 안에 가짐)

이후: core-api, core-admin, core-worker, core-batch, db-core, redis-core ──> core-domain
```

core-domain 의 `build.gradle.kts` 는 지금 core-enum 처럼 의존 선언이 비어 있다.

### 4.4 아키텍처 테스트

지금 백엔드에는 구조를 검사하는 테스트가 없다. §2.1 의 규칙은 Gradle 의존만으로는 지켜지지 않으므로 테스트를 더한다.

- 테스트 전용 모듈 `architecture-test` 를 백엔드 루트에 만든다. 운영 코드는 없다. noguesstoday 와 같은 배치다.
- 도구는 Konsist `0.17.3` 이다. noguesstoday 가 같은 Kotlin(2.3.21)에서 쓰는 버전이다. `gradle.properties` 에 `konsistVersion` 을 더한다.
- `./gradlew test` 에 포함되므로 PR 검사(`pr-test.yml`)에서 돈다.

검사는 세 가지다.

| 검사 | 내용 |
|---|---|
| core-domain 순수성 | core-domain 의 운영 코드는 `java.`, `kotlin.`, `com.imstargg.core.domain.`, `com.imstargg.core.enums.` 로 시작하는 것만 import 한다 |
| 도메인 패키지의 자리 | 패키지에 `domain` 이 들어간 운영 코드는 core-domain 에만 있다. 예외는 `com.imstargg.core.worker.domain` 과 `com.imstargg.core.batch.domain` 및 그 하위다 |
| core-domain 의 패키지 | core-domain 의 운영 코드는 `com.imstargg.core.domain` 또는 `com.imstargg.core.enums` 아래에 있다 |

- 예외 목록에는 이유(§2.2)와 2단계에서 지운다는 것을 KDoc 으로 적는다.
- 순수성 검사의 허용 목록을 넓히는 변경은 규칙을 바꾸는 결정이다. 넓힐 때 이유를 KDoc 에 남긴다.
- 도메인 사이의 방향(DOMAIN.md 관계 표)과 계층 방향을 검사하는 일은 2단계에서 더한다(목표 구조 문서 §8).

### 4.5 배포·릴리즈 설정

- `Dockerfile`: 의존성 prefetch 의 `COPY core/core-enum/...` 줄을 `core/core-domain` 으로 바꾸고 `architecture-test/build.gradle.kts` 줄을 더한다. Gradle 9 는 `settings.gradle.kts` 에 있는 모듈의 디렉터리가 없으면 실패하므로, 빠뜨리면 이미지 빌드가 깨진다.
- 릴리즈 스킬: `.claude/skills/release-management/scripts/_config.py` 의 `LIBRARY_PATHS` 와 `references/version-rules.md` 에서 `core/core-enum/` 을 `core/core-domain/` 으로 바꾼다. `architecture-test/` 는 어느 대응표에도 넣지 않는다. 대응표에 없는 경로는 앱 버전에 영향을 주지 않는다.

### 4.6 문서

이 단계에서 문서에 옮겨 적는 규칙은 §2.1 ~ §2.3 뿐이다. 패키지 규약, 계층, front 는 해당 단계에서 옮긴다(목표 구조 문서 §10).

- `imstargg-backend/AGENTS.md`
  - 모듈 구조 그림과 "Module Dependencies" 의 core-enum 을 core-domain 으로 바꾸고 `architecture-test` 를 더한다.
  - "Bounded Context & 도메인 모델" 을 §2 의 규칙으로 다시 쓴다. "core-api `domain` 은 조회 컨텍스트의 모델"과 "통합·공유 모듈 추출을 하지 않는다"는 문장을 지우고, §2.1 ~ §2.3 을 적는다. "통합·추상화 판정 기준"과 "통계 로직 위치 규칙"은 그대로 둔다.
  - "Service ↛ Service 의존 금지"와 "QueryComposer" 항목은 이 단계에서 바꾸지 않는다.
- `docs/superdomain/DOMAIN.md`: 네 도메인의 `패키지:` 줄에서 core-api 의 domain 과 core-enum 을 core-domain 으로 고치고, '의존으로 세지 않는 코드' 줄의 core-enum 도 고친다. `/superdomain:domain` 으로 한다. 도메인의 역할·관계는 바꾸지 않는다.
- `imstargg-backend/docs/stats-battle-data-strategy.md`: `StatsEventModeType`(core-enum) 을 고친다.
- 결정 기록: `/superdomain:adr` 로 한 건을 남긴다. §2 의 결정과 §8 의 버린 안을 담는다.
- 지난 스펙·계획·릴리즈 노트의 core-enum 언급은 그때의 기록이므로 고치지 않는다.

## 5. 바뀌지 않는 것

- 클래스 이름, 패키지 이름, 코드 내용. 옮긴 Kotlin 파일은 한 줄도 고치지 않는다.
- API 응답, DB 스키마, 캐시 키, 프론트엔드.
- core-worker·core-batch·core-admin 의 코드. 의존 선언 한 줄만 바뀐다.
- `com.imstargg.core.enums` 패키지. 도메인 패키지로 나눠 넣는 일은 2단계에서 한다(§8).

## 6. 알려진 비용과 위험

- **버전이 함께 오른다.** 릴리즈 스킬은 라이브러리 경로의 변경을 core-api·core-batch·core-worker 모두에 적용한다. 지금은 core-api 의 도메인 모델을 고치면 core-api 버전만 오르지만, 1단계 뒤에는 세 앱의 버전이 함께 오른다. db-core 를 고칠 때와 같은 동작이고, 받아들인다(2026-11-13 확인).
- **워커에서 이름이 겹친다.** 워커는 core-domain 에 의존하므로 `Player`, `Club`, `Battle`, `BattleEvent` 가 두 패키지에 보인다. import 가 명시적이라 컴파일에는 문제가 없지만 자동 import 에서 헷갈릴 수 있다. 4단계에서 정리한다.
- **진행 중인 브랜치와 경로가 충돌할 수 있다.** 다른 워크트리 36개에 브랜치가 있다. 옮긴 파일을 고친 브랜치는 git 의 이름 변경 추적으로 병합된다. 옛 경로에 새 파일을 더한 브랜치는 git 이 디렉터리 이동을 따라가지 못하면 그 파일이 옛 자리에 남는다. core-api 의 `domain` 에 남은 파일은 §4.4 의 "도메인 패키지의 자리" 검사가 실패해 드러나고, `core/core-enum` 에 남은 파일은 모듈에 속하지 않아 그것을 쓰는 코드의 컴파일이 실패해 드러난다.
- **core-enum 과 도메인 패키지는 자주 바뀐다.** 2026-11-13 부터 열흘 사이에 패치 통계, 경쟁전 이름, 프로필 필드 작업이 core-enum 과 core-api 의 `domain` 을 고쳤다. 2026-11-30 기준으로 이 둘을 고치는 열린 PR 은 없고, 통계 수집을 고치는 브랜치 하나가 커밋 하나에서 이 경로를 건드린다. 구현 계획을 쓸 때 진행 중인 브랜치를 다시 보고 병합 순서를 정한다.
- **main 핫픽스의 backmerge.** main 은 옛 구조다. 1단계가 develop 에만 있는 동안 main 에서 도메인 파일을 고친 핫픽스는 backmerge 때 경로가 달라진다. 이름 변경 추적으로 대부분 풀리지만 확인이 필요하다.
- **병합 시점.** 준비 중인 릴리즈 PR 이 있으면 그것이 main 에 병합된 뒤 develop 에 넣는다(2026-11-13 확인). 대기 중인 릴리즈에 이미지 빌드 경로가 바뀌는 구조 변경을 섞지 않기 위해서다. 그때 기다리던 릴리즈 PR #83 은 2026-11-16 에 병합됐고, 2026-11-30 기준으로 준비 중인 릴리즈 PR 은 없다.

## 7. 검증

| 확인할 것 | 방법 |
|---|---|
| 옮긴 파일의 내용이 그대로다 | `git diff -M --diff-filter=R --stat` 에서 Kotlin 파일 116개(enum 37, 도메인 79)가 모두 100% 이름 변경으로 나온다 |
| 빌드와 테스트 | `./gradlew ktlintCheck test` 가 통과한다 |
| 테스트가 빠지지 않았다 | 옮기기 전 core-enum + core-api 의 테스트 수와 옮긴 뒤 core-domain + core-api 의 테스트 수가 같다(Gradle 테스트 결과 XML 로 센다) |
| 아키텍처 테스트가 실제로 잡는다 | core-api 에 `domain` 패키지 파일을 임시로 만들어 실패를 확인하고 되돌린다. core-domain 에 Spring import 를 임시로 넣어 같은 방식으로 확인한다 |
| 이미지 빌드 | `docker build --build-arg GRADLE_MODULE=:core:core-api .` 가 로컬에서 끝까지 된다 |
| 릴리즈 스킬 | 변경 감지 스크립트가 `core/core-domain/` 의 변경을 라이브러리 변경으로 본다 |
| 캐시 호환 | 통계 캐시 관련 기존 테스트가 통과하고, 옮긴 클래스의 전체 이름이 옮기기 전과 같다 |

파일 수는 기준 커밋의 값이다. 구현할 때 develop 이 더 나아가 있으면 다시 센다.

## 8. 버린 안

- **공용 규칙만 옮긴다.** 두 앱 이상이 함께 지켜야 하는 규칙과 값만 core-domain 에 두고 core-api 의 모델은 그대로 두는 안이다. 변경은 작지만 같은 패키지 이름이 두 모듈에 걸치고, 클래스마다 어디에 둘지 따져야 한다. 규칙성이 없어 버렸다.
- **도메인별 모듈.** noguesstoday 처럼 `brawlstars-domain`, `statistics-domain` 등으로 나누는 안이다. 앱 모듈은 역할 기준인데 이 층만 도메인 기준이 되고 모듈이 네 개 늘어난다. 도메인 사이 방향은 테스트로도 지킬 수 있어 버렸다.
- **core-constants.** `BrawlPassSeason`·`RankedSeason` 은 날짜를 계산하는 클래스이고 `StatsEventModeType` 은 수집 규칙을 담아 상수가 아니다. 이름이 담을 수 있는 모양을 제한하는 문제도 그대로 남는다.
- **워커·배치의 `domain` 까지 이 단계에서 옮긴다.** 워커의 `Player` 는 API 응답을 엔티티에 옮기는 코드라 순수 모델로 바꾸면 변환 코드만 늘어난다. 배치의 순수한 파일은 옮길 수 있지만 패키지 이름을 바꿔야 제자리에 간다(§2.2). 패키지를 바꾸는 2단계에서 옮긴다.
- **enum 을 이 단계에서 도메인 패키지로 나눠 넣는다.** `com.imstargg.core.enums` 를 import 하는 파일이 284개다. 내용 변경 없는 이동이라는 1단계의 성격을 흐리므로 패키지를 옮기는 2단계에서 함께 한다.

## 9. 뒤 단계

뒤 단계의 내용과 후보 목록은 목표 구조 문서 §9 에 있다. 이 문서와 이어지는 것은 둘이다.

- §4.4 의 예외 목록(워커·배치의 `domain`)과 "core-domain 의 패키지" 검사는 2단계에서 패키지가 바뀔 때 함께 고친다.
- §1 에 적은 갱신 상태 전이와 전투 키는 4단계의 항목이다.
