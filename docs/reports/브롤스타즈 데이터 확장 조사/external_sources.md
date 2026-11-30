# Brawlify·BrawlAPI·Supercell FanKit 외부 데이터 조사

조사 시점: 2026-11-14 11:03 KST 전후. 공개 웹 화면·문서·JSON·이미지 HEAD를 확인했다. 공식 API 토큰은 사용하지 않았다. 공식 API 비교 값은 같은 조사에서 `official_api` 담당자가 직접 호출한 결과를 전달받았다. 애플리케이션 코드는 변경하지 않았다.

## 1. 이벤트 맵 이미지와 기타 정적 데이터를 어디서 연결할 수 있는가?

### Takeaway

공식 API의 `event.id`를 BrawlAPI 맵 `id`와 직접 연결하여 맵 이미지를 확보할 수 있다. 실시간 로테이션과 전적은 공식 API를 유지하고, BrawlAPI/CDN은 정적 메타데이터·이미지 보충에 사용하면 된다. 현재 BrawlAPI는 과거 주소에서 이전했으며 이벤트·통계 응답은 비어 있다.

### Cited Findings

- 현재 문서의 base URL은 `https://api.brawlapi.com`이다. `/v1/maps`, `/v1/maps/{id}`, `/v1/brawlers`, `/v1/gamemodes`, `/v1/icons`, `/game`, `/v2/raw/{path}`를 제공한다. 인증키 없는 정적 JSON이며, 구 `api.brawlify.com/v1`은 더 이상 이 API를 제공하거나 redirect하지 않는다고 명시한다. — [BrawlAPI 문서](https://brawlapi.com/)
- 실제 브라우저 GET으로 `/game` 및 `/v1/events`의 HTTP 200, `Access-Control-Allow-Origin: *`, `Cache-Control: public, max-age=3600`를 확인했다. `/v1/events`의 실제 내용은 `{"active":[],"upcoming":[]}`다. — [원본 파일 목록](https://api.brawlapi.com/game), [이벤트 응답](https://api.brawlapi.com/v1/events)
- 다음 두 맵은 공식 API 담당자가 실호출한 맵 ID·이름과 BrawlAPI 실응답이 일치했다. 따라서 이름 문자열을 번역하거나 유사 비교할 필요 없이 ID로 연결할 수 있다. — [Triple Dribble JSON](https://api.brawlapi.com/v1/maps/15000025), [Shooting Star JSON](https://api.brawlapi.com/v1/maps/15000005), [공식 API 문서](https://developer.brawlstars.com/#/documentation)

| 공식 API 관측 위치 | event.id | BrawlAPI name | imageUrl | BrawlAPI gameMode.id/scId |
|---|---:|---|---|---:|
| 현재 rotation, mode=brawlBall, modeId=5 | 15000025 | Triple Dribble | `https://cdn.brawlify.com/maps/regular/15000025.png` | 48000005 |
| 사용자 battlelog, mode=bounty, modeId=3 | 15000005 | Shooting Star | `https://cdn.brawlify.com/maps/regular/15000005.png` | 48000003 |

- 두 맵 응답 모두 `id`, `new`, `disabled`, `name`, `hash`, `version`, `link`, `imageUrl`, `credit`, `environment`, `gameMode`, `lastActive`, `dataUpdated`, `stats`, `teamStats`가 있다. 관측값은 `version=1`, `lastActive=0`, `dataUpdated=0`, `stats=[]`, `teamStats=[]`였다. Brawlify 웹사이트의 메타/승률 화면이 존재한다고 공개 API로 그 통계를 제공한다고 보면 안 된다. — [Triple Dribble JSON](https://api.brawlapi.com/v1/maps/15000025), [Shooting Star JSON](https://api.brawlapi.com/v1/maps/15000005)
- [Triple Dribble PNG](https://cdn.brawlify.com/maps/regular/15000025.png)는 HEAD 200, `image/png`, CORS `*`, `Cache-Control: public, max-age=86400, s-maxage=31536000`였다. CDN 저장소는 `maps/regular/{id}.png`를 게임과 유사한 생성 맵 이미지로 설명하고, official API/BrawlAPI ID와 연결하도록 설계했다고 명시한다. — [CDN README](https://github.com/Brawlify/CDN)
- 브롤러 초상화·전신·emoji, 클럽 배지, 가젯·스타파워·기어, 게임 모드, 프로필 아이콘, 경쟁전·prestige·record 아이콘이 공개 CDN에 있다. `brawlers/borders/{id}.png`, `profile-icons/regular/{id}.png`, `club-badges/regular/{id}.png`처럼 엔터티 ID에 맞춘 경로를 제공한다. — [CDN 폴더 목록 및 사용법](https://github.com/Brawlify/CDN)
- BrawlAPI 브롤러 메타데이터에는 `class`, `rarity`와 색상, 설명, gadget/starPower ID·설명·이미지가 있다. 동적으로 결정하는 수치는 설명에 `x`로 남을 수 있다. `/game`에는 `csv_logic/event_modifiers`, `player_titles`, `player_thumbnails`, `records`, `ranked_locations`, `localization/kr`도 발견된다. — [BrawlAPI 문서](https://brawlapi.com/), [원본 파일 목록](https://api.brawlapi.com/game)

### Inferences

- 맵 이미지를 가장 먼저 도입할 수 있다. 공식 rotation/battlelog의 `event.id`로 BrawlAPI를 조회하고 `imageUrl`을 사용하거나, CDN 규칙을 적용한다. 누락·신규 맵에는 기존 기본 이미지를 유지하도록 설계하면 된다.
- `gameMode.id=48000005`와 공식 `modeId=5`는 같은 숫자 체계가 아니다. 맵은 `event.id` 직접 조인을 사용하고 모드 ID 변환은 별도 매핑으로 다룬다.
- map `version=1`·`dataUpdated=0`을 최신성 보증으로 쓰지 않는다. 같은 맵 ID의 지형 변경 및 이미지 캐시를 고려해 업데이트 시점과 확인 시점을 별도로 보관하는 것이 적절하다.
- 번역 설명·스탯 수치보다 이미지·희귀도·역할 등 정적 표시 데이터부터 확대하는 편이 확인 범위를 작게 유지한다. 현재 repo의 사용 여부는 `repo_inventory` 담당자 결과와 합쳐 결정한다.

### Gaps

- curl 기반 요청은 BrawlAPI에서 403이었지만 일반 브라우저 탐색·동일 페이지 fetch는 200이었다. 서버 운영 환경의 안정적 접근성·SLA·대량 수집 조건은 이번 소량 호출로 입증하지 않았다.
- 이벤트 응답과 맵 통계가 비어 있으므로 공개 BrawlAPI를 로테이션·경쟁전 맵풀·승률의 권위 소스로 사용할 근거가 없다.
- `/game/localization/kr`의 실제 번역값, 전체 맵 이미지 누락률 및 최신 패치 반영률은 확인하지 않았다.

## 2. 명성·경쟁전은 값, 단계 규칙, 이미지를 어떻게 분리해서 얻는가?

### Takeaway

개인별 명성·경쟁전 값은 최신 공식 API에서 직접 확보 가능하다는 점을 공식 API 담당자가 실검증했다. 외부 자료의 역할은 단계 규칙·표시 이미지 보충이다. 경쟁전의 공식 `rankedRank`와 이미지 파일 ID가 다르며, 명성 단계 원본에는 별도의 PNG URL이 없다.

### Cited Findings

- 사용자 링크를 브라우저에서 읽었다. `#88J8Q9RPV`는 경쟁전 현재·최고 모두 `GOLD III / 2.9K ELO`, 명성 `42K / 토성 명성 II`, 다음 토성 명성 III까지 `3.1K 남음 · 62%`로 표시됐다. 경쟁전 이미지 실제 `src`는 `/images/ranked/58000008.png`, 명성은 `/images/fame/tier-4-2.png`다. — [사용자가 제공한 Brawlify 프로필](https://brawlify.com/ko/player/88J8Q9RPV)
- 공식 API 담당자의 실호출 값은 `fame=42020`, `fameTierName=SATURNIAN FAME II`, `rankedRank=9`, `rankedRankName=GOLD III`, `rankedElo=2896`, 시즌 최고도 동일하며 역대 최고는 rank 15 / MYTHIC III / ELO 7159였다. API는 현재·시즌 최고·역대 최고를 분리한다. 원본 확인과 필드 목록은 `official_api.md`를 참조한다. — [공식 API 문서](https://developer.brawlstars.com/#/documentation)
- 공개 `ranked_ranks` 실제 응답에서 `Gold III`는 `{id:58000008, Rank:9, MinELO:2500, MaxELO:2999, HexColor:"0xFFEF49"}`다. `Mythic III`는 `{id:58000014, Rank:15, MinELO:5500, MaxELO:5999}`다. 직접 `Rank`로 매칭해 `id`를 얻을 수 있다. — [경쟁전 단계 원본](https://api.brawlapi.com/game/csv_logic/ranked_ranks)
- `https://cdn.brawlify.com/ranked/tiered/58000008.png`는 HEAD 200이다. 공개 CDN은 `ranked/regular/Gold.png`처럼 리그명별 기본 아이콘과 `ranked/tiered/{id}.png`처럼 단계 숫자 포함 아이콘을 나눈다. — [Gold III 아이콘](https://cdn.brawlify.com/ranked/tiered/58000008.png), [ranked README](https://github.com/Brawlify/CDN/tree/master/ranked)
- 명성 원본은 `Name`, `FameToNext`, `Group`, `TID`, `IconExportName`, 보상 정보 등을 제공한다. 예: `Saturnal2`의 `FameToNext=8000`, `Group=4`, `IconExportName=icon_fame_tier_4_2`. 이 값은 게임 리소스 이름이지 바로 HTTP PNG URL은 아니다. — [명성 단계 원본](https://api.brawlapi.com/game/csv_client/fame_tiers)
- v2 raw 명성·경쟁전 테이블 모두 `metadata.generatedAt=2026-10-03T16:59:28.000Z`였다. 명성 24행, 경쟁전 22행이다. 문서의 업데이트 설명과 별개로 이번에 받은 실데이터 생성 시점은 약 6주 전이다. — [명성 raw metadata](https://api.brawlapi.com/v2/raw/csv_client/fame_tiers), [경쟁전 raw metadata](https://api.brawlapi.com/v2/raw/csv_logic/ranked_ranks)
- 공식 FanKit에서 `fame` 검색으로 21개 에셋을 확인했다. `icon_fame_4`, `pin_fame_saturn`, `profile_icon_saturn`, `icon_fame_1_1`, `icon_fame_1_2`, `icon_fame_1_3`, `icon_fame_meteoric`, `emoji_fame_starrforce` 등이 있다. `icon_fame_4`는 PNG 1352×1200이고 상세 화면의 preview는 `https://media.ffycdn.net/eu/supercell/YkpeZLvsoZCapkbRwoCs.png?width=2000`였다. — [FanKit fame 검색](https://fankit.supercell.com/d/YvtsWV4pUQVm/game-assets?q=fame)

### Inferences

- 명성 원본의 `FameToNext`를 앞에서부터 누적하면 토성 II 시작은 37,100, 토성 III 시작은 45,100이다. 사용자 42,020은 3,080이 남고 현 단계 진척률은 `(42020-37100)/8000=61.5%`로, Brawlify 화면의 3.1K·62%와 맞는다. 사용자별 원본 값은 공식 API를 쓰고 외부 원본은 다음 단계·진척률 계산을 보충한다.
- Brawlify 화면의 단순 `최고`는 이 사례에서 시즌 최고와 일치하며 역대 최고와 다르다. 우리 UI는 `시즌 최고`·`역대 최고`를 명시하면 의미가 분명해진다. Brawlify의 내부 계산 로직 자체를 조사한 것은 아니다.
- 과거 최고 ELO 7159를 현재 테이블의 5500~5999와 비교해 MYTHIC III가 틀렸다고 판단하면 안 된다. 시점별 점수 기준이 다를 수 있으므로 공식 API가 주는 rank/name을 우선하며 과거 최고를 현재 경계로 재계산하지 않는다.
- 공개 CDN의 `ranked/tiered`는 사용 규칙이 명시돼 있다. 반면 사이트 내부 `/images/fame/...`는 공개 CDN 재사용 허용 범위라고 확인되지 않았다. 명성 에셋은 공식 FanKit에서 원본을 확보해 자체 이미지 관리 체계로 넣는 것을 우선 권장한다.

### Gaps

- FanKit 검색만으로 모든 최신 명성 24단계에 대응하는 완성 아이콘 세트가 존재한다고 확인하지 않았다. 확인된 에셋은 기본 명성 아이콘·단계 일부·보상 프로필 아이콘·핀을 포함한다. 핀·프로필 아이콘을 명성 단계 배지와 혼동하지 않아야 한다.
- 공개 CDN GitHub 파일 목록에 fame 폴더는 없었다. Brawlify 사이트 내부 fame PNG의 별도 재배포·hotlink 허가 및 지속성은 확인하지 않았다.
- 공개 BrawlAPI에는 이 조사에서 개인별 player endpoint를 확인하지 않았다. Brawlify 프로필 HTML 수집은 공식 API를 대체할 필요가 없다.

## 3. 이미지·위키 자료의 재사용 조건과 실무 선택은 무엇인가?

### Takeaway

Brawlify 공개 CDN은 직접 링크·다운로드를 명시적으로 허용한다. Supercell FanKit과 게임 원본 에셋은 Supercell 팬 콘텐츠 정책을 따라야 한다. Fandom 텍스트 라이선스를 이미지에도 그대로 적용하면 안 된다.

### Cited Findings

- CDN README는 직접 링크, 다운로드, 프로그램 요청을 허용하고 트래픽 제한·IP 차단이 없다고 안내한다. Brawlify 크레딧은 요구하지 않지만 Supercell 약관·팬 콘텐츠 정책 준수를 요구한다. 저장소에 MIT 표시가 있다고 게임 에셋의 Supercell 권리까지 사라지는 것은 아니다. — [Brawlify CDN 사용법 및 Notice](https://github.com/Brawlify/CDN)
- Supercell 팬 콘텐츠 정책은 게임·FanKit 자산을 포함하며 게임을 표시·식별·논의하는 팬 콘텐츠 용도, 비공식 고지, 브랜드 존중 등을 요구한다. 일반적으로 유료 접근·유료 기능은 별도 승인 대상이고, 광고·순수 기부·코칭은 예외로 설명한다. 자산 변경은 명시적 허가 없이 허용하지 않는다고 적혀 있다. — [Supercell Fan Content Policy](https://supercell.com/en/fan-content-policy/)
- FanKit 화면은 Game Assets와 Logo·Font·Audio를 나누고, Asset Type·Brawler 필터 및 검색을 제공한다. 게임 에셋 화면은 10,000+ 항목을 표시하며 Fan Content Policy를 직접 연결한다. — [공식 FanKit](https://fankit.supercell.com/d/YvtsWV4pUQVm/game-assets)
- Fandom licensing 페이지를 브라우저에서 직접 읽었다. 위키 텍스트 기본 라이선스는 CC BY-SA 3.0으로 안내하되 개별 위키의 예외를 확인해야 한다. 텍스트 재사용 시 저자 귀속과 해당 라이선스 준수가 필요하고, 비텍스트 미디어는 텍스트와 같은 라이선스라고 가정하지 말고 파일 설명 페이지를 확인하라고 명시한다. — [Fandom Licensing](https://www.fandom.com/licensing)

### Inferences

- 맵·경쟁전·프로필 이미지는 Brawlify 공개 CDN을 출처로 사용 가능하다. 운영 안정성을 위해 필요한 파일을 자체 CDN에 보관하는 방식도 README의 다운로드 허용과 부합하나, 출처·확인 시점·원본 ID를 기록하고 Supercell 조건을 유지한다.
- 명성은 FanKit 원본을 우선 사용한다. Brawlify 사이트 내부 이미지는 단지 공개 URL이라는 이유로 재사용 허용을 추정하지 않는다.
- 팬 사이트의 광고 수익화와 유료 프리미엄 기능은 정책에서 다르게 취급한다. 현재 서비스가 어느 모델인지에 따라 적용 조건이 달라진다. 이 조사는 정책 원문 요약이며 개별 사업 모델에 대한 법적 승인 판정은 아니다.
- Brawl Stars Wiki는 설명·변경 이력 조사 및 교차 검증에 적합하다. 운영 이미지 원천은 개별 Fandom 파일 라이선스를 확인해야 하므로, 이번 범위에서는 명시적 사용 안내가 있는 CDN/FanKit 쪽이 단순하다.

### Gaps

- [Brawl Stars Wiki](https://brawlstars.fandom.com/wiki/Brawl_Stars_Wiki)의 각 파일별 저작권 태그·원저자·예외, Fandom 자동 수집·hotlink 허용 범위를 확인하지 않았다. 따라서 위키 전체 또는 이미지 일괄 복제를 허용한다고 결론 내리지 않는다.
- FanKit preview URL의 영속성·서비스 CDN 용도로의 장기 hotlink 보장은 확인하지 않았다. URL 패턴을 서비스 계약처럼 가정하지 말고 확보한 원본을 관리하는 편이 낫다.
- 외부 API/에셋에 대한 정식 SLA, 폐기 공지 보장, 전체 최신성 보장은 발견하지 못했다.
