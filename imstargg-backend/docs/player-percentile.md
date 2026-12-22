# 플레이어 백분위 잡 운영

core-batch 의 `playerPercentileJob` 이다. 한 시간마다 플레이어 스냅샷(`collection_player_snapshot`)을 백분위 값 테이블(`player_percentile_value`)로 옮기고, 옮긴 지점을 기준 시각으로 창 안의 줄을 등록 시기로 가중해 통째로 다시 세어 분포의 한 세대(`player_percentile_generation` · `player_percentile_distribution`)를 낸다. 지점은 `player_percentile_checkpoint` 의 한 줄, 경쟁전 시즌이 처음 보인 때는 `player_percentile_ranked_season` 에 둔다. 설계는 `docs/superpowers/specs/2026-12-03-player-percentile-design.md`, 가중의 설계는 `docs/superpowers/specs/2026-12-22-player-percentile-registration-weight-design.md`(배포 차례와 되돌리기는 8절), 한 실행의 비용 측정은 [player-percentile-measure.md](player-percentile-measure.md) 에 있다.

잡의 운영은 이 문서의 요약 로그와 SQL 로 본다. 1단계는 잡뿐이었고, 2단계에서 core-api 에 조회 API 를 더했다(7절). 화면은 릴리스 2026.12.9 부터 있다.

설정은 `app.statistics.player-percentile.*` 이고 기본값이 설계가 고정한 값이다(`core/core-batch/src/main/resources/application.yml`). 창의 길이(`trophy-window-days`, `ranked-window-divisor`, `ranked-window-cap-hours`)는 바꾸면 다음 실행에 반영되고 다시 모을 것이 없다. 남기는 세대는 `keep-generations`(48)개다.

**모집단은 풀 전체의 유효 계정이다.** 풀은 수집 대상 플레이어 테이블(`stats_player`)의 모든 줄이고, 유효 계정은 거기서 없는 태그와 빈 계정을 뺀 것이다. 스냅샷 수집이 통계 대상 표시(`statistics_target`)와 상태(전투 기록을 볼 수 없음)를 가리지 않으므로 백분위도 가리지 않는다. 표시의 뜻은 [통계 대상 표시](stats-battle-data-strategy.md#11-수집-대상-플레이어와-통계-대상-표시)에 있다.

**분포는 표본을 등록 시기로 가중해 추정한 풀의 분포다.** 표본은 창 안에 받은 줄이다. 어느 등록 시기의 계정이 표본에 많이 들었는지가 값을 바꾸지 않게 한다. 이유와 버린 안은 [결정 기록](../../docs/superdomain/adr/2026-12-22-percentile-whole-pool-weighted-by-registration.md)에 있다.

- **층**: 풀 ID 를 50만 개씩 나눈 것이다(`ID ÷ 500,000` 의 몫). ID 는 등록한 차례대로 붙으므로 한 층의 계정은 등록 시기가 비슷하다.
- **가중치** = 그 층의 풀 줄 수 ÷ 창 안의 표본 줄 수. 표본 한 줄이 풀의 몇 줄을 대표하는지다. 두 줄 수에는 없는 태그와 빈 계정도 든다. 값을 셀 때는 둘을 뺀다.
- 표본이 100줄 미만인 층은 바로 앞(더 오래된) 층과 한 묶음으로 합쳐 같은 가중치를 쓴다.
- 가중치는 창마다 따로 낸다. 총 트로피와 브롤러 트로피는 트로피 창(7일), 경쟁전은 그 세대가 고른 창이다.
- 분포의 `denominator` 와 `counts` 는 **가중한 계정 수**(추정한 풀의 계정 수)다. `sample_count` 는 **표본의 계정 수**(가중 전)이고, 하한 1,000 은 이것으로 따진다. `sample_count` 가 null 이면 이 열이 생기기 전의 세대이고 `denominator` 가 곧 표본의 계정 수다.
- 아래 둘이면 잡이 실패하고 앞 세대가 그대로 읽힌다. 실행이 겹쳤는지 먼저 본다(2절).
  - `표본을 센 뒤 값 줄이 바뀌었다: …`: 층마다 표본을 센 뒤 값 줄을 읽는 사이에 값 줄이 바뀌었다.
  - `표본이 풀보다 많은 층이 있다: …`: 세는 범위가 어긋났다.

## 1. 요약 로그

세대를 낸 실행마다 갈래 하나에 info 한 줄씩 남긴다. 모두 `[playerPercentileJob] <갈래> key=value …` 이고 키는 한 칸씩 띄운다.

```
[playerPercentileJob] 옮기기 read=<n> inserted=<n> updated=<n> skipped=<n> previousCheckpoint=<시각|-> checkpoint=<시각|-> elapsedMs=<n>
[playerPercentileJob] 옮긴 구성 found=<n> notFound=<n> emptyAccount=<n> averageBrawlerCount=<n|->
[playerPercentileJob] 다시 세기 generation=<세대 ID> referenceAt=<시각> read=<n> elapsedMs=<n> trophyDenominator=<n>
  rankedDenominator=<n|-> brawlerCount=<n> minBrawlerDenominator=<n|-> maxBrawlerDenominator=<n|-> distributionValueCount=<n>
  trophySampleCount=<n> rankedSampleCount=<n|-> minBrawlerSampleCount=<n|->
[playerPercentileJob] 가중 trophyStrata=<n|-> trophyGroups=<n|-> trophyMinGroupSample=<n|-> trophyMinWeight=<가중치|->
  trophyMaxWeight=<가중치|-> rankedGroups=<n|-> rankedMinGroupSample=<n|-> rankedMinWeight=<가중치|-> rankedMaxWeight=<가중치|->
  unweighted50000=<백분위|-> weighted50000=<백분위|-> unweighted100000=<백분위|-> weighted100000=<백분위|-> countElapsedMs=<n>
[playerPercentileJob] 경쟁전 seasonCounts=<시즌 ID:수,…|-> participants=<n|-> nonParticipants=<n|-> currentSeason=<시즌 ID|->
  seasonAgeHours=<n|-> windowHours=<n|->
[playerPercentileJob] 분위수 trophyMedian=<값|-> trophyTop10=<값|-> trophyTop1=<값|-> rankedMedian=<값|-> rankedTop10=<값|-> rankedTop1=<값|->
[playerPercentileJob] 경쟁전 창별 1h.participants=<n> 1h.ranked3000=<백분위|-> 1h.ranked4500=… 1h.ranked6000=… 1h.ranked7500=…
  3h.… 6h.… 12h.… 24h.… 72h.… 168h.…(창마다 같은 다섯 키)
[playerPercentileJob] 트로피 창별 1d.trophyDenominator=<n> 1d.trophyMedian=<값|-> 1d.trophyTop10=<값|-> 1d.trophyTop1=<값|->
  1d.minBrawlerDenominator=<n|-> 3d.… 7d.…(창마다 같은 다섯 키)
[playerPercentileJob] 표기 흔들림 trophy10000=<탐침> trophy30000=… trophy50000=… trophy80000=… ranked3000=<탐침|-> ranked4500=…
  ranked6000=… ranked7500=… maxBrawler=<브롤러 ID|-> minBrawler=<브롤러 ID|-> maxBrawler500=<탐침|-> maxBrawler1000=…
  maxBrawler1500=… minBrawler500=<탐침|-> minBrawler1000=… minBrawler1500=…
```

(들여 쓴 줄은 앞 줄에 한 칸으로 이어진다. 실제 로그는 갈래마다 한 줄이다.)

- 값이 없어도 키를 빼지 않고 `-` 로 적는다. 시각은 ISO-8601 UTC(`2026-12-12T01:02:03.456Z`)다.
- 백분위는 `100 × 같거나 높은 계정 수 ÷ 분모` 를 소수 넷째 자리까지 남기고 그 아래를 버린 값이다. 화면의 표기(반올림, 소수 둘째 자리)가 아니다. 분모가 0 이면 `-` 다.
- 분위수(`…Median` · `…Top10` · `…Top1`)는 같거나 높은 계정이 분모의 50 · 10 · 1% 이상인 값 가운데 가장 높은 값이다. 몫이 아니라 값(트로피, 점수)이다. 분모가 0 이면 `-` 다.
- **줄 수.** 세대를 낸 실행은 아홉 줄이다. 현재 시즌이 없으면(기준 시각에서 24시간 안에 시즌 0 이 아닌 줄이 없으면) `경쟁전 창별` 줄이 빠져 여덟 줄이다. 표본이 적은 층이 있으면 warn 한 줄이 더 있다(1.3).
- **요약이 없는 실행.** 옮긴 스냅샷이 한 줄도 없어 기준 시각이 없으면(워커보다 배치가 먼저 나간 때) 세대를 내지 않고 요약 줄도 남기지 않는다. 그때는 `시작` 줄과 `[playerPercentileJob] 옮긴 스냅샷이 한 줄도 없어 기준 시각이 없다. 세대를 내지 않고 끝낸다` 라는 info 한 줄만 있다. 옮기기가 실패하면 요약 없이 잡이 실패한다(실패 알림이 온다). 앞 세대가 그대로 읽힌다.
- 실행마다 앞에 `[playerPercentileJob] 시작 - syncFrom=…, overwrite=…` 가 있다. 뒤의 `[playerPercentileJob] 완료 - generationId=…, referenceAt=…` 는 세대를 낸 실행에만 있다.

**가중한 수와 그대로 센 수.** 세대가 내는 값은 가중한 수로 보고, 표본이 넉넉한지(하한 1,000)는 그대로 센 수로 본다.

| 갈래 | 수 |
|---|---|
| `옮기기` · `옮긴 구성` | 그대로 센 수(이 실행이 옮긴 줄) |
| `다시 세기` | `…Denominator` 는 가중한 수, `read` · `…SampleCount` 는 그대로 센 수 |
| `가중` | `weighted…` 는 가중한 수, `…MinGroupSample` · `unweighted…` 는 그대로 센 수 |
| `경쟁전` · `경쟁전 창별` · `트로피 창별` | 모두 그대로 센 수 |
| `분위수` · `표기 흔들림` | 모두 가중한 수 |

**`트로피 창별` 의 분모는 `다시 세기` 의 분모와 이름이 비슷해도 다른 수다.** `트로피 창별` 의 `<d>d.trophyDenominator` · `<d>d.minBrawlerDenominator` 는 그 창의 표본의 계정 수(그대로 센 수)이고, `다시 세기` 의 `trophyDenominator` · `minBrawlerDenominator` 는 가중해 추정한 풀의 계정 수다. 둘을 견주지 않는다. `7d.trophyDenominator` 와 같은 뜻인 키는 `다시 세기` 의 `trophySampleCount` 다(트로피 창이 7일일 때).

### 1.1 키의 뜻

| 갈래 | 키 | 뜻 | 평소 |
|---|---|---|---|
| 옮기기 | `read` | 읽은 스냅샷 줄 수. 지점에서 여유(10분)만큼 거슬러 다시 읽은 줄도 든다. `read = inserted + updated + skipped` 다 | 한 시간치 약 1.8만 + 여유분 약 3,000. 6시 · 19시(UTC) 실행을 건너뛰므로 7시 · 20시 실행은 두 시간치다(6절) |
| | `inserted` / `updated` | 값 줄이 없어 넣은 수 / 고쳐 쓴 수 | 처음 한 바퀴(약 25일)는 `inserted` 가 크고 점점 `updated` 로 넘어간다 |
| | `skipped` | 값 줄의 받은 시각이 스냅샷보다 늦거나, 같고 덮어쓰기가 아니어서 쓰지 않은 수 | 여유 안에서 다시 읽은 수쯤 |
| | `previousCheckpoint` / `checkpoint` | 옮기기 전 / 뒤의 지점. 처음이면 앞은 `-`. 뒤는 앞보다 이르지 않다(되돌려 옮겨도 내려가지 않는다) | 한 시간쯤 나아간다(20시(UTC) 실행은 두 시간쯤). 순회가 멈추면(API 점검 등) 머문다 |
| | `elapsedMs` | 옮기기에 걸린 시간 | 측정에서 1.8만 줄에 12~18초 |
| 옮긴 구성 | `found` / `notFound` | 이번에 쓴 줄(넣은 줄 + 고친 줄) 가운데 있는 계정 / 없는 태그. `found + notFound = inserted + updated` 다. 건너뛴 줄은 세지 않는다 | |
| | `emptyAccount` | `found` 가운데 빈 계정 | |
| | `averageBrawlerCount` | 가진 브롤러 수의 합 ÷ `found` 를 정수로 내린 값. `found` 가 0 이면 `-` | |
| 다시 세기 | `generation` | 이 실행이 쓴 세대의 ID. 지금 읽히는 세대라는 뜻이 아니다(아래) | |
| | `referenceAt` | 기준 시각. 이 실행의 `옮기기` 의 `checkpoint` 와 같다. 배치의 시계가 아니다 | |
| | `read` | 다시 세기가 읽은 값 줄 수. 기준 시각에서 거슬러 7일(가장 긴 창) 안의 줄이고, 설정한 창 밖의 줄과 기준 시각보다 늦은 줄도 든다 | 약 300만 |
| | `elapsedMs` | 층마다 줄 수 세기 · 읽기 · 세기 · 세대 쓰기 · 앞 세대 정리에 걸린 시간 | 측정에서 7일 창 330만 줄에 약 271초 |
| | `trophyDenominator` | 총 트로피의 분모. 가중한 계정 수(추정한 풀의 유효 계정 수)다 | 풀의 줄 수보다 조금 작다 |
| | `rankedDenominator` | 경쟁전의 분모. 가중한 참가자 수다. 현재 시즌이 없으면 `-`. 하한은 이 키가 아니라 `rankedSampleCount` 로 본다 | |
| | `brawlerCount` | 분포가 난 브롤러 수(창 안에 센 계정이 있는 브롤러) | |
| | `minBrawlerDenominator` / `maxBrawlerDenominator` | 브롤러 분모(가중한 계정 수)의 가장 작은 / 큰 값 | |
| | `distributionValueCount` | 세대에 쓴 분포의 값 가짓수 합 | |
| | `trophySampleCount` | 총 트로피 분포에 든 표본의 계정 수. 그대로 센 수이고 없는 태그와 빈 계정은 들지 않는다 | 약 300만 |
| | `rankedSampleCount` | 세대의 경쟁전 창에 든 표본의 참가자 수. 현재 시즌이 없으면 `-`. 하한(1,000) 미만이어도 그대로 적고, 그때는 조회가 경쟁전 값을 내지 않는다 | |
| | `minBrawlerSampleCount` | 브롤러마다의 표본의 계정 수 가운데 가장 작은 값. `minBrawlerDenominator` 의 브롤러와 다를 수 있다. 브롤러가 없으면 `-` | 하한(1,000)을 넘는다. 새 브롤러가 나온 직후에는 못 미칠 수 있다 |
| 가중 | `trophyStrata` / `trophyGroups` | 트로피 창의 층의 수(합치기 전) / 합친 뒤의 묶음의 수. 창에 표본이 하나도 없으면 `trophy…` 키는 모두 `-` | 둘이 같다. 가장 새 층이 갓 시작돼 표본이 100줄 미만이면 하나 차이 난다. 더 벌어지면 옛 층의 표본이 마른 것이다(1.3) |
| | `trophyMinGroupSample` | 표본이 가장 적은 묶음의 표본 줄 수. 없는 태그와 빈 계정도 든다 | 1,000 이상. 가장 새 층이 갓 시작됐을 때는 더 작을 수 있다 |
| | `trophyMinWeight` / `trophyMaxWeight` | 가중치의 가장 작은 / 큰 값(소수 둘째 자리로 반올림). 1 보다 작을 수 없다 | |
| | `rankedGroups` / `rankedMinGroupSample` / `rankedMinWeight` / `rankedMaxWeight` | 세대의 경쟁전 창의 가중치에서 같은 것. 현재 시즌이 없으면 `-` | 시즌 초에는 창이 짧아 `rankedMinGroupSample` 이 작다 |
| | `unweighted50000` / `weighted50000` / `unweighted100000` / `weighted100000` | 총 트로피 5만 · 10만의 백분위. `unweighted…` 는 트로피 창을 그대로 센 것이고 `weighted…` 는 가중한 것(세대의 값)이다 | 둘의 차이가 가중이 옮긴 만큼이다 |
| | `countElapsedMs` | 층마다 표본과 풀의 줄 수를 세는 데 걸린 시간. `다시 세기` 의 `elapsedMs` 에 든다 | 10초 안. 2026-12-22 에 운영에서 잰 두 쿼리가 3.3초였고, 풀이 자라면 는다 |
| 경쟁전 | `seasonCounts` | 기준 시각에서 24시간 안의 줄을 시즌 ID 차례로 센 것(`0:300,51:1200`). 시즌 0 포함, 참가 · 미참가 합, 빈 계정과 없는 태그 제외 | 시즌 0 의 수는 초기화 직후에 는다 |
| | `participants` / `nonParticipants` | 세대의 경쟁전 창에 든 표본의 참가자 수(`다시 세기` 의 `rankedSampleCount`) / 같은 시즌 · 같은 창의 미참가 수. 둘 다 그대로 센 수다 | |
| | `currentSeason` / `seasonAgeHours` / `windowHours` | 현재 시즌, 시즌 나이(시간), 고른 창(시간). 현재 시즌이 없으면 `seasonCounts` 밖은 모두 `-`. 처음 보인 때를 모르는 시즌(기록이 하나도 없던 첫 실행에서 본 시즌)은 `seasonAgeHours` 가 `-` 이고 창이 상한이다 | |
| 분위수 | `trophy…` / `ranked…` | 세대의 총 트로피 · 경쟁전 분포(가중한 것)의 분위수 | |
| 경쟁전 창별 | `<h>h.participants` / `<h>h.ranked<점수>` | 현재 시즌을 창 1 · 3 · 6 · 12 · 24 · 72 · 168시간으로 셌을 때의 표본의 참가자 수와 랭크 시작 점수 3000 · 4500 · 6000 · 7500 의 백분위. 그대로 센 값이다 | |
| 트로피 창별 | `<d>d.trophyDenominator` / `<d>d.trophy…` / `<d>d.minBrawlerDenominator` | 창 1 · 3 · 7일로 셌을 때의 표본의 계정 수(총 트로피) · 분위수와, 브롤러마다의 표본의 계정 수 가운데 가장 작은 값. 그대로 센 값이다. `다시 세기` 의 가중한 분모와 견주지 않는다 | |
| 표기 흔들림 | `trophy<값>` / `ranked<점수>` / `maxBrawler<값>` / `minBrawler<값>` | 탐침 `<같거나 높은 계정 수>/<분모>:<백분위>`. 두 수 모두 세대의 가중한 수다. 분모가 0 이면 `0/0:-`, 분포가 없으면(현재 시즌이 없거나 브롤러가 없으면) `-` | |
| | `maxBrawler` / `minBrawler` | 세대의 창에 든 브롤러 가운데 분모가 가장 큰 것 / 작은 것의 브롤러 ID. 분모가 같으면 ID 가 작은 쪽 | 실행마다 바뀔 수 있다 |

- **`generation` 이 가장 새 세대가 아닐 수 있다.** 세대는 기준 시각이 늦은 차례(같으면 ID 가 큰 차례)로 48개(`keep-generations`)를 남기고, 남기지 않는 세대는 세대를 쓰는 트랜잭션 안에서 지운다. 기준 시각은 내려가지 않으므로(`syncFrom` 으로 되돌려도 앞 지점보다 이르지 않다) 이 실행이 쓴 세대는 남는다. 정기 실행과 겹치면 다른 실행이 더 늦은 기준 시각의 세대를 먼저 써 이 세대가 가장 새 세대가 아닐 수 있다(남기는 수보다 많은 세대가 그 사이에 나면 지워져 없을 수도 있다). 2절의 절차대로 한 실행에서는 생기지 않는다.
- **평균 키의 이름.** 평균 키는 `averageBrawlerCount` 다. 계획 문서(`docs/superpowers/plans/2026-12-10-player-percentile-distribution.md`)에는 `avgBrawlerCount` 로 적혀 있으나, 용어 사전이 `avg` 를 쓰지 않아 코드에서 바꿨다. 로그를 거를 때는 `averageBrawlerCount` 로 찾는다.

### 1.2 설계 4장의 확인 항목을 보는 곳

| 확인 | 보는 줄 · SQL |
|---|---|
| 2 풀 구성 | `옮긴 구성` 의 `found` · `notFound` · `emptyAccount` 의 비율을 며칠 동안 견준다. 이번에 쓴 줄만의 비율이다 |
| 3 빈 계정 규칙 | 수는 `옮긴 구성` 의 `emptyAccount`. 판정된 줄과 경계의 줄(트로피 0 인데 레벨 2 이상 등)은 값 테이블의 판정 열(`trophies`, `highest_trophies`, `exp_level`, `brawler_count`, `victories_*`)로 연다 |
| 4 경쟁전 참가 규칙 | `경쟁전` 의 `participants` · `nonParticipants` · `seasonCounts`. 랭크마다 미참가로 판정된 줄의 점수가 한 값에 모이는지(랭크 → 시작 점수 표의 짝)는 값 테이블의 `ranked_rank` · `ranked_elo` · `highest_season_ranked_elo` 로 본다. 결정 11 의 두 한계 가운데 (a) 시작 점수를 모르는 랭크(마스터 II 이상)에서 점수와 시즌 최고가 같은 줄의 수도 같은 열로 세고, (b) 미참가로 판정된 줄 몇십 개는 전투 기록을 열어 이번 시즌 경쟁전이 있는 몫을 본다 |
| 6 분포의 상식 확인 | `분위수` 의 `trophyMedian`(총 트로피의 중앙값). 한 값(공식 랭킹 200위의 트로피 등)의 백분위는 4절의 "한 값의 백분위" SQL |
| 10 경쟁전의 창 | `경쟁전 창별` 의 창마다의 참가자 수와 시작 점수의 백분위. 그대로 센 값이라 참가자 수를 하한과 바로 견준다. 초기화 뒤 첫 주는 하루 몇 번, 그 밖에는 하루 한 번 본다 |
| 12 값 테이블과 다시 세기 | `옮기기` 의 `elapsedMs`, `다시 세기` 의 `read` · `elapsedMs` · `distributionValueCount`. 테이블 · 세대의 크기와, 분포를 SQL 로 다시 낸 것과의 견줌은 4절. 힙(최대 512MiB)은 요약 로그에 없다. 파드 메모리(cAdvisor)와 `OOMKilled` 로 본다 |
| 13 옮기기의 빠짐 | 3절의 SQL |
| 14 트로피의 창 | `트로피 창별` 의 창마다의 분모 · 분위수 · 브롤러 분모의 가장 작은 값(하한 1,000 을 넘는가). 그대로 센 값이라 하한과 바로 견준다 |
| 15 표기의 흔들림 | `표기 흔들림` 의 탐침을 이웃한 실행끼리 견준다(아래) |

**표기 흔들림을 견주는 법.** 이웃한 실행의 같은 키끼리 견주어, 정수 · 소수 한 자리 · 소수 둘째 자리로 적었을 때 표기가 바뀐 몫을 지표마다 낸다.

- 표기마다 탐침의 `<같거나 높은 계정 수>/<분모>` 에서 `100 × 분자 ÷ 분모` 를 그 자리에서 반올림해 다시 낸다. `:` 뒤의 백분위(넷째 자리 아래를 버린 값)를 다시 반올림하지 않는다. 경계가 어긋난다.
- `maxBrawler…` · `minBrawler…` 는 `maxBrawler` · `minBrawler` 의 브롤러 ID 가 같은 실행끼리만 견준다. 실행마다 다른 브롤러가 골라질 수 있다.
- 지표마다의 표본의 계정 수(`trophySampleCount` · `rankedSampleCount` · `minBrawlerSampleCount`)와 함께 본다. 탐침의 분모는 가중한 수라 크지만, 흔들림은 표본의 크기를 따른다.

### 1.3 표본이 적은 층의 경고

트로피 창에서 가장 새 층을 뺀 층 가운데 표본이 1,000줄 미만인 것이 있으면 warn 한 줄을 남긴다.

```
[playerPercentileJob] 표본이 적은 층이 있다. 옛 계정을 거의 받지 못하고 있을 수 있다 - strata=<층>:<표본 줄 수>,…
```

- **보는 것**: 묶음으로 합치기 전의 층마다 본다. 표본이 하나도 없는 층은 0 이다. 가장 새 층은 등록이 덜 차 적을 수 있어 뺀다. 창에 표본이 하나도 없으면 이 줄은 나지 않고 `가중` 줄의 값이 `-` 다.
- **뜻**: 스냅샷 수집은 아직 받지 않은 계정을 먼저 받는다. 신규 등록(2026-12-22 에 하루 약 32만)이 하루 호출 수(43.2만)에 가까워지면 옛 계정을 받지 못해 옛 층의 표본이 마르고, 가중한 값을 믿을 수 없게 된다. 잡은 실패하지 않고 세대도 그대로 난다.
- **다음 행동**: 하루의 신규 등록과 호출 수를 견준다.
  1. 신규 등록은 `[statsPlayerSyncJob] 요약` 여섯 줄의 `inserted` 합이다([등록 잡](stats-battle-data-strategy.md#115-등록-잡-statsplayersyncjob)).
  2. 호출 수는 두 파드의 `[플레이어 스냅샷 수집] 요약` 의 `fetched + notFound` 하루 합이다([요약 로그](collection-player-snapshot.md#1-요약-로그)). 43.2만보다 크게 적으면 수집이 멈췄거나 느려진 것이므로 그것부터 고친다.
  3. 호출 수가 평소대로인데 신규 등록이 거기에 가까우면, 호출을 늘릴지 받는 차례를 바꿀지 **사용자가 정한다.**
- **전체 수집의 호출량을 올리기 전에 이 여유를 먼저 본다.** 올리면 신규 등록이 는다.

## 2. 수동 실행

**수동 실행은 늘 정기 실행을 멈추고 한다.** 수동 실행과 정기 실행이 겹치면 진 실행이 이미 커밋한 값 줄이 남는다(옮기기는 쪽마다 커밋한다). 층마다 표본을 센 뒤 값 줄을 읽는 사이에 다른 실행이 창 안의 값 줄을 바꿔 두 수가 달라지면, 세던 잡이 실패하고 앞 세대가 그대로 읽힌다(`표본을 센 뒤 값 줄이 바뀌었다: …`). 달라지지 않으면 실패하지 않고, 옛 기준 시각의 세대가 나중에 날 수 있다. 지점의 낙관락은 겹침을 끝에서 알릴 뿐 값 줄을 지키지 못한다. 한 시간 넘게 걸리는 전체 되돌려 옮기기는 매시 정기 실행에 늘 진다(전체 되돌려 옮기기는 스냅샷 전체를 묶음까지 읽는다. 측정의 1.8만 줄에 12~18초로 풀 1,190만 줄을 옮기면 2~3시간이다. 계산값).

1. **CronJob 을 멈춘다.** 이름과 네임스페이스는 `kubectl get cronjob -A | grep player-percentile` 로 찾는다(차트가 붙이는 이름을 확인하지 못했다).

   ```bash
   kubectl -n <네임스페이스> patch cronjob <이름> -p '{"spec":{"suspend":true}}'
   ```

2. **멈췄는지와 돌고 있는 잡이 없는지 본다.** 아래 첫 명령이 `true` 이고, 둘째 명령에 도는 것이 없어야 한다. 돌고 있으면 끝날 때까지 기다린다.

   ```bash
   kubectl -n <네임스페이스> get cronjob <이름> -o jsonpath='{.spec.suspend}'
   kubectl -n <네임스페이스> get jobs,pods | grep player-percentile
   ```

3. **수동 실행을 띄운다.** CronJob 의 틀로 잡을 만들되, 컨테이너 인자의 명령 끝에 잡 인자를 붙여 적용한다.

   ```bash
   kubectl -n <네임스페이스> create job <이름>-manual-<날짜시각> --from=cronjob/<이름> --dry-run=client -o yaml > manual.yaml
   # manual.yaml 의 컨테이너 args 를 고친 뒤
   kubectl -n <네임스페이스> apply -f manual.yaml
   ```

   - 배포 값은 컨테이너 `command` 를 `/bin/sh -c` 로, `args` 를 명령 문자열 하나(`java -jar /app/application.jar --job.name=playerPercentileJob`)로 둔다. 만든 yaml 의 `args` 가 그 문자열인지 보고, 그 문자열 끝에 잡 인자를 붙인다.
     - 전체를 되돌려 덮어쓸 때: `java -jar /app/application.jar --job.name=playerPercentileJob syncFrom=1970-01-01T00:00:00Z overwrite=true`
     - 빠진 줄만 채울 때: `java -jar /app/application.jar --job.name=playerPercentileJob syncFrom=<빠진 줄의 가장 이른 받은 시각>`. 시각은 3절의 SQL 이 내는 ISO-8601 UTC 다.
   - 인자는 `--` 없이 준다. `--syncFrom=…` 처럼 주면 잡 인자가 되지 않으므로 잡이 옮기기 전에 실패한다.
   - 받는 키는 `syncFrom` · `overwrite` · `run.id` 뿐이다. 다른 키(오타 포함)가 있으면 잡이 시작하지 않는다. `overwrite` 는 `true` 나 `false` 만 받는다.
   - 지점보다 늦은 `syncFrom` 은 잡 인자 검사가 거절한다. 그 사이의 줄을 건너뛴 채 지점이 나아가기 때문이다.
   - `overwrite=true` 는 받은 시각이 같은 값 줄도 고쳐 쓴다(옮기는 코드를 고친 뒤나 트로피 묶음의 모양을 바꾼 뒤). 받은 시각이 더 늦은 값 줄은 이때도 덮지 않는다. 빠진 줄만 채울 때는 필요 없다.
   - 만든 yaml 의 `activeDeadlineSeconds` · `backoffLimit` 을 본다. CronJob 의 틀(차트가 정한 값)을 이어받는다. `activeDeadlineSeconds` 가 걸리는 시간(전체 되돌려 옮기기는 2~3시간)보다 짧으면 실행이 끊기므로 늘리거나 지우고, `backoffLimit` 이 0 보다 크면 실패한 실행이 그만큼 다시 뜬다.

4. **끝날 때까지 기다린다.** 도는 동안에도 2의 첫 명령(`get cronjob … -o jsonpath='{.spec.suspend}'`)으로 `.spec.suspend` 가 `true` 로 남아 있는지 본다. `false` 로 바뀌었으면 2의 둘째 명령으로 정기 실행이 떴는지 보고 사용자에게 알린다(아래 ArgoCD 의 셋째 줄). 끝나면 요약 로그의 `옮기기` · `다시 세기` 줄을 본다(`kubectl -n <네임스페이스> logs job/<이름>-manual-<날짜시각> | grep playerPercentileJob`). 되돌려 옮긴 실행이면 `read` 가 `syncFrom` 뒤의 스냅샷 줄 수이고, `checkpoint` 는 `previousCheckpoint` 보다 이르지 않다.

5. **CronJob 을 다시 켠다.** 멈춘 동안 놓친 실행 하나가 바로 뜰 수 있다. 수동 실행이 끝난 뒤라 겹치지 않는다.

   ```bash
   kubectl -n <네임스페이스> patch cronjob <이름> -p '{"spec":{"suspend":false}}'
   ```

**ArgoCD 가 `suspend` 를 되돌리는지는 확인하지 못했다.** 배포 값은 ArgoCD 가 `main` 에서 읽어 자동 동기화(selfHeal)하므로, 손으로 바꾼 `suspend` 를 되돌릴 수 있다.

- 이 리포의 배포 값(`imstargg-deploy/apps/prod/core-batch/values.yaml`)은 `suspend` 를 적지 않는다. 공통 값(`cronjob.*`)과 잡마다의 `name` · `schedule` · `args` · `env` 뿐이다.
- 차트(nct-chart)의 CronJob 틀과 ArgoCD 의 Application 설정은 이 리포 밖에 있어 보지 못했다(2026-12-12).
- 그래서 1 뒤와 4 동안 2의 첫 명령으로 `.spec.suspend` 가 `true` 로 남아 있는지 본다. 3 을 하기 전에 되돌려진 것을 보면 수동 실행을 띄우지 않고 사용자에게 알린다. 도는 동안 되돌려지면 사용자에게 알리고, 끝난 뒤 3절의 SQL 로 빠짐을 본다. 같은 줄을 여러 번 옮겨도 결과가 같으므로 다시 돌리면 된다.

## 3. 옮기기가 빠뜨리지 않았는지

설계 4장의 13 이다. 하루 한 번 본다.

대상은 받은 시각이 지점에서 여유(10분)를 뺀 때와 같거나 이른 스냅샷이다. 그보다 늦은 줄은 다음 실행이 옮기므로 평소에도 어긋나 보인다. 두 수가 모두 0 이어야 한다. 지점이 비어 있으면(첫 실행 전 · 첫 실행 실패) 두 수가 0 으로 나와 빠짐이 없는 것처럼 보이므로, 먼저 `select synced_received_at from player_percentile_checkpoint` 로 지점이 있는지 본다(줄이 없거나 null 이면 비어 있다).

```sql
select count(*) filter (where v.collection_player_id is null)  as missing,
       count(*) filter (where v.received_at <> s.received_at) as differs
from collection_player_snapshot s
left join player_percentile_value v on v.collection_player_id = s.collection_player_id
where s.received_at <= (select synced_received_at from player_percentile_checkpoint) - interval '10 minutes';
```

스냅샷 테이블 전체를 읽으므로 오래 걸린다. 날마다 볼 때는 `and s.received_at > (select synced_received_at from player_percentile_checkpoint) - interval '1 day'` 를 더해 하루치로 좁혀도 된다.

값 테이블에만 있는 줄(스냅샷이 지워진 줄)은 따로 센다. 스냅샷은 지우지 않으므로 0 이어야 한다.

```sql
select count(*) as value_only
from player_percentile_value v
where not exists (select 1 from collection_player_snapshot s where s.collection_player_id = v.collection_player_id);
```

`missing` 이나 `differs` 가 0 보다 크면 2절의 절차로 빠진 줄을 채운다. `syncFrom` 은 아래가 내는 시각이다. 지점이 비어 있으면 아래도 null 을 낸다.

```sql
select to_char(min(s.received_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as sync_from
from collection_player_snapshot s
left join player_percentile_value v on v.collection_player_id = s.collection_player_id
where s.received_at <= (select synced_received_at from player_percentile_checkpoint) - interval '10 minutes'
  and (v.collection_player_id is null or v.received_at <> s.received_at);
```

## 4. 분포를 값 테이블과 견주기

설계 4장의 12 다. 한 세대를 골라 총 트로피와 경쟁전의 가중한 분포를 값 테이블과 풀에서 다시 내어, 분포의 분모 · 같거나 높은 계정 수와 맞는지 본다. 브롤러 트로피는 묶음 안에 있어 SQL 로 세지 않는다(테스트가 본다).

- 가장 새 세대는 `order by reference_at desc, player_percentile_generation_id desc limit 1` 로 고른다. 창은 `received_at > reference_at - 창 and received_at <= reference_at` 이고, 창의 길이는 세대에 적힌 것(`trophy_window_hours`, `ranked_window_hours`)이다.
- 세는 계정은 다시 세기와 같다. `result = 'FOUND'` 이고 빈 계정이 아닌 줄이다. 값 열이 비어 있으면 0 으로 읽는다. 가중치의 줄 수에는 없는 태그와 빈 계정도 든다.
- 실행이 끝난 뒤, 다음 정기 실행(6시 · 19시(UTC)를 뺀 매시 50분)이 옮기기 전에 돌린다. 그 사이에 옮기기가 돌면 창 안의 줄이 바뀌어 수가 조금 다르다. 고른 세대가 마지막 `다시 세기` 줄의 `generation` 인지 먼저 본다.
- **등록 잡(09:00 KST)이 풀에 줄을 넣는 동안 돌리면 어긋난다.** 풀의 수가 세대 때와 다르다. 등록 잡이 끝난 뒤에 난 세대로 본다.
- 값 테이블의 창(7일이면 약 300만 줄)과 풀 전체를 읽으므로 오래 걸린다. 문장 시간 제한이 걸린 세션에서는 끝나지 않을 수 있다.

총 트로피. 두 줄(`counted` 는 다시 낸 것, `stored` 는 세대의 것)이 나온다. **층의 표본이 모두 100줄 이상일 때만 맞는다**(`min_sample_rows` 가 100 이상). 그보다 적은 층이 있으면 잡은 앞 층과 합치는데 이 SQL 은 합치지 않는다. `sample_count` 는 같아야 하고, 나머지는 값마다 차이가 1 이하여야 한다. 옛 세대는 `sample_count` 가 null 이고 가중하지 않았으므로 견주지 않는다.

```sql
with g as (
    select player_percentile_generation_id as generation_id, reference_at,
           reference_at - make_interval(hours => trophy_window_hours) as window_from
    from player_percentile_generation
    order by reference_at desc, player_percentile_generation_id desc
    limit 1
),
sample as (
    select v.collection_player_id / 500000 as stratum, count(*) as sample_rows
    from player_percentile_value v, g
    where v.received_at > g.window_from and v.received_at <= g.reference_at
    group by 1
),
pool as (
    select stats_player_id / 500000 as stratum, count(*) as pool_rows from stats_player group by 1
),
weight as (
    select stratum, coalesce(sample_rows, 0) as sample_rows, pool_rows::float8 / nullif(sample_rows, 0) as weight
    from pool left join sample using (stratum)
),
counted as (
    select count(*) as sample_count, round(sum(w.weight)) as denominator,
           round(sum(w.weight) filter (where v.trophies >= 50000)) as at_or_above_50000,
           round(sum(w.weight) filter (where v.trophies >= 100000)) as at_or_above_100000,
           round(sum(w.weight) filter (where v.trophies >= 150000)) as at_or_above_150000
    from player_percentile_value v
    join g on v.received_at > g.window_from and v.received_at <= g.reference_at
    join weight w on w.stratum = v.collection_player_id / 500000
    where v.result = 'FOUND'
      and not (coalesce(v.trophies, 0) = 0 and coalesce(v.highest_trophies, 0) = 0 and coalesce(v.exp_level, 0) = 1
               and coalesce(v.brawler_count, 0) = 1 and coalesce(v.victories_3vs3, 0) = 0
               and coalesce(v.victories_solo, 0) = 0 and coalesce(v.victories_duo, 0) = 0)
),
stored as (
    select d.sample_count, d.denominator,
           (select sum(e.value::bigint) from jsonb_each_text(d.counts) e where e.key::int >= 50000) as at_or_above_50000,
           (select sum(e.value::bigint) from jsonb_each_text(d.counts) e where e.key::int >= 100000) as at_or_above_100000,
           (select sum(e.value::bigint) from jsonb_each_text(d.counts) e where e.key::int >= 150000) as at_or_above_150000
    from player_percentile_distribution d join g on d.player_percentile_generation_id = g.generation_id
    where d.metric = 'TROPHY'
)
select (select min(sample_rows) from weight) as min_sample_rows, 'counted' as source, counted.* from counted
union all
select null, 'stored', stored.* from stored;
```

경쟁전. 세대의 현재 시즌과 경쟁전 창으로 참가자를 가중해 센다. 읽는 법은 총 트로피와 같다. **층의 표본이 모두 100줄 이상일 때만 맞는다**(`min_sample_rows` 가 100 이상). 창이 짧은 시즌 초에는 모자란 층이 있기 쉽고, 그때는 `sample_count` 만 견준다. 층의 표본은 시즌과 참가를 가리지 않고 경쟁전 창 안의 줄을 모두 센 것이다. 세대에 경쟁전이 없으면 `stored` 줄이 없다. 참가 규칙은 "시즌이 현재 시즌이고, (점수가 그 계정의 랭크의 시작 점수이고 시즌 최고도 그 값인 것)이 아니다"이다. 아래 `start_elo` 는 core-enum 의 `RankedParticipationPolicy.START_ELO_BY_RANK` 와 같아야 한다(표를 고치면 함께 고친다). 랭크가 1 보다 작으면 1 로 보고, 표에 없는 랭크(마스터 II 이상)는 참가로 본다.

```sql
with g as (
    select player_percentile_generation_id as generation_id, reference_at, ranked_season_id,
           reference_at - make_interval(hours => ranked_window_hours) as window_from
    from player_percentile_generation
    order by reference_at desc, player_percentile_generation_id desc
    limit 1
),
sample as (
    select v.collection_player_id / 500000 as stratum, count(*) as sample_rows
    from player_percentile_value v, g
    where v.received_at > g.window_from and v.received_at <= g.reference_at
    group by 1
),
pool as (
    select stats_player_id / 500000 as stratum, count(*) as pool_rows from stats_player group by 1
),
weight as (
    select stratum, coalesce(sample_rows, 0) as sample_rows, pool_rows::float8 / nullif(sample_rows, 0) as weight
    from pool left join sample using (stratum)
),
start_elo(ranked_rank, elo) as (
    values (1, 0), (2, 250), (3, 500), (4, 750), (5, 1000), (6, 1250), (7, 1500), (8, 2000), (9, 2500), (10, 3000),
           (11, 3500), (12, 4000), (13, 4500), (14, 5000), (15, 5500), (16, 6000), (17, 6750), (18, 7500), (19, 8250)
),
counted as (
    select count(*) as sample_count, round(sum(w.weight)) as denominator,
           round(sum(w.weight) filter (where v.ranked_elo >= 4500)) as at_or_above_4500,
           round(sum(w.weight) filter (where v.ranked_elo >= 6000)) as at_or_above_6000
    from player_percentile_value v
    join g on v.received_at > g.window_from and v.received_at <= g.reference_at
          and v.ranked_season_id = g.ranked_season_id
    join weight w on w.stratum = v.collection_player_id / 500000
    left join start_elo se on se.ranked_rank = greatest(coalesce(v.ranked_rank, 0), 1)
    where v.result = 'FOUND'
      and not (coalesce(v.trophies, 0) = 0 and coalesce(v.highest_trophies, 0) = 0 and coalesce(v.exp_level, 0) = 1
               and coalesce(v.brawler_count, 0) = 1 and coalesce(v.victories_3vs3, 0) = 0
               and coalesce(v.victories_solo, 0) = 0 and coalesce(v.victories_duo, 0) = 0)
      and (se.elo is null
           or not (coalesce(v.ranked_elo, 0) = se.elo and coalesce(v.highest_season_ranked_elo, 0) = se.elo))
),
stored as (
    select d.sample_count, d.denominator,
           (select sum(e.value::bigint) from jsonb_each_text(d.counts) e where e.key::int >= 4500) as at_or_above_4500,
           (select sum(e.value::bigint) from jsonb_each_text(d.counts) e where e.key::int >= 6000) as at_or_above_6000
    from player_percentile_distribution d join g on d.player_percentile_generation_id = g.generation_id
    where d.metric = 'RANKED'
)
select (select min(sample_rows) from weight) as min_sample_rows, 'counted' as source, counted.* from counted
union all
select null, 'stored', stored.* from stored;
```

한 값의 백분위(가장 새 세대의 총 트로피 분포에서. `:v` 에 값을 넣는다. 경쟁전은 `'RANKED'`, 브롤러는 `'BRAWLER_TROPHY'` 와 `d.brawler_brawlstars_id = <브롤러 ID>`):

```sql
with g as (
    select player_percentile_generation_id as generation_id
    from player_percentile_generation
    order by reference_at desc, player_percentile_generation_id desc
    limit 1
)
select d.sample_count, d.denominator,
       coalesce(sum(e.value::bigint) filter (where e.key::int >= :v), 0) as at_or_above,
       100.0 * coalesce(sum(e.value::bigint) filter (where e.key::int >= :v), 0) / nullif(d.denominator, 0) as percentile
from player_percentile_distribution d
join g on d.player_percentile_generation_id = g.generation_id
cross join lateral jsonb_each_text(d.counts) e
where d.metric = 'TROPHY'
group by d.sample_count, d.denominator;
```

크기(설계 4장의 12. 측정은 갓 넣은 때 본체 13GiB, 한 달 남짓치를 몰아 고쳐 쓴 뒤 본체 19.5GiB 와 인덱스 1.4GiB 였다):

```sql
-- 값 테이블의 본체 · 인덱스 · 죽은 줄 · 자동 정리
select pg_size_pretty(pg_relation_size('player_percentile_value')) as heap,
       pg_size_pretty(pg_indexes_size('player_percentile_value')) as indexes,
       n_live_tup, n_dead_tup, last_autovacuum
from pg_stat_user_tables
where relname = 'player_percentile_value';

-- 최근 세대의 줄 수와 분포 묶음의 크기
select g.player_percentile_generation_id, g.reference_at, count(*) as distribution_rows,
       pg_size_pretty(sum(pg_column_size(d.counts))) as counts_size
from player_percentile_generation g
join player_percentile_distribution d on d.player_percentile_generation_id = g.player_percentile_generation_id
group by g.player_percentile_generation_id, g.reference_at
order by g.reference_at desc, g.player_percentile_generation_id desc
limit 3;
```

## 5. 묶음을 풀지 못해 멈췄을 때

스냅샷의 브롤러 묶음을 풀지 못하면 옮기기가 멈추고 잡이 실패한다. 지점이 나아가지 않으므로 다음 실행도 같은 쪽에서 멈춘다. 그때 옮기기는 그 쪽의 시작 키와 쪽 크기를 error 로그에 남긴다.

```
[플레이어 백분위] 스냅샷 쪽을 읽지 못했다 receivedAt=<시각>, collectionPlayerId=<ID>, pageSize=<n>
```

`receivedAt` 을 `:t`, `collectionPlayerId` 를 `:id`, `pageSize` 를 `:n` 에 넣어(시각은 따옴표로 감싼다) 그 쪽을 다시 읽고 묶음의 모양을 본다.

```sql
select collection_player_id, received_at, result,
       jsonb_typeof(brawlers) as kind,
       (select count(*)
        from jsonb_array_elements(case when jsonb_typeof(brawlers) = 'array' then brawlers else '[]'::jsonb end) e
        where jsonb_typeof(e) <> 'object'
           or not (e ? 'brawlerBrawlStarsId' and e ? 'power' and e ? 'rank' and e ? 'trophies' and e ? 'highestTrophies')) as bad_elements
from collection_player_snapshot
where received_at >= :t and (received_at > :t or collection_player_id > :id)
order by received_at, collection_player_id
limit :n;
```

- `kind` 가 `array` 도 null 도 아닌 줄과 `bad_elements` 가 0 보다 큰 줄이 깨진 줄이다. 기본값이 없는 필드는 계획 A 의 `CollectionPlayerSnapshotBrawler` 의 다섯(`brawlerBrawlStarsId`, `power`, `rank`, `trophies`, `highestTrophies`)이다.
- 값의 형이 틀린 것(수 자리에 글자)은 이 SQL 이 잡지 못한다. 찾지 못하면 그 쪽의 줄을 하나씩 열어 본다.
- 찾은 줄을 어떻게 고칠지는 사용자에게 묻는다.

## 6. 배포 값에 더할 CronJob

`imstargg-deploy/apps/prod/core-batch/values.yaml` 의 `jobs` 에 아래를 더한다. 코드와 같은 커밋 · PR 에 싣지 않는다. 배포 값은 ArgoCD 가 `main` 에서 읽으므로 `main` 에 합쳐지는 순간 CronJob 이 생기고, 새 이미지가 반영되기 전이면 옛 이미지로 떠서(옛 이미지에는 `playerPercentileJob` 이 없다) 실패 알림이 온다. 마이그레이션을 운영 DB 에 적용하고, core-batch 의 새 이미지를 배포해 클러스터 반영을 확인한 뒤 `main` 에 따로 커밋한다.

```yaml
  - name: player-percentile
    # 매시 50분. 6시(UTC)는 k8s 노드 자동 업데이트(06:20~06:55), 19시(UTC)는 DB 호스트 자동 업데이트(19:50)라 건너뛴다
    schedule: "50 0-5,7-18,20-23 * * *"
    args:
      - "java -jar /app/application.jar --job.name=playerPercentileJob"
```

- 6시와 19시를 뺀 매시 50분이다. 시각은 UTC 다(배포 값은 `timeZone` 을 두지 않고 스케줄을 UTC 로 적는다. 차트의 틀은 보지 못했다). 지금 잡들은 0 · 10 · 20 · 30 · 40분에 돌고 200m 배치 파드는 동시에 셋까지만 뜬다.
- 19시(UTC, 04시 KST)를 빼는 까닭: 운영 DB 호스트의 자동 업데이트(unattended-upgrade)가 19:50 UTC 에 돌고, 라이브러리가 바뀌면 Postgres 를 다시 띄워 연결이 끊긴다(SQLSTATE 57P01). 배치는 그 시각에 돌지 않게 한다(`docs/release/2026.11.6.md` 의 재집계 절차도 04:50 KST 를 피한다). 건너뛴 실행의 몫은 다음 실행(20:50)의 옮기기가 따라잡는다. 계획 문서의 `"50 * * * *"` 가 아니라 이 줄을 쓴다. 2026-12-13 에 DB 호스트의 타이머가 19:50 UTC(무작위 지연 없음)인 것을 확인하고 더했다. 타이머를 옮기면 이 일정도 함께 옮긴다.
- 6시(UTC, 15시 KST)를 빼는 까닭: 파드가 도는 k8s 노드의 자동 업데이트가 06:20~06:55 UTC 사이에 돌고, 네트워크 서비스를 다시 띄우는 날에는 파드의 바깥 연결(DB 포함)이 모두 끊긴다(2026-12-03 `rankingCollectJob` 실패). 19시와 같은 종류라 함께 피한다(2026-12-13 사용자 결정). 건너뛴 몫은 07:50 실행이 따라잡는다. 노드 쪽 시각은 2026-12-03 의 기록이고 더할 때 다시 보지 않았다.
- 그래서 하루에 두 번(07:50 · 20:50) 두 시간치를 옮긴다. 그 실행은 계산상 5분을 조금 넘을 수 있다(+12~18초).
- `args` 는 다른 항목처럼 목록이다. 겹침은 공통 값의 `concurrencyPolicy: Forbid` 가 막는다.
- 힙 옵션(`JAVA_TOOL_OPTIONS`)은 더하지 않는다. 측정은 기본 최대 힙(512MiB)으로 했고 모자라지 않았다.
- 첫 실행은 워커가 그때까지 받은 스냅샷을 모두 옮긴다(하루 약 43만 줄씩 쌓인 만큼). 며칠치가 쌓여 있으면 오래 걸리므로 첫 실행의 `옮기기` 줄을 본다. 쌓인 하루치마다 약 5~7분이다(43만 ÷ 1.8만 × 12~18초, 계산값). 한 시간을 넘기면 다음 정기 실행은 `concurrencyPolicy: Forbid` 로 건너뛰고, 끝날 때까지 세대는 없다.
- 지점은 옮기기가 끝날 때에만 올라가므로 끊긴 첫 실행(파드 재시작, 노드의 네트워크 재시작, `activeDeadlineSeconds`)은 다음 실행이 처음부터 다시 읽는다(옮긴 줄은 건너뛴다). 며칠 넘게 쌓였으면 첫 따라잡기를 2절의 절차(정기 실행을 멈춘 수동 실행)로 하고, 만든 yaml 의 `activeDeadlineSeconds` · `backoffLimit` 을 본다.

## 7. 조회 API

core-api 가 가장 새 세대의 분포로 플레이어의 상위 N% 를 낸다. 설계는 `docs/superpowers/specs/2026-12-13-player-percentile-stage-2-design.md` 4.2 ~ 4.4 다.

### 7.1 경로와 응답

`GET /v1/statistics/players/{tag}/percentile`. 인자는 태그뿐이다.

```json
{
  "trophy": "8.07",
  "ranked": null,
  "brawlers": [
    { "brawlerId": 16000000, "trophy": "4.52" },
    { "brawlerId": 16000001, "trophy": "100.00" }
  ]
}
```

- 값은 표기 값(반올림, 소수 둘째 자리)이고 끝의 0 을 채운 문자열이다(`"84.00"`, `"0.01"`, `"100.00"`). 1절의 요약 로그의 백분위(넷째 자리 아래를 버린 값)와 자리 수가 다르다.
- `trophy` · `ranked` 는 값이 없으면 `null` 이다. `brawlers` 에는 값이 있는 브롤러만 브롤러 ID 차례로 싣는다. 브롤러 ID 는 게임의 브롤러 ID 로, 분포의 `brawler_brawlstars_id` 와 같다.
- 분모, 창, 기준 시각, 세대 번호, 계정 수는 싣지 않는다. 그 값은 1절의 요약 로그와 4절의 SQL 로 본다.
- 값이 없어도 200 이다. 태그의 꼴이 틀렸을 때는 같은 자리의 플레이어 통계(`/v1/statistics/players/{tag}/…`)와 같게 답한다. 지금은 500 이고 error 로그가 한 줄 남는다(그 경로들의 기존 동작).

값이 없는 경우. 차례대로 본다.

1. 파드가 든 세대가 없다 → 모두 값 없음.
2. 플레이어가 없거나 삭제된 플레이어다 → 모두 값 없음.
3. 빈 계정이다 → 모두 값 없음. 판정은 집계와 같은 규칙이고, 브롤러 수는 저장된 보유 브롤러 줄의 수다. 보유 브롤러 줄이 하나도 없는 계정은 빈 계정이 아니어서 총 트로피는 나오고 `brawlers` 만 빈다.
4. 총 트로피: 분포 줄이 없거나 표본의 계정 수(`sample_count`)가 하한(1,000) 미만이면 `null`. 분모는 가중한 수라 하한을 따지는 데 쓰지 않는다. `sample_count` 가 null 인 옛 세대는 분모로 따진다.
5. 경쟁전: 세대에 현재 시즌이 없거나, 플레이어의 시즌이 세대의 시즌과 다르거나, 랭크의 시작 점수에 머문 미참가이거나, 분포 줄이 없거나 표본의 계정 수가 하한 미만이면 `null`.
6. 브롤러: 그 브롤러의 분포 줄이 없거나 표본의 계정 수가 하한 미만이면 싣지 않는다.

값은 플레이어 테이블에 저장된 지금 값을 분포에 대어 낸다. 플레이어가 표본에 들었는지는 따지지 않는다. 가장 작은 값은 `"0.01"` 이다(모든 계정보다 높아도 그렇다). 값이 0 이어도 빈 계정이 아니면 `"100.00"` 이다.

### 7.2 core-api 가 세대를 드는 방법

- 파드마다 가장 새 세대(기준 시각이 가장 늦고, 같으면 ID 가 큰 것) 하나의 분포를 앱 안에 든다. 요청마다 분포를 DB 에서 읽지 않는다. 요청마다의 DB 읽기는 플레이어와 보유 브롤러뿐이다.
- 확인 간격은 `app.statistics.player-percentile.latest-generation-read-interval` 이다(`core/core-api/src/main/resources/application.yml`, 60초). 확인을 넘기는 간격이다. 0 이면 요청마다 확인을 넘기고, 음수면 기동하지 않는다.
- 요청은 언제나 든 세대로 바로 답한다. DB 를 읽지 않고 기다리지 않는다. 간격이 지난 뒤 온 요청은 확인 하나를 뒤로 넘기고, 자신은 든 세대로 답한다.
- 뒤의 확인은 파드 안의 읽기 스레드 하나에서 돌고, 기동 때의 읽기(메인 스레드)와도 함께 돌지 않는다. 확인은 가장 새 세대의 번호만 읽어(한 줄) 든 세대와 견주고, 번호가 다를 때만 그 세대의 분포 줄을 모두 읽어 통째로 바꾼다. 확인이 걸려 있는 동안 온 요청은 더 넘기지 않는다. 따로 도는 타이머는 없다. 요청이 없으면 확인도 없다.
- 요청이 한동안 없다가 온 첫 요청은 그때 든 세대(낡았을 수 있다)로 답하고 확인을 넘긴다. 새 세대는 그 확인이 끝난 뒤의 요청부터 보인다.
- 파드는 트래픽을 받기 전에 한 번 읽는다. 이 읽기가 끝나야 준비 상태(`/actuator/health/readiness`)가 켜진다. 운영에서 잰 이 읽기의 시간은 1,237~1,740ms 다(2026-12-13, 세대 11). 세대가 바뀔 때의 읽기는 598~697ms 였다(같은 날, 세대 11 → 12).
- 기동 때의 읽기가 실패하면 든 세대 없이 뜨고, 간격이 지난 뒤의 첫 요청이 확인을 넘긴다. 그때까지 그 파드는 값 없음으로 답한다.
- 파드마다 따로 든다. 새 세대가 나면 길게는 간격만큼 파드끼리 이웃한 세대로 답한다. 그 사이에 새로 고치면 표기가 한 번 오갈 수 있다.
- 배치가 멈추면 마지막 세대로 계속 답한다. 낡았다고 값을 거두지 않는다. 경쟁전은 시즌이 넘어가면 플레이어의 시즌이 세대의 시즌과 달라져 값이 없어진다.
- 세대 테이블이 비면 다음 확인에서 든 세대를 놓고 모두 값 없음으로 답한다.
- 번호나 분포를 읽지 못하면 warn 로그 `[플레이어 백분위 조회] 가장 새 세대 읽기 실패` 를 예외와 함께 남기고, 들고 있던 세대로 계속 답한다. 다음 확인은 간격 뒤다. 기동 때의 읽기가 실패한 파드는 든 세대가 없으므로 다음 확인이 끝날 때까지 모든 요청에 값 없음(200)으로 답한다.

### 7.3 값이 안 보일 때

1. **세대가 있는가.** 1절의 `다시 세기` 요약 줄이 최근에 있는지, `select player_percentile_generation_id, reference_at, ranked_season_id from player_percentile_generation order by reference_at desc, player_percentile_generation_id desc limit 1` 이 줄을 내는지 본다. 막 났으면 간격(60초)이 지난 뒤 온 요청이 넘긴 확인이 끝난 뒤에 바뀐다.
2. **읽기가 실패하는가.** core-api 파드마다 warn 로그 `[플레이어 백분위 조회] 가장 새 세대 읽기 실패` 를 찾는다. 기동 직후에 있었으면 기동 때의 읽기가 실패한 것이다. 그 파드는 간격이 지난 뒤 온 요청이 넘긴 확인이 끝날 때까지 값이 없다. 한 파드만 값이 없으면 그 파드의 로그를 본다. 파드가 내려가는 중에 읽기가 돌고 있었으면 이 warn 이 한 줄 남을 수 있다. 이것은 무시해도 된다.
   - 파드가 든 세대는 info 로그 `[플레이어 백분위 조회] 든 세대를 바꿨다 - generationId=<새 번호>, previousGenerationId=<앞 번호>, readMs=<읽은 ms>` 로 본다. 든 세대가 바뀐 때에만 남는다(첫 읽기, 새 세대로 바꿈, 세대가 사라져 비움). 세대가 없으면 번호 자리에 `없음` 이 온다. 파드마다 마지막 줄의 `generationId` 가 그 파드가 지금 든 세대이고, 위 1 의 SQL 이 낸 번호와 견준다. 세대가 매시간 나면 파드마다 한 시간에 한 줄쯤이다. 새 세대가 난 지 간격이 지나고 요청이 몇 번 왔는데도 줄이 없으면 그 파드는 옛 세대에 머물러 있으므로 warn 을 본다.
   - `readMs` 는 번호와 분포를 읽어 바꾸는 데 걸린 시간이다. 운영에서의 읽기 시간은 이 값으로 본다(7.4 는 같은 기계에서 잰 값이다).
3. **플레이어가 값 없음의 경우에 드는가.** 플레이어 테이블에서 판정에 드는 열을 본다.

   ```sql
   select p.status, p.trophies, p.highest_trophies, p.exp_level, p.victories_3vs3, p.victories_solo, p.victories_duo,
          p.ranked_season_id, p.ranked_rank, p.ranked_elo, p.highest_season_ranked_elo,
          (select count(*) from player_brawler b where b.player_id = p.player_id) as brawler_count
   from player p
   where p.brawlstars_tag = '<태그>';
   ```

   - 태그는 `#` 을 붙인 채 저장된다(예: `'#ABC123'`).

   - 줄이 없으면 없는 플레이어, `status` 가 `DELETED` 면 삭제된 플레이어다.
   - 빈 계정 판정은 4절의 SQL 의 `not (…)` 조건과 같다(`brawler_count` 는 위의 수).
   - 경쟁전만 없으면 `ranked_season_id` 가 위 1 의 SQL 이 낸 세대의 `ranked_season_id` 와 같은지, 랭크의 시작 점수(4절의 표)에 점수와 시즌 최고가 함께 머물렀는지 본다.
4. **표본의 계정 수가 하한 미만인가.** 한 지표 · 한 브롤러만 없으면 4절의 "한 값의 백분위" SQL 로 그 줄의 `sample_count` 를 본다. 1,000 미만이면 값이 없다(null 이면 `denominator` 로 본다). 브롤러의 줄이 없으면 그 세대의 창에 그 브롤러로 센 계정이 없는 것이다.

### 7.4 읽기 측정

운영 풀 크기의 합성 세대 한 벌을 읽는 시간과, 읽은 세대가 드는 힙을 쟀다(2026-12-13, `PlayerPercentileGenerationLoadMeasureTest`, `@Tag("develop")`). 잰 것은 번호로 한 세대의 분포 줄을 모두 읽어 든 모양을 만드는 일(세대를 바꿀 때 하는 읽기)이다.

**이 테스트는 시작할 때 `CleanUp.all()` 로 DB 의 테이블을 모두 비운다.** 다시 잴 때는 새로 만든 임시 DB 에만 붙인다. 운영 DB 나 데이터를 남겨야 하는 DB 에는 절대 붙이지 않는다. 이번 측정은 측정용 컨테이너 안에 빈 DB 를 새로 만들어 `schema.sql` 을 적용하고, 접속 값을 `JAVA_TOOL_OPTIONS` 의 `storage.datasource.core.*` 로 넘겨 `developTest` 로 돌린 뒤 그 DB 를 지웠다.

- **자료**: 세대 하나에 분포 111줄(총 트로피 1줄에 값 150,000가지, 경쟁전 1줄에 12,000가지, 브롤러 109줄에 3,300가지씩), 값 가짓수의 합 521,700, 값마다 계정 수 1, 분모 3,000,000. jsonb 를 글자로 낸 크기(`octet_length(counts::text)` 의 합)는 5,807,490바이트, 테이블에 저장된 크기(`pg_column_size` 의 합)는 1.8MB 다. 크기는 [player-percentile-measure.md](player-percentile-measure.md) 의 잰 값(111줄, 5.7MB, 521,431)에 맞췄다.
- **환경**: Apple M4 Pro(12코어, 메모리 24GiB) 한 대. PostgreSQL 18.3 은 같은 기계의 Docker 컨테이너이고, 빈 임시 DB 에 `schema.sql` 을 적용하고 `ddl-auto=validate` 로 붙였다. 테스트 JVM 은 Java 25, 최대 힙 512MiB(Gradle 테스트 기본값)다. 운영의 core-api 파드와 운영 DB 에서 잰 것이 아니다.
- **읽는 시간**: 같은 세대를 다섯 번 이어 읽었다. 두 번 돌렸다.

  | 실행 | 1번째 | 2번째 | 3번째 | 4번째 | 5번째 |
  |---|---|---|---|---|---|
  | 1 | 204ms | 83ms | 82ms | 82ms | 75ms |
  | 2 | 201ms | 94ms | 83ms | 92ms | 82ms |

  첫 읽기만 두 배 남짓 길다. 이 읽기 경로를 처음 타는 때라고 보지만 까닭을 따로 재지는 않았다.
- **힙**: 읽은 세대 하나를 든 채 GC 한 뒤와, 놓고 GC 한 뒤의 사용 힙의 차가 7.3MB 다(두 실행 모두). 바꾸는 동안 잠깐 드는 양(두 세대와 읽은 묶음이 함께 있는 때)은 재지 않았다.

## 8. 배포와 되돌리기

등록 시기 가중과 표시 없는 플레이어 포함을 넣은 판의 차례와 짝이다(가중 설계 6장). 세 앱이 맞물려 있어 아래를 어기면 값이 틀어진다.

### 8.1 배포 차례

1. 운영 DB 에 `V261223__add_player_percentile_distribution_sample_count.sql` 을 적용한다. 옛 앱은 새 열을 모르고 그대로 돈다.
   - 열이 있는지는 이 SQL 로 본다. 한 줄이 나와야 한다.

     ```sql
     select column_name, data_type from information_schema.columns where table_name = 'player_percentile_distribution' and column_name = 'sample_count';
     ```

   - 빠뜨리고 배포해도 앱은 뜬다. core-api 는 기동 때의 읽기에서 warn(`[플레이어 백분위 조회] 가장 새 세대 읽기 실패`)만 남기고, 모든 백분위를 값 없음(200)으로 답한다. core-batch 는 값 줄을 다 읽은 뒤 세대를 쓰다 실패한다.
2. **core-api → core-batch → core-worker** 차례로 **같은 날** 배포한다.
   - core-api 가 core-batch 보다 먼저다. 거꾸로면 옛 core-api 가 가중한 분모로 하한을 따져, 표본이 적은 값이 나간다.
   - core-batch 가 core-worker 보다 먼저다. 거꾸로면 표시 없는 플레이어가 가중 없이 세어진다. 모의실험에서 총 트로피 5만 이상이 이레 만에 1.9%p, 두 주 뒤 3%p 넘게 낮아졌다.
3. core-batch 만 나간 동안과 core-worker 가 나간 뒤 이틀쯤은 5만 이상이 0.3~0.6%p 높다. 표시 없는 플레이어가 아직 표본에 없기 때문이고 이상이 아니다.

### 8.2 함께 되돌릴 앱

| 되돌릴 앱 | 함께 되돌릴 앱 | 까닭 |
|---|---|---|
| core-worker | 없다 | 표시 없는 플레이어를 더 받지 않는다. 받은 줄은 7일 뒤 창에서 빠지고, 값은 표시된 플레이어 쪽으로 천천히 기운다 |
| core-batch | **core-worker** | 가중 없이 센다. 표본에 표시 없는 플레이어와 새 계정이 몰린 만큼 값이 낮게 나온다 |
| core-api | **core-batch, 그래서 core-worker 도** | 하한을 분모로 본다. 시즌 초의 경쟁전처럼 표본이 적은 값이 보일 수 있다 |

- **표시를 모르는 판(core-worker 1.4.0 · core-batch 1.7.0 과 그 앞)으로는 되돌리지 않는다.** 스냅샷과 백분위 값에 표시 없는 플레이어가 있다.
- 받아 둔 스냅샷은 지우지 않는다. `sample_count` 열은 남겨도 옛 앱에 해가 없다.
