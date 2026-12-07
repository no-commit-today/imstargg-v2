# brawlstars-client

## 호출 한도

브롤스타즈 API 호출 한도는 **API 키마다 초당 약 60회**다. 키끼리 한도를 나눠 쓰지 않으므로 키를 늘리면 한도도 늘어난다.

- 2026-11 측정(`developer/silver` 등급): 키 하나로 초당 60~70회는 429 없이 통과했고 80회 부근부터 429(`requestThrottled`)가 났다. 같은 IP·계정의 키 3개를 동시에 보내도 서로 깎이지 않았다(합계 초당 약 220회까지 확인).
- 앱 쪽 제한기는 JVM(파드)마다 따로 걸린다. 같은 키를 여러 프로세스가 나눠 쓰면 그 프로세스들의 제한기 합이 `키 수 × 60` 을 넘지 않게 한다.
- 키는 개발자 포털에 등록한 IP 에서만 통한다.

## 구성

- HTTP 설정(요청 팩토리 Apache HttpClient 5·타임아웃·커넥션 풀·재시도 끔·호출 로깅)은 `support:http-client` 가 맡는다 — 앱이 `http-client.yml` 을 import 한다. 이 그룹(`brawlstars`)만 다르게 할 수 있는 것은 `spring.http.serviceclient.brawlstars.*` 의 타임아웃(`connect-timeout`·`read-timeout`) 등이다. 요청 팩토리 종류·커넥션 풀·재시도 끔은 앱 전역(`http-client.yml`·`HttpClientConfig`)이고, base-url 은 `app.client.brawlstars.url` 에서 온다.
- 레이트리밋은 `BrawlStarsRateLimitInterceptor` 가 HTTP 요청마다 resilience4j 제한기 `brawlstars`(`brawlstars-client.yml` 의 `resilience4j.ratelimiter.instances.brawlstars`)에서 허가를 하나씩 받는다.
- 메서드는 요청 하나를 보내고 끝난다. 여러 요청을 함께 보내는 일(동시성·상한)은 호출부가 맡는다 — 예: core-worker 통계 축적의 `app.schedule.collection-battle.concurrency`.
