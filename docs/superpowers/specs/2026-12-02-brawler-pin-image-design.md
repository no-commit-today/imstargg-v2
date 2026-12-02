# 브롤러 핀 이미지 저장 설계

- 작성일: 2026-12-02
- 상태: 설계 확정 (사용자 승인 2026-12-02)
- 기준: `origin/develop` `8467cd7b`, 팬 키트·Brawlify CDN·게임 CSV(BrawlAPI, 2026-10-03 생성분) 조회, 운영 DB 읽기 조회(2026-12-02)

## 1. 왜

프론트엔드 개편의 통계 표에 "함께하면 좋은 브롤러" 칸을 둔다. 행마다 브롤러 셋을 작은 칩으로 보여 준다. 칩에는 가로로 긴 초상화보다 작은 정사각형 그림인 **기본 핀**(무표정 핀, 팬 키트 `edgar_pin` 같은 것)이 어울린다. 이번에는 핀을 저장하는 데까지 한다. 화면에 쓰는 일은 개편 작업이 맡는다.

## 2. 목표 · 하지 않는 것 · 실패

**목표**

- 브롤러마다 기본 핀 하나를 `brawlstars_image` 에 등록할 수 있다. 유형은 `BRAWLER_PIN`, 스토리지 경로는 `brawler/pin/{브롤러 id}.{ext}` 다.
- 관리자의 범용 업로드(`PUT /images/BRAWLER_PIN/{id}`)와 `asset-store` 도구로 올린다.
- `GET /images/unregistered?type=BRAWLER_PIN` 으로 핀이 없는 브롤러를 찾는다. 대상은 등록된 브롤러 전부다.
- asset-collect 스킬이 기본 핀을 찾아 받는다. 팬 키트가 1순위, Brawlify 가 2순위다.

**하지 않는 것**

- 감정 핀(happy·sad 등)과 스킨·이벤트 핀.
- 공개 API(core-api) 응답에 핀 주소를 넣는 일. 개편이 쓸 때 넣는다.
- 관리자 브롤러 상세 화면의 핀 업로드 칸과 대시보드 수치.
- 운영 스토리지에 올리는 일. 코드가 들어간 뒤 사용자가 확인하고 `asset-store` 절차로 한다.

**이렇게 되면 실패다**

- 새 유형의 행 때문에 배포된 core-api·worker·batch 가 실패한다. (지금 그 앱들은 이미지를 언제나 유형으로 걸러 읽는다. 그래서 새 앱을 배포하기 전에 행이 들어가도 된다.)
- `type` 열에 제약이 있어 새 유형의 행이 들어가지 않는다. (2026-12-02 운영 DB 확인: `brawlstars_image` 에는 NOT NULL·PK 뿐이고 CHECK 제약이 없다. DDL 은 필요 없다.)

## 3. 방법

| 방법 | 내용 | 판단 |
|---|---|---|
| A. 이미지 유형 하나 추가 (선택) | `BRAWLER_PIN` 과 경로 규칙을 더한다. 업로드·조회는 이미 있는 범용 경로를 쓴다 | 초상화·플레이어 아이콘과 같은 방식이다. 고칠 곳이 가장 적다 |
| B. 감정 핀까지 | 핀마다 게임 이모트 id 로 저장하거나 감정마다 유형을 만든다 | 칩에는 기본 핀 하나면 된다. 그림이 브롤러당 10장 안팎으로 늘고, 제목 규칙이 시기마다 달라 짝 맞추기가 크다 |

사용자가 A 를 골랐다.

## 4. 정한 것

| # | 결정 | 누가 | 이유 |
|---|---|---|---|
| 1 | 기본 핀 하나만, 유형 `BRAWLER_PIN`, 경로 `brawler/pin/{id}` | 사용자 | 3장 |
| 2 | 공개 API 는 이번에 바꾸지 않는다 | 사용자 | 쓸 때 넣는다 |
| 3 | 저장 크기는 **원본 크기**다. asset-collect 가 받은 그대로(팬 키트는 원본 크기 webp, Brawlify 는 png) 올린다. `imstargg-tools/AGENTS.md` 에 `BRAWLER_PIN` 은 받은 그대로 올리는 유형으로 적는다 | 사용자 (2026-12-02) | 작성자는 폭 128px 로 줄이기를 제안했으나 사용자가 원본을 골랐다. 팬 키트 원본 webp 는 한 장 7~25KB 다(5.4) |
| 4 | 핀이 없는 브롤러 조회의 대상은 등록된 브롤러 전부다 | 작성자 | 개편 화면은 모든 브롤러를 칩으로 보일 수 있다. 새 브롤러가 나오면 핀이 빠진 것을 바로 찾는다 |
| 5 | 관리자 브롤러 상세 화면에 핀 업로드 칸을 두지 않는다. 앞선 대화의 "관리자 업로드"는 범용 업로드 API 와 도구를 뜻하는 것으로 좁힌다 | 작성자 | 플레이어 아이콘처럼 도구로 올린다. 새 브롤러가 나오면 asset-collect → asset-store 흐름에 핀이 함께 들어간다 |
| 6 | 용어 사전에 "핀 \| pin" 을 더한다 | 작성자 | 새 이름이 사전에 없다 |
| 7 | 출처는 팬 키트 1순위, Brawlify `brawlers/emoji/{브롤러 id}.png` 2순위다 | 사용자 (2026-12-02) | 팬 키트에 없는 넷을 Brawlify 가 채운다(5장) |
| 8 | 기본 핀은 게임 CSV `csv_logic/emotes` 에서 그 브롤러(`Character` = characters 의 `Name`)의 `EmoteType` 이 `DEFAULT` 이고 `Skin` 이 빈 행으로 정한다. 그 행의 `IconExportName`(예: `emoji_lilt`)으로 팬 키트 제목을 찾는다 | 작성자 | 팬 키트 제목만으로는 기본 핀과 스킨 핀을 가를 수 없다. 내부 이름이 영어 이름과 다른 브롤러가 있다(HANK=`lilt`, CHARLIE=`charlotte`, SAM=`bronson`) |
| 9 | KAZE 는 게이샤 핀(`emoji_kaze_geisha`)을 쓴다 | 사용자 (2026-12-02) | 게임 CSV 에 게이샤·닌자 둘 다 `DEFAULT` 다. 평소 모습(내부 이름 Geisha)이라 칩에서 알아보기 쉽다. Brawlify 는 닌자를 두므로 KAZE 는 Brawlify 로 받지 않는다 |

## 5. 찾은 결과 (2026-12-02)

### 5.1 팬 키트

- 분류 `Pins`(3,521장)와 브롤러 필터의 전체 자료를 봤다. 기본 핀의 제목 규칙이 시기마다 다르다.
  - `{브롤러}_pin`(대개 440×440, 2023년) — `edgar_pin`, `primo_pin`
  - `emoji_{이름}`(대개 660~747px) — `emoji_vince`, 줄인 이름 `emoji_naji`·`emoji_jae`·`emoji_thunderfrog`
  - `{브롤러}_default_pin`, `{브롤러}_base_pin`, 내부 이름 `hank_lilt_pin`, 이름만 `doug`
- 기본 핀이 아닌 것: 감정 접미사(`_happy`, `_sad`, `_gg` 등), `emoji_box_*`, `*_special`, 스킨 이름이 붙은 것(`mico_grouch_pin`, `sam_bear_pin`), 브롤러가 아닌 것(`chuseok_pin`, `emoji_rock`), 네온 아이콘 `{브롤러}@4x`, 이름이 같지만 다른 그림인 `damian`(1024px, 얼굴을 가린 그림).
- 등록된 브롤러 111명 가운데 **107명**을 찾았다.
  - 이름이 그대로 맞는 것 94명. 후보가 둘인 것: JESSIE(`jessie_pin` 661·440), BROCK(`brock_pin` 132×183·440). 받을 때 후보를 모두 표에 올리고 고른 이유를 적는다.
  - 다른 제목 규칙으로 찾은 것 13명: THUNDER FROGS `emoji_thunderfrog`, NAJIA `emoji_naji`, SIRIUS `emoji_sirius`, JAE-YONG `emoji_jae`, ANGELO `angelo_default_pin`, MELODIE `melodie_default_pin`, LARRY & LAWRIE `larry&lawrie_base_pin`, KIT `kit_base_pin`, MICO `mico_base_pin`, DOUG `doug`, EL PRIMO `primo_pin`, HANK `hank_lilt_pin`, KAZE `emoji_kaze_geisha`(4장 9번).
- 팬 키트에 기본 핀이 없는 것 **4명**: DAMIAN(`emoji_damian` 없음, 스킨 핀만), CHARLIE(`emoji_charlotte` 없음, 감정·스킨 핀만), SAM(`emoji_bronson` 없음, 스킨 핀만), STU(`emoji_stu` 없음, 감정·스킨 핀만).

### 5.2 Brawlify

- `https://cdn.brawlify.com/brawlers/emoji/{브롤러 id}.png` 에 기본 핀이 있다. 111명 모두 있다(HEAD 확인).
- 크기는 260~400px png, 투명 배경이다. Edgar·Hank 를 팬 키트 것과 견줘 같은 그림임을 확인했다.
- 팬 키트에 없는 넷(DAMIAN 400×397, CHARLIE 379×400, SAM 345×387, STU 400×343)을 여기서 받는다.
- 이 CDN 은 webp 를 받겠다는 요청에 손실 압축 webp 를 주고, 같은 주소에서 옛 판이 올 때가 있다(asset-collect `references/sources.md` 5장). 다른 Brawlify 종류처럼 png 만 받는다.

### 5.3 게임 CSV

- `csv_logic/emotes` 에서 107명은 기본 핀이 하나, KAZE 는 둘이다. RUBY·REY·THUNDER FROGS 는 이 CSV(2026-10-03 생성분)에 아직 없다. 셋 다 팬 키트에서 찾았다(`emoji_ruby`, `emoji_rey`, `emoji_thunderfrog`).

### 5.4 받은 크기

- 팬 키트는 스크립트의 `format=webp` 로 원본 크기 webp 를 받는다. `edgar_pin` 440px 7.1KB, `emoji_vince` 666px 24.7KB, 둘 다 투명 배경이다.
- Brawlify 는 png 그대로다(한 장 5~12KB).

## 6. 남기는 것 (구현자 몫)

- asset-collect 의 종류 이름(`brawlerPin` 등).
- 테스트의 모양.

## 7. 후속 후보

- 개편 화면이 쓸 때 공개 API 에 핀 주소를 더하는 일.
