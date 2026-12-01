# renewal 을 player 도메인으로 넓히고, 외부와 맞닿은 brawlstars 가 player 에 의존하게 한다

- 날짜: 2026-12-01
- 지금 규칙이 있는 곳: [DOMAIN.md](../DOMAIN.md)의 player·brawlstars 섹션, 관계 표, 알려진 어긋남
- 정하지 않은 것: 갱신 접수가 brawlstars 에 삭제 여부와 점검을 묻는 것을 어떻게 풀지. 태그 타입을 어느 도메인이 가질지
- 상세: [도메인 중심 구조 설계](../../superpowers/specs/2026-11-13-domain-centric-structure-design.md) §5.1, §7, §13

## 1. renewal 을 player 도메인으로 넓힌다
player 에는 지금 갱신 요청과 그 상태만 있다. 플레이어·클럽 프로필, 보유 브롤러, 전적은 brawlstars 에 둔다.
- 이유: renewal 은 좁게 잡은 도메인이다. 플레이어에 관한 기능이 앞으로 여기에 더해진다.
- 버린 안: brawlstars 의 플레이어·클럽·전적을 player 로 옮긴다 — 그 데이터는 DB 형태까지 외부와 밀접하다. player 는 외부와 밀접하지 않은 우리 도메인이어야 한다

## 2. brawlstars 가 player 에 의존하고, player 는 brawlstars 를 모른다
갱신 요청은 player 가 받고, brawlstars 가 메시지를 받아 공식 API 로 실행한 뒤 갱신 상태를 바꾼다. 공식 API 는 brawlstars 가 맡는다. statistics 와 operation 은 brawlstars 를 바라본다.
- 이유: 외부와 밀접한 도메인은 최대한 바깥에 둬야 외부의 영향을 줄일 수 있다. 다른 도메인이 아예 바라보지 않게 하는 것은 아니다.
- 버린 안: 갱신 쪽이 brawlstars 에 의존한다(이 기록 전까지의 방향) — 이유와 같다
- 버린 안: 공식 API 연동만 맡는 도메인을 따로 둔다 — 외부와 밀접한 도메인은 brawlstars 다
- 비용: 갱신 접수가 지금 반대 방향으로 brawlstars 에 삭제 여부와 점검을 묻고 brawlstars 의 태그 타입을 쓴다. 어긋남으로 남고 푸는 방법을 정하지 않았다
