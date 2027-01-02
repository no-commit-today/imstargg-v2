# 용어 사전

이름(클래스·변수·함수·컬럼·테이블·API 필드)에 쓰는 단어 목록이다. /superglossary:glossary가 관리한다.

- 단어별로 등록하고 조합해 쓴다 (체결수량 → 체결 execution + 수량 quantity → execution_quantity). 같은 단어의 활용형은 문맥에 맞게 쓴다 (체결일시 → executed_at).
- 영문은 기본 표기, 축약은 허용된 줄임말이다. 둘 다 쓸 수 있으며 설명에 정한 용도별 표기를 따른다.
- 금지는 해당 행의 의미·용도에 적용한다. 같은 표기라도 다른 의미이면 그 의미의 항목을 따른다.
- 현재 사전의 명시적인 표준·금지·예외는 기존 코드 관례보다 우선한다. 사전에 정하지 않은 사항은 기존 관례를 참고하고, 기존 이름을 임의로 바꾸지 않는다.

| 한글 | 영문 | 축약 | 금지 | 설명 |
| --- | --- | --- | --- | --- |
| 2.0 | v2 |  |  | 게임 체계의 두 번째 판(경쟁전 2.0, 2025-02-25 시작). 그 이전 판은 v1. 수정 번호인 버전과 구분한다 |
| 2인 조합 | pair |  |  | 같은 팀 브롤러 2인 조합(짝과 구분) |
| 3대3 | 3vs3 |  |  | 3명 대 3명 전투(victories3vs3) |
| API | application programming interface | api |  | 표준 약어 |
| URL | uniform resource locator | url |  | 표준 약어 |
| 가산 | bonus |  |  | 점수에 더하는 값(티어 점수의 인기 가산) |
| 가운데 그림 | picture |  |  | 아이템 아이콘에서 테두리 안의 그림 자리(`icon_ph`)에 놓이는 게임 파일의 그림(`icon_item_*`, `icon_sp_*`, `icon_overcharge_*`) |
| 가젯 | gadget |  |  | 브롤러 아이템. 전투 중 쓰는 능력 |
| 가족 친화 | family friendly |  |  | 클럽 설정 값(isFamilyFriendly → family_friendly) |
| 가중치 | weight |  |  | 점수 산정 가중치. 백분위에서는 표본 한 줄이 대표하는 풀의 줄 수 |
| 간격 | interval |  |  | 요청 사이에 쉬는 시간(request-interval-min-millis). 가장 새 세대의 번호를 다시 확인하기까지 두는 시간에도 쓴다 |
| 감시 | monitor |  |  | 지표를 지켜보고 이상을 알림(봇 전투 감시) |
| 감지 | detect |  |  | 수집이 새 글이나 수정된 글을 알아챔(detectedAt) |
| 값 | value |  |  | 빈칸이나 수치에 들어가는 수 또는 단계 낱말. 빈칸별 값 묶음은 values |
| 강조 | emphasis |  |  | 문장에서 눈에 띄게 그리는 구간 |
| 갱신 | renewal |  |  | 사용자·배치가 요청해 플레이어·클럽 데이터를 다시 받아 오는 일. 수정(update)·새로고침(refresh)과 다르다 |
| 거슬러 읽기 | lookback |  |  | 기준 날짜에서 며칠 앞의 날짜를 다시 읽음(등록 잡의 d−7, LOOKBACK_DAYS). 기존 관례 PartitionRetentionLookbackTest |
| 건너감 | hop |  |  | 식의 낱말이 다른 표의 행으로 넘어가는 걸음 |
| 건너뛰기 | skip |  |  | 할 일을 하지 않고 넘김(앞 틱이 돌고 있어 넘긴 틱 skippedTicks). 식의 걸음 건너감(hop)과 구분한다 |
| 검사 | validate |  |  | 문서가 정해진 모양인지 봄. validation·invalid 는 활용형 |
| 검색 | search |  |  | 플레이어·클럽·맵 찾기 |
| 게시 | publish |  |  | 글이 공개됨(publishedAt) |
| 게임 | game |  |  | 한 판(매치). 플레이어별 전투 기록 battle과 구분한다 |
| 게임 버전 | game version |  |  | 게임 데이터의 버전(70.648). 한 판(game)과 다른 뜻으로 쓰는 합성어 |
| 결과 | result |  |  | 전투 결과(승·패·무). 결과형 모드(승/패/무로 끝나는 모드)도 result |
| 경과 | elapsed |  |  | 시작에서 지금까지 지난 시간(요약 로그의 elapsedMs, 걸린 시간 elapsedMillis) |
| 경쟁전 | ranked |  | solo rank | 경쟁전의 등급·시즌·점수·맵 풀. 경쟁전 전투의 전투 유형 값은 soloRanked(BattleType.SOLO_RANKED) |
| 경험치 | experience | exp |  | 플레이어 경험치(expLevel·expPoints) |
| 계정 | account |  |  | 백분위를 세는 한 플레이어의 값 한 줄(표본의 단위). 플레이어(player)와 같은 대상이며, 백분위 맥락에서 센 낱낱을 가리킬 때 쓴다 |
| 계획 | plan |  |  | 센 수와 기록으로 쓸 것을 정함(세대의 초안을 정함). planner 는 행위자형 |
| 광고 | advertisement | ad |  | AdSense 광고 |
| 교체 | swap |  |  | 임시 값을 진짜 값으로 한 번에 바꿈 |
| 구간 | range |  |  | 통계 필터 범위(티어·트로피·날짜·주 구간) |
| 국가 | country |  |  | 랭킹을 모으는 국가(global 포함) |
| 규칙 | rule |  |  | 게임 데이터에서 값을 읽는 길 하나(낱말 규칙, 수치 규칙). 근거가 붙어야 그 값이 문서에 들어간다 |
| 근거 | evidence |  |  | 규칙이나 값을 게임 화면으로 확인한 기록 |
| 근거 등급 | basis |  |  | 값의 근거 수준. seen(화면으로 봤다)·computed(규칙으로 계산했다)·unknown(모름). 통계 티어(tier)와 구분한다 |
| 글 | article |  |  | 공식 블로그의 글 하나 |
| 기록 | history |  |  | 검색 기록(최근 검색과 즐겨찾기 묶음) |
| 기록하다 | record |  |  | 셈이나 추정에 값을 적어 넣음(recordTick, rate.record). 검색 기록(history)과 다르다 |
| 기본 | base |  |  | 버피가 적용되지 않은 아이템의 상태. 버피(buffy)와 짝이다. 기본 브롤러(starting brawler)와 구분한다 |
| 기본 브롤러 | starting brawler |  |  | 희귀도 값 STARTING_BRAWLER. 화면은 '기본' |
| 기본 이름 | default name |  |  | 봇 판정에 쓰는 플레이어 이름 Brawler(DEFAULT_PLAYER_NAME). 아이템의 기본(base)과 다르다 |
| 기어 | gear |  |  | 브롤러 장착 아이템(희귀도 있음) |
| 기준 | baseline |  |  | 비교·수축의 기준값(예: 기준 승률 0.5) |
| 기준 시각 | reference |  |  | 분포가 세어진 기준 일시(reference_at). 기준값(baseline)과 구분한다 |
| 기타 | other |  |  | 어느 유형에도 속하지 않음 |
| 기한 | deadline |  |  | 정해진 날짜까지의 제한 |
| 나누는 수 | divisor |  |  | 나눗셈에서 나누는 수(시즌 나이를 나눠 경쟁전 창을 정하는 수). 분모(denominator)와 구분한다 |
| 나이 | age |  |  | 기준 시각에서 거슬러 잰 받은 시각까지의 시간(줄의 나이). 시즌 나이와 구분한다. 가입할 때의 나이 확인(ageConfirmed)은 사람의 나이이고 다른 뜻이다 |
| 날짜 | date |  |  | 시각 없는 날. 일시(at)와 구분한다 |
| 남김 | keep |  |  | 지우지 않고 둠(남길 분포 세대 수). 남기지 않는 나머지는 삭제(delete)한다 |
| 낱말 | word |  |  | 식을 점으로 나눈 한 토막 |
| 내용 | content |  |  | 본문 텍스트 |
| 넣기 | insert |  |  | 새 줄을 만들어 넣음(inserted, insertedBattles). 고쳐 쓰기(update)와 구분한다 |
| 노트 | note |  |  | 릴리스 노트처럼 변경을 적은 글 |
| 뉴스 | news |  |  | 공식 블로그의 소식 |
| 다른 이름 | alias |  |  | 식의 낱말이 이름이 다른 열을 가리킴 |
| 다시 세기 | recount |  |  | 창 안의 줄을 통째로 읽어 분포를 새로 냄. 패치 통계의 재집계(rebuild)와 구분한다 |
| 다시 읽기 | reload |  |  | 메모리에 든 기준 데이터를 DB 에서 다시 읽음. 새로고침(refresh)과 다르다 |
| 다이제스트 | digest |  |  | 기간별 묶음 알림(피드백 일일 다이제스트) |
| 단계 | class |  |  | 이동 속도·재장전·사정거리의 단계(게임 데이터의 `*_CLASSES`). 통계 티어(tier)와 구분한다 |
| 달라진 점 | difference |  |  | 버피로 달라지는 점을 적은 문장(게임 데이터의 `DifferenceTID`). 차이(diff)와 구분한다 |
| 달라짐 | change |  |  | 게임 데이터의 값이 적어 둔 때와 다름(changed, changes). 트로피·순위의 변동(change)과 같은 영문 |
| 대미지 | damage |  |  | 대미지 딜러(DAMAGE_DEALER)의 대미지 |
| 대상 | target |  |  | 판정·집계·처리 대상 |
| 대시보드 | dashboard |  |  | 관리자 첫 화면 요약 |
| 대조 | check |  |  | 규칙이 가리키는 근거 id 가 화면 기록에 있는지 맞춰 봄. 운영자의 확인(check)과 같은 영문 |
| 대조표 | review sheet |  |  | 사람이 눈으로 견주도록 그림을 나란히 놓은 한 장 |
| 덮어쓰기 | overwrite |  |  | 같은 키의 값을 새 값으로 바꿔 씀(받은 시각이 같은 백분위 값도 고쳐 쓰는 되돌려 옮기기) |
| 데이터 전송 객체 | data transfer object | dto |  | 표준 약어 |
| 동기화 | synchronization | sync |  | 브롤스타즈 API의 자원·이벤트를 DB와 맞추는 일. 스냅샷을 백분위 값 테이블로 옮기는 일에도 쓴다 |
| 듀오 | duo |  |  | 2명 단위(듀오 쇼다운) |
| 등록 | register |  |  | 운영자가 기준정보·운영 데이터를 새로 넣는 유스케이스(브롤러·이벤트·패치일·점검 등록, 관리자 요청 `*RegisterRequest`). registration·registrable 은 활용형. 대상인데 아직 등록되지 않은 것은 미등록(unregistered) |
| 딜러 | dealer |  |  | 대미지 딜러(DAMAGE_DEALER)의 딜러 |
| 뜻 | meaning |  |  | `<VALUE>` 빈칸이 어느 식과 같은지 적은 줄 |
| 랭크 | rank |  |  | 경쟁전 등급(RankedRank). 등수는 순위 |
| 랭킹 | ranking |  |  | 국가별 순위표. 등수 하나는 순위(rank) |
| 레벨 | level |  |  | 단계 값(경험치·프레스티지·파워 레벨) |
| 로그 | log |  |  | 기록 로그. 로깅의 log와 같은 영문 |
| 로그인 수단 | identity |  |  | 사용자가 로그인하는 길 하나(제공자와 provider_user_id 의 짝). 한 사용자에 여럿일 수 있다. 사용자(user)와 구분하고, 백분위에서 플레이어를 세는 계정(account)으로 부르지 않는다 |
| 로보 럼블 | robo rumble |  |  | 게임 모드(bestRoboRumbleTime) |
| 로비 | lobby |  |  | 한 전투에 모인 참가자 묶음(봇 판정) |
| 로테이션 | rotation |  |  | 지금 열려 있는 이벤트 목록 |
| 릴리스 | release |  |  | 게임의 새 버전 배포 |
| 링크 | link |  |  | 글의 주소와 주소 키 |
| 마스터즈 | masters |  |  | 경쟁전 랭크 값 MASTERS_1~MASTERS_3 (RankedRank) |
| 마지막 | last |  |  | 가장 나중 것(last_battle_at). 목록의 최근은 recent |
| 만들 수 없음 | unbuildable |  |  | 공식 API 응답에서 전체 수집 전투를 만들 수 없음(팀·플레이어·브롤러가 없거나 빔, unbuildableBattles) |
| 만들기 | build |  |  | 원본을 읽어 문서나 보고서를 만듦. built 는 활용형. 행·리소스의 생성(create)과 구분한다 |
| 만족 | satisfied |  |  | 만족도 값(SATISFIED·VERY_SATISFIED) |
| 만족도 | rating |  |  | 피드백 만족도 5단계 |
| 맞춤 | align |  |  | 적용한 날짜 범위를 지금의 패치 범위에 맞춤 |
| 매우 | very |  |  | 만족도 값 접두(VERY_) |
| 맵 | map |  |  | 전투 맵 |
| 머리말 | prefix |  |  | 로그 줄 · 키의 앞에 붙이는 고정 글자(요약 로그의 [잡 이름], 키 머리) |
| 메모 | memo |  |  | 운영자가 덧붙이는 설명 |
| 메시지 | message |  | msgs | 다국어 문구(message 테이블)와 큐 메시지. 언어별 이름 묶음은 messages |
| 메타 | meta |  |  | 강세 브롤러 화면(메타). 부가 정보 뜻도 있다 |
| 멤버 | member |  |  | 클럽 구성원 |
| 명성 | fame |  |  | 플레이어 명성 점수(fame)와 명성 등급 이름(fame_tier_name) |
| 모드 | mode |  |  | 게임 모드(젬 그랩 등) |
| 모드 수치 | mode stat |  |  | 전투 응답이 모드에 따라 주는 값 하나(modeStat: 유형 type 과 값 value). 공식 API 필드 이름을 그대로 쓰는 합성어 예외이며, 통계의 금지 표기 stat 과 다른 뜻이다 |
| 모디파이어 | modifier |  |  | 이벤트 특수 규칙 |
| 모바일 앱 | mobile |  |  | 휴대폰에 설치하는 앱(imstargg-frontend/mobile). 배포 단위를 가리키는 앱(core-api·core-batch 등)과 구분하고, 이 뜻의 이름에 app 만 쓰지 않는다. 스토어의 앱 ID `com.imstargg.app`, Expo Router 의 폴더 `src/app`, 앱 시안의 이름(`design-mockups` 의 `App*` 보드 · `app.css` · `img/app`)은 예외다 |
| 모자람 | shortage |  |  | 한 틱이 필요한 수의 플레이어를 채우지 못함(shortage ticks). 없음(missing)과 다르다 |
| 목록 | list |  |  | 여러 건을 한 번에 주는 응답·화면 |
| 몰림 | cluster |  |  | 봇 팀의 트로피 몰림(봇 판정) |
| 무승부 | draw |  |  | 승/패/무의 무 |
| 묶기 | bind |  |  | 적어 둔 값을 문장의 틀과 원본에 매어 둠. 풀린 것은 unbound |
| 문구 | text |  |  | 토막에 든 글자 그대로의 글. 글(article)과 구분한다 |
| 문구 열쇠 | tid |  |  | 게임 데이터가 문구를 가리키는 열쇠(`TID_…`). 게임 데이터의 표기를 따른다 |
| 문서 | document |  |  | 통째로 저장하고 내려 주는 JSON 하나. 문서의 판은 document version |
| 문장 | sentence |  |  | 언어별 토막과 빈칸 값의 묶음 |
| 문제 | problem |  |  | 검사가 문서에서 지적한 점 |
| 문턱 | threshold |  |  | 판정 경계값 |
| 받음 | receive |  |  | 공식 API 에서 응답을 받음(received_at) |
| 배수 | multiplier |  |  | 어떤 수에 곱하는 값(candidateMultiplier, ID_COUNT_CAP_MULTIPLIER) |
| 배지 | badge |  |  | 클럽 배지·프레스티지 배지 |
| 백분위 | percentile |  |  | 수집 대상 플레이어의 유효 계정 가운데 값이 같거나 높은 계정의 몫(상위 N%). 표본을 가중해 추정한다. 퍼센트 값(백분율 percent)과 구분한다 |
| 백분율 | percent |  |  | 퍼센트 값 |
| 백업 | backup |  |  | 전환 동안 남겨 두는 옛 통계(`_backup` 테이블) |
| 밴 | ban |  |  | 경쟁전에서 고르지 못하게 막은 브롤러(bannedBrawler → banned_brawler). banned 는 활용형 |
| 버전 | version |  |  | 쓸 때마다 올리는 수정 번호, 글의 판(versions) |
| 버피 | buffy |  | buffys | 가젯·스타파워·하이퍼차지 강화 아이템. 복수형 buffies |
| 버피 상태 이미지 | buffy state image |  |  | 아이템이 버피 상태일 때의 아이콘 이미지(버피 테두리 + 가운데 그림). 키는 아이템 id 다. 버피 카드의 그림(버피의 이미지, 키는 브롤러 id)과 다르다 |
| 버피 행 | buddy |  |  | 게임 데이터 `buddies` 표의 행. 게임 데이터의 표기를 따른다. 우리 개념은 버피(buffy) |
| 번호 | number |  |  | 회차·순번 값(시즌 번호 등) |
| 범위 | scope |  |  | 한 번의 실행이 다룬 대상(등록된 브롤러 가운데 만든 문서). 값의 구간(range)과 구분한다 |
| 변동 | change |  |  | 트로피·순위 증감 |
| 변환 | conversion |  |  | 식의 끝에서 값을 바꾸는 낱말(레벨 배율, 틱을 초로) |
| 보고서 | report |  |  | 수집 결과를 사람이 판단하도록 적은 자료 |
| 보기 | see |  |  | 수집이 글의 판을 처음 본 것(seenAt). seen 은 활용형 |
| 보유 | ownership |  |  | 아이템 보유. owned·owner는 활용형 |
| 보통 | neutral |  |  | 만족도 값 NEUTRAL |
| 보호막 | shield |  |  | 피해를 대신 받는 수치 |
| 본문 | body |  |  | 글의 본문 |
| 봇 | bot |  |  | 매치메이킹 봇 |
| 부 | vice |  |  | 부회장(VICE_PRESIDENT)의 부 |
| 부모 | parent |  |  | 커밋의 바로 앞 커밋(parentShas). 병합 커밋은 부모가 여럿이다. 무비클립에서는 자식을 담은 무비클립이고, 행렬과 색 변환을 부모부터 곱한다 |
| 부품 | part |  |  | 화면을 이루는 되풀이되는 조각(모바일 앱의 갤러리와 견주기 시험 `test:parts`). 문서 안의 자리(part) · 코드의 컴포넌트(component)와 구분한다 |
| 분류 | classify |  |  | 제목으로 글의 유형을 정함. classifier 는 활용형 |
| 분모 | denominator |  |  | 백분위를 셀 때 나누는 수. 가중한 계정 수(추정한 풀의 계정 수)다 |
| 분위수 | quantile |  |  | 분포를 위에서부터 세어 정한 몫에 닿는 값(요약 로그의 중앙값 · 상위 10% · 상위 1%). 몫이 아니라 값이다. 백분위(percentile)와 구분한다 |
| 분포 | distribution |  |  | 값별 개수의 퍼짐(트로피 분포) |
| 불만족 | dissatisfied |  |  | 만족도 값(DISSATISFIED·VERY_DISSATISFIED) |
| 브롤러 | brawler |  |  | 플레이어블 캐릭터 |
| 브롤스타즈 | brawl stars |  |  | 게임 이름. 게임 쪽 ID·태그·이름의 한정어(brawlStarsId, 게임 API 가 준 이름 brawlStarsName·brawlStarsMapName — 번역한 이름 messages 와 구분). snake_case·패키지는 brawlstars |
| 브롤패스 | brawl pass |  |  | 시즌 패스(BrawlPassSeason) |
| 블로그 | blog |  |  | 공식 블로그(Supercell) |
| 비우기 | drain |  |  | 모은 수를 읽고 0 으로 되돌림(셈의 drain) |
| 비움 | empty |  |  | 문서의 자리에 있던 값이 없어짐(null 이 됨). 채움(fill)의 짝이고 emptied 는 활용형 |
| 비율 | rate |  |  | 픽률·승률·보유율의 률 |
| 빅 브롤러 | big brawler |  |  | 빅 게임 모드의 역할(bestTimeAsBigBrawler) |
| 빈 계정 | empty account |  |  | 만들기만 하고 한 판도 하지 않은 계정. 문서 자리의 비움(empty)과 구분한다 |
| 빈칸 | placeholder |  |  | 문장에서 수치가 들어갈 자리. 슬롯(slot)과 구분한다 |
| 빌드 | build |  |  | 브롤러 아이템 구성(가젯·스타파워·기어·하이퍼차지 조합). 문서를 만드는 만들기(build)와 구분한다 |
| 빼기 | subtract |  |  | 범위에서 빠진 날의 전투를 통계에서 뺌 |
| 뿌리 | root |  |  | 식의 첫 낱말. 출발하는 행을 정한다 |
| 사망 | death |  |  | 전투 수치의 사망 수(deaths) |
| 사용 | use |  |  | 적어 둔 항목이 문서의 값을 채우는 데 쓰임. used·unused 는 활용형 |
| 사용자 | user |  |  | 로그인한 사람. 게임 계정인 플레이어(player)와 구분한다. 테이블 이름만 예약어를 피해 users 로 쓴다. 다른 설명에서 서비스를 쓰는 사람을 두루 가리키는 '사용자'는 로그인하지 않은 방문자도 포함한다 |
| 사정거리 | casting range |  |  | 공격이 닿는 거리. 게임 데이터의 열 이름(`CastingRange`)을 따르는 합성어. 구간(range)과 구분한다 |
| 삭제 | delete |  |  | 삭제. 물리 삭제, soft delete(deleted_at) 표시, 공식 API 에서 사라진 플레이어·클럽의 삭제 상태(DELETED)를 모두 포함한다. 행을 남기는 상태 전이는 markDeleted 로 드러낸다 |
| 상대 | enemy |  | opponent | 같은 전투의 상대 팀(카운터 통계) |
| 상성 | matchup |  |  | 브롤러끼리의 유불리를 보여 주는 묶음(상대·짝·3인 카드). 조합(combo)·상대(enemy)와 구분한다 |
| 상세 | detail |  |  | 한 건의 전체 내용을 주는 응답·화면 |
| 상태 | status |  |  | 진행·활성 상태 값 |
| 상태 | state |  |  | 아이템의 기본(base)·버피(buffy) 두 모습. 진행·활성 상태 값(status)과 구분한다 |
| 상한 | cap |  |  | 넘지 못하게 묶는 최댓값 |
| 새로고침 | refresh |  |  | ACTIVE 플레이어 프로필을 주기적으로 다시 받는 일. 수집 대상 플레이어의 스냅샷을 새로 받는 일(스냅샷 순회)에도 쓴다. 사용자 요청 갱신(renewal)과 다르다 |
| 색상 | color |  |  | 이름·티어 색 |
| 생성 | create |  |  | 코드 안에서 객체·행을 새로 만듦(팩토리, 내부 행 생성). 운영자가 새로 넣는 유스케이스는 등록(register) |
| 서포터 | support |  |  | 브롤러 역할 값 SUPPORT |
| 설명 | description |  |  | 소개 문구 |
| 세대 | generation |  |  | 한 번의 다시 세기가 낸 분포 한 벌 |
| 세션 | session |  |  | 사용자의 로그인 상태 하나. 기기마다 따로다 |
| 셈 | tally |  |  | 실행 동안 결과별로 세어 둔 수(요약 로그용) |
| 소요 시간 | duration |  |  | 전투가 걸린 시간(초) |
| 속도 | speed |  |  | 빠르기 |
| 솔로 | solo |  |  | 1명 단위(솔로 쇼다운) |
| 쇼다운 | showdown |  |  | 순위형 생존 모드 |
| 수 | count |  |  | 개수 |
| 수동 | manual |  |  | 사람이 근거와 함께 적은 값(manual value) |
| 수정 | update |  |  | 행·리소스 수정. 갱신(renewal)과 구분한다. 관리자 화면 단위는 edit |
| 수집 | collect |  |  | 외부 API 데이터를 모음. collector·collection은 활용형. 수집 하위 도메인과 그 개념(수집 전투 등)의 이름 머리는 collection |
| 수축 | shrinkage |  |  | 표본이 적은 값을 기준 쪽으로 당김(수축 승률) |
| 수치 | figure |  | stat | 브롤러 정보에 보이는 수와 단계 낱말(체력, 피해량 등). 통계(statistics)·전투 수치(stats)와 다르다 |
| 순번 | index | idx |  | 팀 순서·팀 안 플레이어 순서·플레이어 안 브롤러 순서(brawler_idx). DB 인덱스와 다른 뜻 |
| 순서 | order |  | direction | 정렬 방향(ASC·DESC)과 서열 |
| 순위 | rank |  |  | 등수(순위형 전투·랭킹). 순위형 모드(1위~N위)도 rank. 경쟁전 등급은 랭크(rank)이고 ranked 는 경쟁전·트로피전 항목을 따른다 |
| 스냅샷 | snapshot |  |  | 특정 시점 상태 사본 |
| 스킨 | skin |  |  | 브롤러 외형 |
| 스킬 | skill |  |  | 게임 데이터 `skills` 표의 행. 일반 공격(attack)과 특수 공격(super)을 아우르는 말로도 쓴다 |
| 스타파워 | star power |  | starpower | 브롤러 아이템. 파워(power)와 나누지 않는다 |
| 스타플레이어 | star player |  |  | 전투 MVP |
| 스펙 | specification | spec |  | 브롤스타즈 API 스펙(swagger 스냅샷) |
| 슬롯 | slot |  |  | 칸(로테이션 칸, 전투 안 브롤러 자리, 다시 세기가 받은 시각의 나이로 가른 날 · 시간 칸) |
| 승률 | win rate |  |  | 이긴 비율. 승리(victory)와 달리 win을 쓴다 |
| 승리 | victory |  |  | 승/패/무의 승. 승률·연승은 win |
| 시니어 | senior |  |  | 클럽 직책 값 SENIOR |
| 시도 | attempt |  |  | 실패하면 되풀이하는 동작의 한 번(교체 시도) |
| 시작 | start |  |  | 구간·기간 시작 |
| 시즌 | season |  |  | 브롤패스·경쟁전 시즌. 경쟁전 시즌의 식별자는 공식 시즌 ID(ranked_season_id) |
| 시즌 나이 | season age |  |  | 경쟁전 시즌을 처음 본 때부터 기준 시각까지 흐른 시간. 시간 단위로 올려 경쟁전 창의 길이를 정한다 |
| 식 | expression |  |  | 게임 문장의 빈칸에 적힌 경로식 |
| 식별자 | identifier | id |  | 데이터를 고유하게 식별하는 값. 내부 PK와 게임 쪽 ID가 함께 있는 계층(DB·워커·배치·관리자 API)은 내부 PK를 {엔티티}_id, 게임 쪽 ID를 {대상}_brawlstars_id·{대상}BrawlStarsId 로 쓴다. 내부 PK를 노출하지 않는 공개 API(core-api)와 프런트는 게임 쪽 ID를 id·{대상}Id 로 쓴다 |
| 신화 | mythic |  |  | 희귀도·기어 등급·경쟁전 랭크 값 MYTHIC |
| 실패 | fail |  |  | 처리 실패 |
| 실행 | execute |  |  | 처리 시작(갱신 실행) |
| 쓰기 | write |  |  | 계산한 결과를 DB 에 넣음(세대 쓰기, 통계 쓰기). writer 는 행위자형. 파일을 저장소에 두는 저장(store)과 구분한다 |
| 아이콘 | icon |  |  | 플레이어 프로필·모드 아이콘, 아이템 아이콘(테두리 안에 가운데 그림을 놓은 그림) |
| 아이템 | item |  |  | 가젯·기어 등 브롤러 아이템 총칭. 목록의 한 줄(items)에도 쓴다 |
| 알림 | alert |  |  | 운영 알림(디스코드) |
| 어긋남 | mismatch |  |  | 맞아야 할 둘이 다름(화면 기록과 문서의 값, 언어 사이의 빈칸 구성) |
| 어쌔신 | assassin |  |  | 브롤러 역할 값 ASSASSIN |
| 언어 | language | lang |  | 다국어 문구의 언어 |
| 업로드 | upload |  |  | 파일을 서버를 거쳐 저장소로 올려 보냄(이미지 업로드). 저장소에 둔 결과는 저장(store) |
| 없음 | missing |  |  | 있어야 할 것이 게임 데이터에 없음(표·열·행, 등록된 브롤러·아이템·문장) |
| 에셋 | asset |  |  | 밖의 출처에서 찾아 와 등록하는 게임의 이미지와 이름 |
| 엘로 | elo |  |  | 경쟁전 점수(ranked_elo) |
| 여유 | margin |  |  | 저장 중인 트랜잭션이 끝나기를 기다려 두는 시간. 필요한 수보다 더 골라 두는 배수(뽑기의 여유 배수)에도 쓴다 |
| 역대 | all time |  |  | 기간 제한 없는 전체 기록(highest_all_time). 시즌 최고와 구분한다 |
| 역할 | role |  |  | 브롤러 역할과 클럽 직책 |
| 연승 | win streak |  |  | 연속 승리(maxWinStreak) |
| 연장 | extend |  |  | 세션의 만료를 늦추는 일. 데이터를 다시 받는 갱신(renewal)과 구분한다 |
| 열 | column |  |  | 표의 열. 게임 데이터의 열 이름을 그대로 쓴다 |
| 영어 | english | en |  | 언어 값 ENGLISH |
| 영웅 | epic |  |  | 희귀도 값 EPIC(hero 아님) |
| 예 | example |  |  | 보기로 드는 것(예시 문서, 계산값의 예) |
| 옛것 | stale |  |  | 화면 기록의 게임 버전이 지금 데이터보다 앞선 것 |
| 오늘 | today |  |  | KST 기준의 오늘 날짜 |
| 완료 | complete |  |  | 처리 끝(갱신 완료) |
| 요약 | summary |  |  | 대시보드·감시 요약. 배치가 실행마다 남기는 요약 로그에도 쓴다 |
| 요청 | request |  |  | 갱신 요청. HTTP 요청 DTO 접미 Request와 같은 영문. 수집이 공식 API 로 보낸 호출의 수(요약 로그의 requests)에도 쓴다 |
| 요청 결과 | outcome |  |  | 공식 API 호출 하나가 끝난 모양(성공 · 404 · 429 · 점검 · 실패). 전투 결과(result)와 다르다 |
| 울트라 | ultra |  |  | 울트라 전설(ULTRA_LEGENDARY)의 울트라 |
| 원문 | raw |  |  | 가공 전에 받은 그대로의 값 |
| 원본 | source |  |  | 값이나 문서를 만들 때 읽은 게임 데이터의 행과 규칙. 화면이 아닌 출처(공식 글 등)도 source |
| 월 | month |  |  | 달 단위 |
| 위치 | position |  |  | 값이 단계의 기준과 똑같은지(baseline) 기준 사이인지(between). 문서 안의 자리(part)와 구분한다 |
| 유형 | type |  | kind | 분류 값(판별자). 판별자 필드·prop 은 type, 그 타입 이름은 *Type(백엔드·프런트·디자인 시스템 공통) |
| 이동 속도 | movement speed |  |  | 브롤러가 움직이는 빠르기 |
| 이른 | early |  |  | 날짜가 앞선 것. earliest 는 최상급(earliestRegistrableDate) |
| 이름 | name |  |  | 대상을 지칭하는 명칭 |
| 이미지 | image |  |  | 이미지 리소스(S3의 게임 리소스 포함) |
| 이벤트 | event |  |  | 맵과 모드로 된 전투 단위 |
| 이유 | reason |  |  | 값을 내지 못했거나 묶기가 풀린 까닭 |
| 이전 | previous | prev |  | 직전 값·스냅샷 |
| 일반 공격 | attack |  |  | 브롤러의 기본 공격 |
| 일별 | daily |  |  | 하루 단위 집계 |
| 일시 | datetime | at |  | 날짜와 시각. created_at처럼 _at 접미사로 쓴다. 기존 start_time·end_time 컬럼과 API 필드(battleTime)는 유지 |
| 일치 | match |  |  | 팀 구성이 유형과 맞음 |
| 읽기 | read |  |  | 원본을 읽어 온 위치(last_read_battle_id). 조회 쪽이 가장 새 세대를 DB 에서 읽어 오는 일에도 쓴다(latest-generation-read-interval) |
| 임시 | staging |  |  | 재집계한 값을 바꾸기 전에 두는 자리 |
| 있는 | existing |  |  | 이미 저장돼 있는 것(existingTags, existingReadMs) |
| 자리 | part |  |  | 문서 안에서 값이 놓이는 곳의 표기(`description.VALUE1`, `buffy.cooldown`). 화면을 이루는 부품(part)과 구분한다 |
| 재사용 대기 | cooldown |  |  | 가젯을 다시 쓸 수 있을 때까지의 시간(초) |
| 재시도 | retry |  |  | 실패한 일을 잠깐 쉬고 다시 함(전체 수집 전투의 저장이 유니크 충돌·일시 오류일 때, retryCount 는 다시 한 수) |
| 재장전 | recharge |  | reload | 탄환이 다시 차는 시간. 게임 데이터의 열 이름(`RechargeTime`)을 따른다. 다시 읽기(reload)와 구분한다 |
| 재집계 | rebuild |  |  | 한 패치의 통계를 원본에서 처음부터 다시 집계해 통째로 바꿈 |
| 저격수 | marksman |  |  | 브롤러 역할 값 MARKSMAN |
| 저장 | store |  |  | 저장소에 파일을 둠 |
| 적용 | apply |  |  | 값을 만들 때 쓴 기준(applied_start_date). applied는 활용형 |
| 전설 | legendary |  |  | 희귀도·경쟁전 랭크 값 LEGENDARY |
| 전체 | full |  |  | 수집 필터를 걸지 않고 받은 전투의 수집(전체 수집 전투 collection full battle). 응답의 값을 빼지 않는다는 뜻이고, 모든 전투를 다 받는 전수가 아니라 표본이다. 통계에 쓰는 수집 전투(결과형 result · 순위형 rank)와 구분한다. 합계(total) · 기간 제한 없는 기록(all time)과 다르다 |
| 전투 | battle |  |  | 플레이어별 전투 기록. 주석의 '배틀'도 같은 단어 |
| 전투 기록 | battle log |  |  | 플레이어의 최근 전투 목록(API 경로는 battlelog) |
| 전투 수치 | stats |  |  | 전투 응답이 팀원마다 주는 값 묶음(kills·deaths·damageDealt·healing·damageTaken·modeStat). 공식 API 필드 이름을 그대로 쓴다. 통계(statistics)의 축약과 표기가 같지만 다른 뜻이다 |
| 점검 | maintenance |  |  | 브롤스타즈 API 점검 시간대 |
| 점수 | score |  |  | 티어 산정 점수 |
| 정렬 | sort |  |  | 목록 순서 정하기 |
| 정보 | info |  |  | 브롤러 정보(brawler info). 설명과 수치를 담은 문서 |
| 정책 | policy |  |  | 허용 여부를 정하는 규칙(패치일 등록 기한) |
| 제공자 | provider |  |  | 로그인을 맡는 바깥 서비스(구글). 제공자가 사용자에게 붙인 식별자는 provider_user_id |
| 제목 | title |  |  | 글의 제목 |
| 제출 | submit |  |  | 피드백 제출 |
| 조립 | assemble |  |  | 따로 읽은 행들을 한 객체로 맞춤(수집 전투의 헤더와 팀원 행) |
| 조합 | combo |  |  | 2인·3인 조합의 총칭 |
| 종료 | end |  |  | 구간·기간 끝 |
| 주 | week |  |  | 주 단위(월 경계에서 잘리는 주 버킷) |
| 준비 | prepare |  |  | 통계를 아직 보일 수 없을 때의 안내 |
| 줄 | line |  |  | 본문의 한 줄(addedLineCount) |
| 중복 | duplicate |  |  | 한 전투에 같은 것이 둘 이상 있음(같은 브롤러가 둘 이상인 전투, duplicateBrawler) |
| 중앙값 | median |  |  | 크기순으로 가운데 값 |
| 즐겨찾기 | favorite |  |  | 저장한 검색 대상 |
| 지문 | fingerprint |  |  | 게임 데이터 저장소가 버전마다 두는 파일별 해시 목록(fingerprint.json). 받은 파일을 이것과 맞춰 본다 |
| 지속 시간 | duration |  |  | 효과가 이어지는 시간(초). 소요 시간(duration)과 표기가 같지만 다른 뜻이다 |
| 지표 | metric |  |  | 감시 지표, 화면의 핵심 지표(key metric). 백분위를 내는 값의 종류(총 트로피, 경쟁전, 브롤러 트로피)에도 쓴다 |
| 진행 | progress |  |  | 진행 중 여부(갱신 진행) |
| 집계 | aggregate |  |  | 전투를 통계로 모아 셈 |
| 짝 | pair |  |  | 조합 통계에서 기준 브롤러(X)와 한 팀이었던 다른 브롤러(pair_brawler). 3인은 짝 둘(pair_brawler1·2). 2인 조합(pair)과 표기가 같고 뜻이 다르다 |
| 차이 | diff |  |  | 두 본문·스냅샷의 줄 단위 차이, 두 그림의 화소 차이 |
| 참가 | participation |  |  | 이번 경쟁전 시즌에 한 판 이상 함 |
| 창 | window |  |  | 판정용 값 범위. 백분위의 표본을 가르는 받은 시각의 범위에도 쓴다. 브라우저 window와 같은 영문 |
| 채움 | fill |  |  | 문서의 자리에 값을 넣음. unfilled 는 활용형 |
| 챌린지 | challenge |  |  | 전투 유형 CHALLENGE |
| 챔피언십 | championship |  |  | 챔피언십 챌린지의 챔피언십 |
| 처음 값 | initial |  |  | 추정을 시작하는 값(비율의 initial) |
| 처음 봄 | first seen |  |  | 값을 처음 본 일시(first_seen_at) |
| 처치 | kill |  |  | 전투 수치의 처치 수(kills) |
| 체력 | health |  | hp | 브롤러가 버티는 피해량 |
| 체크포인트 | checkpoint |  |  | 집계가 원본을 어디까지 읽었는지 적어 두는 자리. 백분위의 옮기기가 스냅샷을 어디까지 옮겼는지에도 쓴다 |
| 초 | super |  |  | 초희귀(SUPER_RARE)의 초 |
| 초상화 | portrait |  |  | 브롤러 대표 이미지 |
| 초안 | draft |  |  | 쓰기 전에 정해 둔 한 벌(현재 시즌·경쟁전 창·지표마다의 분포를 고른 세대) |
| 총 | total |  |  | 합계. 관리자 화면은 '전체' |
| 최고 | highest |  |  | 최고 기록. API 필드의 best·max는 원문 유지 |
| 최근 | recent |  |  | 최근 검색 목록 |
| 최대 | maximum | max |  | 가장 큰 값(규칙이 낸 수치의 범위). 최소(minimum)와 짝이다 |
| 최소 | minimum | min |  | 가장 작은 허용값(최소 전투 수) |
| 최신 | latest |  |  | 가장 새로운 판·패치(최신 패치). 시간순 마지막 단건은 마지막(last). 백분위의 가장 새 세대(기준 시각이 가장 늦은 세대)에도 쓴다 |
| 추가 | add |  |  | 새로 더함(추가된 줄). added 는 활용형 |
| 추적 | track |  |  | 대상의 변화를 시간순으로 따라감(API 스펙 추적) |
| 추출 | extract |  |  | 글에서 필요한 부분을 뽑아냄 |
| 축적 | accumulate |  |  | 수집 전투를 반복 수집해 쌓음. 주석의 '누적'도 같은 단어. 메모리에서 셈을 더하는 도구는 집계(Aggregator) |
| 출처 기록 | provenance |  |  | 받은 게임 데이터의 커밋·파일·해시를 적은 파일 |
| 층 | stratum |  |  | 풀 ID 를 50만 개씩 나눈 것. 등록 시기가 비슷한 계정의 모임. 복수는 strata |
| 친선 | friendly |  |  | 전투 유형 FRIENDLY(통계 제외) |
| 카드 | card |  |  | 게임 데이터 `cards` 표의 행. 일반 공격·특수 공격·가젯·스타파워·하이퍼차지가 저마다 카드다 |
| 커밋 | commit |  |  | Git 저장소의 커밋 하나. 게임 데이터 공개 리포의 커밋을 가리킨다(committedAt) |
| 컨트롤러 | controller |  |  | 브롤러 역할 값 CONTROLLER. Spring Controller와 같은 영문 |
| 코드 | code |  |  | 게임이 글에 섞어 주는 지정 글자. 이름의 색 코드(colorCode)는 `<c5>…</c>` 꼴의 색 지정이다. 플레이어·클럽의 고유 코드(#…)는 태그(tag) |
| 클럽 | club |  | clan | 플레이어 모임 |
| 키 | key |  |  | 중복 판별·조회용 자연 키 |
| 키셋 | keyset |  |  | 정렬 키 기준으로 이어 읽는 조회 방식(keyset 페이지) |
| 탈퇴 | withdraw |  |  | 사용자가 서비스를 그만둠. 그 사용자와 세션을 모두 지운다. 행을 지우는 동작인 삭제(delete)와 구분한다 |
| 탐침 | probe |  |  | 실행마다 같은 값으로 재 보려고 정해 둔 점수(요약 로그의 탐침 트로피 · 경쟁전 점수). 이웃한 실행의 백분위를 견주는 데 쓴다 |
| 태그 | tag |  |  | 게임이 부여한 플레이어·클럽 고유 코드(#…) |
| 탱커 | tank |  |  | 브롤러 역할 값 TANK |
| 테두리 | border |  |  | 아이템 아이콘의 바깥 모양. 게임 파일의 테두리 무비클립(`item_icon_no_states`, `buddy_gadget_icon` 등). 기본 테두리와 버피 테두리가 있다 |
| 텍스처 | texture |  |  | 게임 파일의 그림판(KTX). 모양이 그 좌표를 가리킨다 |
| 토너먼트 | tournament |  |  | 전투 유형 TOURNAMENT |
| 토막 | segment |  |  | 문장을 글과 빈칸으로 나눈 한 조각 |
| 통계 | statistics | stats | stat | 집계 지표. 코드 식별자(클래스·타입·변수·필드)는 축약 stats, 패키지·API 경로·캐시 이름은 statistics |
| 투척수 | artillery |  |  | 브롤러 역할 값 ARTILLERY |
| 트로피 | trophy |  |  | 트로피전 점수. 복수형 trophies |
| 트로피전 | ranked |  |  | 전투 유형 값과 그 값으로 가른 이름에만 쓴다(BattleType.RANKED). 그 밖의 ranked 는 경쟁전이다 |
| 트리오 | trio |  |  | 3명 묶음(트리오 쇼다운의 팀, 같은 팀 브롤러 3인 조합) |
| 특수 공격 | super |  | ulti | 브롤러의 특수 공격. 초(super)와 표기가 같지만 다른 뜻이다 |
| 틀 | template |  |  | 빈칸을 그대로 둔 영어 원문 문장 |
| 티어 | tier |  | grade | 통계 등급(S~D)·통계 필터의 구간(tierRange, StatsTierRange)·명성 등급(fame_tier_name). 산정 점수는 tierScore. 경쟁전 등급은 랭크 |
| 틱 | tick |  |  | 스케줄이 한 번 도는 단위(ticks, skippedTicks, shortageTicks) |
| 팀 | team |  |  | 같은 편 플레이어 묶음 |
| 파워 | power |  |  | 브롤러 파워 레벨 |
| 패배 | defeat |  | loss | 승/패/무의 패 |
| 패치 | patch |  |  | 밸런스 패치. 패치일(patch_date)로 통계 구간을 나눈다 |
| 페이지 | page |  |  | 웹 페이지 하나, 목록의 쪽(LIST_PAGE_COUNT) |
| 펼침 | expand |  |  | 플레이어 한 명의 브롤러 여러 개를 같은 태그의 여러 슬롯으로 늘어놓음(듀얼). expanded 는 활용형 |
| 평균 | average |  | avg | 평균값 |
| 평활 | smoothing |  |  | 새 관측을 조금씩 섞어 추정을 고르게 함(지수 평활) |
| 포인트 | point |  |  | 경험치 포인트. 복수형 points |
| 포화 | saturation |  |  | 커질수록 상한에 붙어 더 늘지 않음 |
| 폴더 | folder |  |  | Git 저장소의 디렉터리. 게임 데이터 공개 리포의 최상위 게임 버전 폴더(70.648). 결과물 폴더와 저장 경로의 폴더(`gadget/buffy`)도 이 말이다 |
| 표 | table |  |  | 게임 데이터의 CSV 파일 하나를 읽은 것. DB 테이블과 같은 영문 |
| 표본 | sample |  |  | 판정에 쓴 전투 수. 백분위에서는 창 안에 받은 계정이고 그 수가 하한 미만이면 백분위를 내지 않는다 |
| 표시 | display |  |  | 화면에 보이는 꼴. 표시 이름(displayName)은 게임이 준 이름에서 색 코드를 지우고, 보이는 글자가 없으면 태그를 쓴 것. 줄에 표시를 켜는 표시하다(mark)와 다르다 |
| 표시하다 | mark |  |  | 줄에 표시를 켬(markStatsTarget, 로그 키 marked). 행을 남기는 상태 전이 markDeleted 도 같은 낱말 |
| 풀기 | evaluate |  |  | 식을 낱말 규칙대로 따라가 값을 냄 |
| 프레스티지 | prestige |  |  | 브롤러 트로피 누적 단계 |
| 프레임 | frame |  |  | 게임 파일 무비클립의 한 장면. 테두리(border)와 구분한다 |
| 프로필 | profile |  |  | 플레이어·클럽의 기본 정보(이름·트로피·전적 수치 등) |
| 플레이어 | player |  |  | 게임 계정 |
| 피드백 | feedback |  |  | 사용자 의견 |
| 피해량 | damage |  |  | 공격이 주는 피해. 역할 이름 대미지 딜러의 대미지(damage)와 같은 영문 |
| 픽 | pick |  |  | 선택됨(픽률 = 픽 + 비율) |
| 필요 | required |  |  | 필요 조건(클럽 가입 필요 트로피) |
| 필요 없음 | redundant |  |  | 규칙이 같은 값을 내어 없어도 되는 수동 값 |
| 핀 | pin |  |  | 브롤러 얼굴 그림(게임의 이모트). 기본 핀은 스킨·감정 없는 것이다 |
| 필요한 수 | needed count |  |  | 채워야 하는 개수(neededCount). 필요 조건(required)과 다르다 |
| 필터 | filter |  |  | 수집 필터. 통계로 수집할 전투만 남기고 나머지를 거름(filtered 는 거른 것). 화면·API 의 통계 필터 범위는 구간(range)이다 |
| 하이퍼차지 | hyper charge |  | hypercharge | 브롤러 아이템 |
| 한국어 | korean | ko |  | 언어 값 KOREAN |
| 합성 | compose |  |  | 테두리와 가운데 그림을 게임이 놓는 자리 그대로 겹쳐 한 장으로 그림 |
| 항목 | entry |  |  | 규칙 파일 목록의 한 건(뜻 줄, 수동 값). 글의 줄(line)과 구분한다 |
| 해독 | decode |  |  | 게임 파일(SC)을 읽어 모양·무비클립·행렬·텍스처로 푸는 일 |
| 해석 | parse |  |  | 문자열을 값으로 읽어 바꿈(잡 인자의 일시, 명성 등급 이름). 형식이 틀리면 실패한다. 게임 파일을 푸는 해독(decode)과 구분한다 |
| 행 | row |  |  | 테이블의 한 줄을 그대로 담은 값(엔티티가 아닌 JDBC 읽기·쓰기 단위) |
| 행렬 | matrix |  |  | 자식을 놓는 2×3 변환 `[a, b, c, d, tx, ty]` |
| 헤더 | header |  |  | 화면 맨 위 영역, 수집 전투의 공통부 행 |
| 현재 | current |  |  | 지금 시점의 값(currentWinStreak·현재 경쟁전 랭크). 최고·역대와 구분한다 |
| 화면 기록 | screen |  |  | 게임 화면으로 본 값의 기록 |
| 확인 | check |  |  | 운영자가 피드백을 봤는지. 관리자 화면은 '체크' |
| 확장자 | extension | ext |  | 파일 확장자 |
| 회복 | healing |  |  | 전투 수치의 회복량(healing) |
| 회장 | president |  |  | 클럽 직책 값 PRESIDENT |
| 후보 | candidate |  |  | 사용자가 승인하면 근거나 규칙이 될 수 있는 것(계산값과 맞은 화면 기록, 근거 없는 낱말 규칙). 고르기 전에 뽑아 둔 것(스냅샷을 새로 받을 계정의 후보) |
| 희귀 | rare |  |  | 희귀도 값 RARE |
| 희귀도 | rarity |  |  | 브롤러·기어 등급 |
