# 해소 2번: 수집 대상 플레이어 잡이 태그를 직접 읽는다

부모 스펙: [도메인 중심 구조 설계](2026-11-13-domain-centric-structure-design.md) §7 의 해당 줄, §9.2 의 2번.

## 의도

배치의 수집 대상 플레이어 잡(brawlstars)은 수집한 전투에서 플레이어 태그를 모아 `collection_player` 에 없는 태그만 등록한다. 지금은 statistics 의 전투 조립기(`StatsBattleAssembler`)로 전투 모델을 만든 뒤 거기서 태그를 꺼낸다. 관계 표에 `brawlstars → statistics` 가 없으므로 방향 위반이다. 수집 전투는 brawlstars 의 것이니 태그도 brawlstars 안에서 읽는다.

## 범위

- 고정 위반 다섯 개를 없앤다. `CollectionPlayerSyncJobItemWriter` 가 `StatsBattle`·`StatsBattleTeamPlayer` 를, `CollectionPlayerSyncJobConfig` 가 `StatsRankBattle`·`StatsResultBattle`·`StatsBattleAssembler` 를 쓰던 것이다.
- 동작은 바꾸지 않는다. 잡 이름, 스텝 이름, 잡 파라미터 이름, 등록 규칙(중복을 없애고 이미 있는 태그는 건너뛴다)은 그대로다.
- `StatsBattleAssembler` 와 statistics 코드는 건드리지 않는다.

## 설계

- `CollectionBattlePlayerTagReader`(`batch.brawlstars.implement.collection`)를 둔다. `rankTagsOf` 와 `resultTagsOf` 가 수집 전투 묶음에서 태그 집합을 돌려준다.
  - teams 문서가 있는 전투는 문서의 모든 팀원에서 태그를 읽는다.
  - 문서가 없는 전투는 팀원 행에서 읽는다. 묶음마다 조회는 한 번이다. 전투 날짜 집합과 전투 번호의 최소·최대 범위로 `findAll` 하고 대상 전투의 행만 쓴다. 조립기의 `findRowTeams` 와 같은 방식이다.
  - 문서도 행도 없는 전투는 `check` 로 실패한다. 메시지는 조립기와 같은 모양이다.
- `CollectionPlayerSyncJobItemWriter` 는 전투를 모델로 바꾸는 함수 대신 `tagsOf: (List<TBattle>) -> Collection<String>` 을 받는다.
- `CollectionPlayerSyncJobConfig` 는 조립기 대신 태그 읽기를 주입받고 `tagReader::rankTagsOf`·`tagReader::resultTagsOf` 를 잇는다.

## 검토한 대안

- 조립기를 계속 쓴다: 방향 위반이 그대로 남는다.
- 조립기를 brawlstars 로 옮긴다: statistics 가 집계에 쓰는 것이라 주인이 statistics 다. 옮기면 방향이 거꾸로 된다.

## 확인

- `CollectionBattlePlayerTagReaderTest`: 문서만, 행만, 섞인 묶음, 랭크, 문서도 행도 없는 전투.
- `CollectionPlayerSyncJobItemWriterTest`: 기존 사례를 새 생성자에 맞췄고, 섞인 묶음에서 태그 읽기가 한 번 불리는 것을 본다.
- `CollectionBattlePlayerTagReaderTest` 는 팀원 행 조회가 묶음당 한 번인지(날짜가 둘이어도), 문서만 있는 묶음은 조회하지 않는지, 문서도 행도 없는 전투가 그 전투의 번호와 테이블 이름으로 실패하는지, 문서와 행이 함께 있으면 문서의 태그만 읽는지도 고정한다.
- 아키텍처 테스트: 이 항목에서 줄어든 것은 `PINNED_CROSS_DOMAIN` 20 → 15 뿐이다. `PINNED_SOURCE_RULES` 는 이 항목이 건드리지 않았고 해소 3번 뒤 12 다.
- 조립기가 하던 팀·팀원 순서 점검 둘은 가져오지 않았다. 태그를 모으는 일은 순서에 기대지 않기 때문이다.
