# 갱신·통계·운영이 모두 brawlstars 를 바라보고, 전투 수집은 brawlstars 가 맡는다

- 날짜: 2026-12-07
- 지금 규칙이 있는 곳: [DOMAIN.md](../DOMAIN.md)의 brawlstars·renewal·statistics 섹션, 관계 표, 알려진 어긋남
- 정하지 않은 것: 수집 쪽 코드와 테이블의 영문 이름, 테이블 이름을 바꾸는 때
- 상세: [도메인 중심 구조 설계](../../superpowers/specs/2026-11-13-domain-centric-structure-design.md) §5.1, §7, §9.2, §13

## 1. renewal 도메인을 그대로 두고 `renewal → brawlstars` 로 둔다
갱신 접수, 갱신 상태, 갱신 실행, 랭킹 플레이어 사전 갱신이 renewal 의 것이다. 플레이어·클럽·전적의 반영과 API 점검은 brawlstars 의 것이다.
- 이유: 갱신은 brawlstars 의 데이터를 갱신하는 기능이라 brawlstars 와 밀접하다.
- 버린 안: renewal 을 player 도메인으로 넓히고 `brawlstars → player` 로 둔다(2026-12-01 에 골랐다가 2026-12-03 에 되돌렸다) — 어떤 기능이 더해질지 모르는 때에 player 로 넓히는 것은 이르다
- 버린 안: renewal 을 brawlstars 의 하위 도메인으로 둔다 — 갱신 상태의 변경과 brawlstars 데이터의 저장이 한 트랜잭션일 필요가 없고, 갱신 안에 플레이어 통계 같은 일이 더해질 수 있다
- 버린 안: "외부와 밀접한 도메인은 최대한 바깥에 둔다"를 원칙으로 남긴다(`brawlstars → player` 의 이유였다) — 그 방향을 되돌린 뒤로 적용되는 줄이 없어, 이 문장만 보고 방향을 다시 뒤집자는 근거로 쓰일 수 있다
- 비용: 하위 도메인으로 두었다면 일 없이 사라졌을 renewal 과 brawlstars 사이의 어긋남을 풀 일이 남는다

## 2. 공식 API 는 brawlstars 가 맡고, 연동만 맡는 도메인은 두지 않는다
statistics 와 operation 도 brawlstars 를 바라본다. 다른 도메인이 공식 API 를 직접 부르는 것은 brawlstars 가 받아 주는 것으로 푼다.
- 이유: 외부와 밀접한 도메인은 brawlstars 다. 다른 도메인이 아예 바라보지 않게 하는 것은 아니다.
- 버린 안: 공식 API 연동만 맡는 도메인을 따로 둔다 — 이유와 같다

## 3. `renewal → statistics` 관계를 둔다
갱신으로 새 전적이 반영되면 플레이어 브롤러 통계의 반영을 갱신 실행이 statistics 에 맡긴다.
- 이유: 갱신은 여러 일을 시키는 흐름이고, 그 안에 플레이어 통계 같은 일이 더해질 수 있다.
- 버린 안: brawlstars 가 '새 전적 반영' 이벤트를 내고 statistics 가 받는다(2026-12-05 까지의 목표) — 전적을 저장하는 곳이 갱신 실행 한 곳뿐이라 갱신 실행이 맡길 수 있고, 이벤트를 만들 필요가 없다
- 다시 볼 때: 갱신 말고 전적을 저장하는 경로가 생기면. 그 경로도 statistics 에 알려야 한다

## 4. 전투 수집 전체를 statistics 에서 brawlstars 로 옮긴다
수집 전투와 수집 대상 플레이어, 수집, 모드의 수집 유형, 수집 대상 플레이어를 찾는 잡이 brawlstars 의 하위 도메인 collection 으로 간다. statistics 에는 집계와 조회, 플레이어 브롤러 통계가 남는다. 수집 필터의 기준값은 brawlstars 의 수집 규칙이다.
- 이유: 저장된 것이 브롤스타즈 데이터 그대로이고, 통계만을 위한 것이 아니라 로그에 가깝다.
- 버린 안: 전투 수집을 statistics 에 둔다(2026-12-06 까지의 경계) — statistics 가 공식 API 를 직접 부르게 된다
- 버린 안: 수집 필터의 기준값을 statistics 가 정한다 — brawlstars 의 수집이 statistics 의 결정을 따르게 되어 관계 표에 없는 `brawlstars → statistics` 가 생긴다
- 비용: brawlstars 가 더 커진다. 코드와 테이블의 이름이 statistics 의 이름으로 남아 이름을 바꾸는 일이 남는다
