# 해소 3번: 관리자 Service 의 요청·응답 타입 (2026-12-09)

도메인 중심 구조 설계([2026-11-13-domain-centric-structure-design.md](2026-11-13-domain-centric-structure-design.md)) §9.2 의 해소 셋째 항목이다. 관리자의 Service 가 `controller.request`, `controller.response` 의 타입을 import 하는 것을 코드를 고쳐 풀고, `architecture-test` 의 고정 목록에서 그 줄을 지운다.

## 목적과 범위

- **왜**: 요청·응답 타입은 controller 의 하위 패키지에 두고, application 과 implement 는 그 타입을 모른다(§3). 이동 단계에서 관리자를 예외로 두지 않고 알려진 위반으로 고정했다(§7). 고정 목록이 비면 해소 단계가 끝난다(§9.2).
- **대상**: 고정 목록(`ProductionPinnedViolations.kt` 의 `PINNED_SOURCE_RULES`) §7-13 스물아홉 줄(TO_ENTRY_LAYER). core-admin 의 `admin.brawlstars.application` Service 열 개가 요청·응답 타입을 import 한다.
- **끝**: 스물아홉 줄이 목록에서 빠지고(소스 규칙 41 → 12) 운영 검사가 통과한다. core-admin 의 기존 테스트가 모두 통과한다. 다른 위반이 새로 생기지 않는다.
- **하지 않는 것**: 응답 타입이나 요청 타입의 모양, 관리자 API 의 경로·JSON 필드·상태 코드·메시지는 바꾸지 않는다. 동작을 더하지 않는다. core-admin 은 배포하지 않고 버전 관리 대상 밖이라 버전을 올리지 않는다.

## 설계 (2026-12-09 조정자 결정)

1. **요청**: Service 는 요청 타입을 받지 않는다. 컨트롤러가 요청을 풀어 값(원시 값, enum, 이름 맵)으로 넘긴다. 인자가 셋 이상이면 이름 붙은 인자로 부른다.
2. **응답**: Service 는 응답 타입을 돌려주지 않는다. 엔티티나 엔티티 목록을 돌려주고, 여러 조각을 합친 응답이면 `domain` 에 응답 이름에서 `Response` 를 뗀 데이터 클래스를 둔다(`BrawlerDetail`, `DashboardSummary`, `UnregisteredImages` 따위). `application` 에는 Service 만 둔다(§3). `domain` 은 db-core 를 import 하지 못하므로 엔티티를 담아야 하는 조합은 데이터 클래스로 만들지 않고, Service 가 엔티티(또는 엔티티의 쌍)를 직접 돌려주거나 메서드를 나눠 부르게 한다. 용어 사전이 결과를 전투 결과에 예약했으므로 `Result` 는 쓰지 않는다. 컨트롤러가 응답 타입의 팩토리(`of`)나 생성자로 응답을 만든다.
3. **지연 로딩**: open-in-view 가 꺼져 있어, 지연 연관을 읽는 변환은 Service 의 트랜잭션 안에서 끝나야 한다. 이런 경우에는 엔티티가 아니라 값만 담은 데이터 클래스를 돌려준다. 이미지 주소나 이름 맵처럼 저장소 조회와 설정이 필요한 값도 Service 안에서 만들어 값으로 돌려준다.
4. **그대로 두는 것**: 검증과 예외(`ResponseStatusException`, `require`)는 Service 에 지금 그대로 둔다.

`domain` 에 둔 데이터 클래스: `Brawler`, `BrawlerDetail`(중첩 `Buffy`, `StarPower`, `Gadget`, `HyperCharge`), `BrawlerInfoSummary`, `Gear`, `BattleEvent`, `BattleEventMode`, `Image`, `UnregisteredImages`(요청의 `type` 은 담지 않고 컨트롤러가 응답에 채운다), `DashboardSummary`, `BrawlStarsPatchRegistrationWindow`(오늘과 가장 이른 등록일). 서로 닮은 중첩 클래스(`StarPower`, `Gadget`, `HyperCharge`)는 합치지 않는다.

엔티티를 그대로 돌려주는 곳: 점검 목록·등록, 패치 목록과 등록, API 명세 목록, API 명세 상세와 소식 상세(엔티티와 이전 판의 쌍). 소식 목록은 엔티티가 아니라 기존 `domain` 의 `AdminBrawlStarsNewsArticleSummary` 목록을 돌려준다.

## 고려한 길

| 길 | 얻는 것 | 잃는 것 | 판단 |
|---|---|---|---|
| 응답 타입을 application 으로 옮긴다 | 컨트롤러 변환이 없다 | 응답 타입이 HTTP 계약인데 application 이 계약을 갖게 된다(§3) | 버림 |
| 알려진 위반으로 계속 둔다 | 코드를 건드리지 않는다 | 해소 단계의 끝 조건(고정 목록이 빔)을 못 채운다 | 버림 |
| Service 는 엔티티와 데이터 클래스, 변환은 컨트롤러 쪽 | 계층 방향이 맞고 HTTP 계약이 controller 에 남는다 | 컨트롤러와 응답 타입에 변환 코드가 는다 | 고름 |

## 짓는 이에게 남기는 것

- 테스트: Service 테스트는 새 시그니처로 맞추고 단언은 그대로 둔다. 컨트롤러 변환은 HTTP 테스트(MockMvc)가 있는 곳만 안전망이 있다. 패치, 모드, 이미지, 소식, API 명세, 브롤러 정보, 브롤러 상세, 점검 등록이 그렇다. 브롤러 목록, 기어, 대시보드, 이벤트 목록·등록, 브롤러 하위 항목 등록의 컨트롤러 변환에는 HTTP 테스트가 없고 Service 테스트와 컴파일이 지킨다.
- 소스 규칙 수는 `architecture-test/README.md` 의 표에도 적는다(41 → 12).
