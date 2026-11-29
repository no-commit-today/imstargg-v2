# 브롤러 정보 수집 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 고정한 게임 데이터에서 등록된 브롤러마다 정보 문서(설명, 수치, 아이템·버피 문장)와 보고서를 만드는 수집 스킬 `brawler-info` 를 만든다.

**Architecture:** 게임 CSV 와 문구 파일을 받아 표로 읽고, 문장을 토막(글·빈칸·강조)으로 나눈다. 빈칸의 값은 근거가 붙은 규칙 파일(`words.json`, `figures.json`, `meanings.json`, `manual-values.json`)로만 채우고, 근거가 없는 규칙은 보고서의 계산값에만 쓴다. 결과는 메인 체크아웃의 `.assets/` 아래에 브롤러별 JSON 문서와 보고서로 나온다.

**Tech Stack:** Python 3 표준 라이브러리(csv, json, urllib, unittest). 다른 의존성은 없다.

**Spec:** [docs/superpowers/specs/2026-11-28-brawler-info-design.md](../specs/2026-11-28-brawler-info-design.md). 2장(결정), 4.1(화면의 값), 5장(수집), 12장(검증)을 구현한다. 저장·API·올리는 도구·화면은 [둘째 계획](2026-11-28-brawler-info-serve.md)이 한다. 이 계획이 문서의 모양을 정하고, 둘째 계획은 여기서 나온 `references/document.md` 와 예시 문서를 그대로 쓴다.

## Global Constraints

- **표준 라이브러리만 쓴다.** 테스트는 네트워크를 부르지 않는다. 받기 함수는 `fetch` 인자로 대역을 받는다.
- **게임 데이터의 기준:** 공개 리포 `tailsjs/brawl-stars-assets`, 커밋 `437af4bf141583719a77f4fc83d8763154191484`. 이 커밋 하나에 70.648 과 69.230 폴더가 다 있다. BrawlAPI 원본 데이터는 수치·설명에 쓰지 않는다(스펙 4.2).
- **근거 없는 값은 문서에 넣지 않는다 (스펙 2.2 f·g).** 문서에 들어가는 수는 셋뿐이다: 화면으로 본 값, 근거가 있는 규칙만으로 계산한 값, 묶임이 풀리지 않은 수동 값. 식의 낱말 하나라도 근거가 없으면 그 빈칸은 null 이다.
- **화면 없이 쓰는 낱말은 하나뿐이다 (스펙 2.2 g).** 지금 와 있는 표의 열과 이름이 같고(대소문자 무시) 그 칸의 값이 수인 낱말이다. 다른 표의 열과 이름이 같은 것은 해당하지 않는다.
- **`<VALUE>` 빈칸은 그 카드의 뜻 줄이나 수동 값으로만 채운다 (스펙 2.1 의 9·11, 2.2 r).** 같은 종류의 다른 카드로 넓히지 않는다. 일반 공격·특수 공격 설명에 있는 이름 꼴의 다른 빈칸(`<time>`, `<DAMAGE>` 등)도 `<VALUE>` 와 똑같이 다룬다.
- **대상은 id 로 가리킨다 (스펙 2.2 o).** 규칙·근거·수동 값 파일에서 브롤러와 아이템을 게임 데이터의 행 이름이나 TID 로 가리키지 않는다. 수치 줄만은 줄 이름의 TID 로 가리킨다(스펙 5.3 이 줄 이름을 단위로 삼는다). 카드 id 는 23000000 + `cards.csv` 의 행 순번, 브롤러 id 는 16000000 + `characters.csv` 의 행 순번이다(0부터).
- **읽는 표나 열이 없으면 멈춘다 (스펙 2.2 p).** `MissingTable`, `MissingColumn`, `MissingRow`(규칙이 읽는 기준 행이 없다)를 삼키지 않는다.
- **수치는 11레벨 값이다.** 레벨 배율은 1레벨 값 × 2 다. 틱은 1초에 20, 밀리초는 1초에 1000 이다.
- **이름:** `docs/superglossary/glossary.md` 의 표준 영문을 쓴다. Task 1 이 더하는 낱말(빈칸 placeholder, 수치 figure, 식 expression, 낱말 word, 근거 evidence, 뜻 meaning, 문장 sentence, 토막 segment 등)과 기존 낱말(유형 type, 대상 target, 수집 collect)이다. `stat`, `slot`, `kind`, `hypercharge`, `starpower` 를 쓰지 않는다. 공개 API 의 표기 `hyperCharge`, `starPowers`, `buffies` 를 따른다.
- **결과물과 받은 데이터는 커밋하지 않는다.** 메인 체크아웃의 `.assets/brawler-info-data/`, `.assets/brawler-info/` 에 둔다. 커밋하는 것은 스킬 폴더와 `references/examples/` 의 예시 문서 둘뿐이다.
- **운영에 쓰지 않는다.** 이 계획이 부르는 것은 공개 리포의 받기와 우리 공개 API 의 조회(`https://api.imstargg.com/v1/brawlers`)뿐이다.
- **테스트 실행:** `(cd .claude/skills/brawler-info/scripts && python3 -B -m unittest)`. 스킬 테스트는 CI 가 돌리지 않으므로 태스크마다 직접 돌린다. `test_live_data.py` 는 받은 데이터가 없으면 건너뛰지 않고 실패한다.
- **커밋:** Conventional Commits, 한국어 서술형(`feat(skills): …한다`). 메시지 끝에 빈 줄을 두고 `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>` 를 붙인다. 평일 09~18시(KST)에 커밋하게 되면 커밋 시각을 그 창 밖의 지난 시각으로 적는다(미래 시각 금지). push 와 PR 은 하지 않는다.

## Review Focus

1. 게임 문장에 닫히지 않은 색 태그나 이름 꼴이 아닌 꺾쇠(`<c<COLOR>>`)가 있어도 문장을 버리지 않는다. 글로 싣고 보고서에 적는다. → Task 3, Task 8
2. 식이 가리키는 행이 없거나, 칸이 비었거나, 수가 아니면 그 빈칸만 null 이 되고 수집은 끝까지 간다. 멈추는 것은 표나 열이 통째로 없을 때뿐이다. → Task 4
3. 등록돼 있는데 게임 데이터에 없는 브롤러·아이템은 문서나 항목에서 빠지고 보고서에 남는다. 한 언어의 문장만 없으면 그 언어만 빠진다. → Task 8
4. 수동 값을 적을 때의 게임 버전 데이터가 디스크에 없으면 그 값을 쓰지 않고, 보고서가 이유를 적는다(스택 트레이스가 아니다). → Task 6
5. 우리 공개 API 가 실패하거나 모양이 다르면 문서를 하나도 만들지 않고 이유를 내며 0 이 아닌 코드로 끝난다. 등록 여부를 모르는 채 수집하지 않는다. → Task 9

## 문서의 모양 (판 1)

Task 1 이 이 절을 `references/document.md` 로 옮긴다. 둘째 계획과 화면이 이 모양을 읽는다.

```json
{
  "brawlStarsId": 16000061, "documentVersion": 1, "gameVersion": "70.648", "level": 11,
  "description": Sentence,
  "health": 6600,
  "movementSpeed": {"ko": "보통", "en": "NORMAL"},
  "attack": {"name": {"ko": "오싹한 풍선", "en": "…"}, "description": Sentence, "figures": [Figure]},
  "super": {"name": {…}, "description": Sentence, "figures": [Figure]},
  "gadgets": [{"brawlStarsId": 23000514, "description": Sentence, "cooldown": null,
               "buffy": {"description": Sentence, "difference": Sentence, "cooldown": 26}}],
  "starPowers": [{"brawlStarsId": 23000511, "description": Sentence,
                  "buffy": {"description": Sentence, "difference": Sentence}}],
  "hyperCharge": {"brawlStarsId": 23000919, "description": Sentence, "duration": null,
                  "speedPercent": 20, "damagePercent": 5, "shieldPercent": 5,
                  "buffy": {"description": Sentence, "difference": Sentence, "duration": 7}}
}
```

- **Sentence** = `{"segments": {"ko": [Segment], "en": [Segment]}, "values": {"<빈칸>": 수 | null}}`.
- **Segment** = `{"text": "글"}` 또는 `{"placeholder": "<빈칸>"}`. 강조 구간이면 `"emphasis": true` 가 붙는다. 없으면 키를 뺀다.
- **빈칸 표기:** `<VALUE1>` 은 `"VALUE1"`(대문자 그대로), 식 `<!Card.Accessory.Skill.Damage.scaleToLevel>` 은 소문자 `"card.accessory.skill.damage.scaletolevel"`. 그 밖의 이름 꼴 태그(`<time>`, `<DAMAGE>`)는 적힌 그대로(`"time"`, `"DAMAGE"`)다. 언어 사이의 짝은 이 표기로 맞춘다.
- 글 속의 줄바꿈은 줄바꿈 문자다(게임 문장의 두 글자 `\n` 을 바꾼 것). 화면은 줄을 바꿔 그린다.
- **Figure** = `{"name": {"ko": "피해량", "en": "Damage"}, "value": 수 | {"ko": "보통", "en": "NORMAL"} | null}`.
- 수는 화면에 보일 값이다(11레벨, 초·퍼센트로 바꾼 뒤). 단위는 문장과 화면이 붙인다. `cooldown`, `duration` 은 초다.
- null 은 "모름"이고 화면은 `?` 로 그린다. `movementSpeed`, `health` 도 null 일 수 있다.
- `buffy` 는 그 유형의 버피가 등록된 브롤러의 아이템에만 있다. 아이템 자리의 값은 기본 상태, `buffy` 자리의 값은 버피가 적용된 상태다.
- `hyperCharge` 는 없으면 null 이다. 한 언어에 문장이 없으면 `segments` 에서 그 언어 키가 빠진다.
- 겉의 네 키(`brawlStarsId`, `documentVersion`, `gameVersion`, `level`)는 반드시 있다. 모양이 바뀌면 `documentVersion` 을 올린다.

## 파일 구성

모두 `.claude/skills/brawler-info/` 아래다.

| 파일 | 맡는 일 |
|---|---|
| `SKILL.md` | 언제 쓰는지, 명령, 절차(새 화면을 근거로 올리는 법, 게임 버전이 바뀔 때) |
| `references/document.md`, `references/examples/16000061.json`, `16000044.json` | 문서의 모양과 예시 |
| `references/screens.json` | 게임 화면으로 본 값의 기록 |
| `references/words.json` | 식의 낱말 규칙(뿌리, 건너감, 다른 이름, 변환)과 근거 |
| `references/figures.json` | 정해진 열·수치 줄·단계 낱말의 규칙과 근거 |
| `references/meanings.json`, `references/manual-values.json` | `<VALUE>` 의 뜻 줄, 수동 값 |
| `scripts/environment.py`, `get_data.py` | 폴더 정하기, 데이터 받기 |
| `scripts/tables.py`, `texts.py` | CSV 표 읽기, 문구 읽기와 문장 나누기 |
| `scripts/evidence.py` | 화면 기록 읽기, 규칙 파일의 근거 확인 |
| `scripts/expression.py` | 식 풀기 |
| `scripts/binding.py` | 뜻 줄과 수동 값을 문장의 틀·원본에 묶고 푸는 일 |
| `scripts/figures.py` | 체력, 수치 줄, 단계 낱말, 재사용 대기, 하이퍼차지 수치 |
| `scripts/registered.py` | 우리 공개 API 에서 등록된 대상 읽기 |
| `scripts/document.py`, `report.py`, `collect.py` | 문서 만들기와 검사, 보고서, 수집 명령 |
| `scripts/fixtures.py`, `scripts/test_*.py` | 시험용 작은 표 만들기, 테스트 |

`.agents/skills/brawler-info` 는 `../../.claude/skills/brawler-info` 를 가리키는 상대 심볼릭 링크다(Task 10).

---

### Task 1: 용어 사전과 문서의 모양

**Files:**
- Modify: `docs/superglossary/glossary.md`
- Create: `.claude/skills/brawler-info/references/document.md`

- [ ] **Step 1: 용어를 등록한다.** 아래 행을 `| 한글 | 영문 | 축약 | 금지 | 설명 |` 형식으로, 한글 가나다순 자리에 넣는다. 이미 있는 행은 고치지 않는다.

| 한글 | 영문 | 금지 | 설명 |
|---|---|---|---|
| 값 | value | | 빈칸이나 수치에 들어가는 수 또는 단계 낱말. 빈칸별 값 묶음은 values |
| 강조 | emphasis | | 문장에서 눈에 띄게 그리는 구간 |
| 건너감 | hop | | 식의 낱말이 다른 표의 행으로 넘어가는 걸음 |
| 게임 버전 | game version | | 게임 데이터의 버전(70.648). 한 판(game)과 다른 뜻으로 쓰는 합성어 |
| 근거 | evidence | | 규칙이나 값을 게임 화면으로 확인한 기록 |
| 근거 등급 | basis | | 값의 근거 수준. seen(화면으로 봤다)·computed(규칙으로 계산했다)·unknown(모름). 등급(grade)과 구분한다 |
| 낱말 | word | | 식을 점으로 나눈 한 토막 |
| 다른 이름 | alias | | 식의 낱말이 이름이 다른 열을 가리킴 |
| 단계 | class | | 이동 속도·재장전·사정거리의 단계(게임 데이터의 `*_CLASSES`). 등급(grade)과 구분한다 |
| 달라진 점 | difference | | 버피로 달라지는 점을 적은 문장(게임 데이터의 `DifferenceTID`). 차이(diff)와 구분한다 |
| 뜻 | meaning | | `<VALUE>` 빈칸이 어느 식과 같은지 적은 줄 |
| 묶기 | bind | | 적어 둔 값을 문장의 틀과 원본에 매어 둠. 풀린 것은 unbound |
| 문구 | text | | 토막에 든 글자 그대로의 글. 글(article)과 구분한다 |
| 문서 | document | | 통째로 저장하고 내려 주는 JSON 하나. 문서의 판은 document version |
| 문장 | sentence | | 언어별 토막과 빈칸 값의 묶음 |
| 백분율 | percent | | 퍼센트 값 |
| 변환 | conversion | | 식의 끝에서 값을 바꾸는 낱말(레벨 배율, 틱을 초로) |
| 보고서 | report | | 수집 결과를 사람이 판단하도록 적은 자료 |
| 보호막 | shield | | 피해를 대신 받는 수치 |
| 빈칸 | placeholder | | 문장에서 수치가 들어갈 자리. 슬롯(slot)과 구분한다 |
| 뿌리 | root | | 식의 첫 낱말. 출발하는 행을 정한다 |
| 사정거리 | casting range | | 공격이 닿는 거리. 게임 데이터의 열 이름(`CastingRange`)을 따르는 합성어. 구간(range)과 구분한다 |
| 속도 | speed | | 빠르기 |
| 수동 | manual | | 사람이 근거와 함께 적은 값(manual value) |
| 수치 | figure | stat | 브롤러 정보에 보이는 수와 단계 낱말(체력, 피해량 등). 통계(statistics)·전투 수치(stats)와 다르다 |
| 식 | expression | | 게임 문장의 빈칸에 적힌 경로식 |
| 이동 속도 | movement speed | | 브롤러가 움직이는 빠르기 |
| 일반 공격 | attack | | 브롤러의 기본 공격 |
| 재사용 대기 | cooldown | | 가젯을 다시 쓸 수 있을 때까지의 시간(초) |
| 재장전 | recharge | reload | 탄환이 다시 차는 시간. 게임 데이터의 열 이름(`RechargeTime`)을 따른다. 다시 읽기(reload)와 구분한다 |
| 정보 | info | | 브롤러 정보(brawler info). 설명과 수치를 담은 문서 |
| 지속 시간 | duration | | 효과가 이어지는 시간(초). 소요 시간(duration)과 표기가 같지만 다른 뜻이다 |
| 체력 | health | hp | 브롤러가 버티는 피해량 |
| 토막 | segment | | 문장을 글과 빈칸으로 나눈 한 조각 |
| 틀 | template | | 빈칸을 그대로 둔 영어 원문 문장 |
| 특수 공격 | super | ulti | 브롤러의 특수 공격. 초(super)와 표기가 같지만 다른 뜻이다 |
| 피해량 | damage | | 공격이 주는 피해. 역할 이름 대미지 딜러의 대미지(damage)와 같은 영문 |
| 화면 기록 | screen | | 게임 화면으로 본 값의 기록 |

- [ ] **Step 2: 문서의 모양을 적는다.** `references/document.md` 에 이 계획의 "문서의 모양 (판 1)" 절을 그대로 옮기고, 첫 줄에 "브롤러 정보 문서의 모양. 수집 스킬이 만들고, 올리는 도구와 화면이 읽는다."를 둔다.
- [ ] **Step 3: 커밋한다.** `docs(glossary): 브롤러 정보의 용어를 등록하고 문서의 모양을 적는다`

### Task 2: 게임 데이터 받기

**Files:**
- Create: `scripts/environment.py`, `scripts/get_data.py`, `scripts/test_get_data.py`, `SKILL.md`(머리와 한 줄 설명만)

**Interfaces:**
- Produces: `environment.assets_root() -> Path`(메인 체크아웃의 `.assets`), `environment.data_dir(version: str, commit: str) -> Path`(`.assets/brawler-info-data/{version}-{commit[:7]}`), `environment.out_dir(name: str) -> Path`(`.assets/brawler-info/{name}`), `get_data.download(commit, version, out, fetch=fetch_bytes) -> dict`.

- [ ] **Step 1: 실패하는 테스트를 쓴다.** `test_get_data.py`. `fetch` 대역은 주소 → 바이트 표다.
  - `"받은 파일과 출처 기록이 폴더에 남는다"`: `provenance.json` 이 `{"commit", "gameVersion", "fingerprintVersion", "files": [{"path", "source", "url", "blob", "sha256", "bytes", "fingerprint"}], "absent": [..]}` 모양이다.
  - `"목록의 파일이 그 버전에 없으면 absent 에 적고 계속한다"`: 대역이 `skill_info_stats.csv` 에 `HTTPError(404)` 를 던지면 받기는 성공하고 `absent == ["csv_client/skill_info_stats.csv"]`.
  - `"fingerprint 와 다른 파일이 있으면 멈추고 폴더를 남기지 않는다"`, `"이미 있는 폴더에는 받지 않는다"`, `"커밋이 40자가 아니면 거절한다"`.
- [ ] **Step 2: 실패를 확인한다.** `(cd .claude/skills/brawler-info/scripts && python3 -B -m unittest test_get_data)` → `ModuleNotFoundError`.
- [ ] **Step 3: 구현한다.** `environment.py` 는 `map-render/scripts/environment.py` 처럼 `git rev-parse --path-format=absolute --git-common-dir` 의 부모로 메인 체크아웃을 얻는다. `get_data.py` 는 `map-render/scripts/get_data.py` 의 방식(임시 폴더에 받고 rename, SHA-1 을 raw·crlf 로 대조, `provenance.json`)을 따로 적는다. 함께 쓰지 않는다(스펙 5.1). 받는 파일:
  - `csv_logic/`: `characters`, `cards`, `skills`, `accessories`, `buddies`, `traits`, `projectiles_logic`, `area_effects_logic`, `status_effects_logic`, `items_logic`, `components_logic`
  - `csv_client/`: `client_globals`, `skill_info_stats`
  - `localization/`: `texts`, `texts_patch`, `kr`
  - `fingerprint.json`
  - 저장 이름은 출처 경로 그대로다(`csv_logic/cards.csv`). 404 만 `absent` 로 넘기고 다른 오류는 실패다.
  - 명령: `python3 get_data.py --version 70.648 --commit <40자> [--out DIR]`. 받은 폴더 경로를 출력한다.
- [ ] **Step 4: 통과를 확인하고 실제로 받는다.** 테스트 PASS. 그다음 70.648 과 69.230 을 위 커밋으로 받는다(뒤의 실데이터 시험이 쓴다). 두 폴더가 `.assets/brawler-info-data/` 에 생긴다.
- [ ] **Step 5: 커밋한다.** `feat(skills): 브롤러 정보 스킬이 게임 데이터를 고정해 받는다`

### Task 3: 표와 문장 읽기

**Files:**
- Create: `scripts/tables.py`, `scripts/texts.py`, `scripts/fixtures.py`, `scripts/test_tables.py`, `scripts/test_texts.py`

**Interfaces:**
- Produces:
  - `tables.load(data_dir: Path) -> Tables`; `Tables.table(name: str) -> Table`(없으면 `MissingTable(name)`); `Table.rows: list[Row]`, `Table.row(name: str) -> Row | None`, `Table.columns: list[str]`
  - `Row.name: str`, `Row.table: str`, `Row.index: int`, `Row.values(column: str) -> list[str]`(첫 줄과 이어지는 줄의 칸을 자리 그대로 이은 목록. 가운데 빈 칸은 `""` 로 남고 끝의 빈 칸만 잘린다. 전부 빈 열은 `[]`. 머리글에 없으면 `MissingColumn(table, column)`), `Row.get(column: str, index: int = 0) -> str`(빈 칸과 넘는 순번은 `""`, 머리글에 없으면 `MissingColumn`)
  - `tables.card_id(row) -> int`, `tables.brawler_id(row) -> int`
  - `texts.load(data_dir: Path) -> Texts`; `Texts.get(language: str, tid: str) -> str | None`(`"en"` 은 `texts_patch` 가 `texts` 를 앞선다, `"ko"` 는 `kr`)
  - `texts.parse(raw: str) -> list[dict]`(Segment 목록), `texts.placeholders(raw: str) -> list[str]`
  - `fixtures.write_tables(folder: Path, tables: dict[str, list[dict]], texts: dict[str, dict[str, str]]) -> None`: 시험용 데이터 폴더를 만든다.

- [ ] **Step 1: 실패하는 테스트를 쓴다.**
  - `test_tables.py`: `"이름이 빈 행은 앞 행의 배열 칸을 잇는다"`(`Row.values("Buddies") == ["A", "B"]`), `"둘째 줄(타입 줄)은 행이 아니다"`, `"카드 id 는 23000000 에 행 순번을 더한 값이다"`, `"머리글에 없는 열을 읽으면 MissingColumn 이다"`, `"빈 칸은 빈 문자열이다"`.
  - `test_texts.py`:
    - `parse("Healing gained from spirits is increased by <c00cc00><VALUE1>%</c>.")` == `[{"text": "Healing gained from spirits is increased by "}, {"placeholder": "VALUE1", "emphasis": True}, {"text": "%", "emphasis": True}, {"text": "."}]`
    - `parse("dealing <c00cc00><!card.accessory.skill.damage.scaleToLevel></c> damage")` 의 둘째 토막 == `{"placeholder": "card.accessory.skill.damage.scaletolevel", "emphasis": True}`
    - `"닫히지 않은 색 태그는 글의 끝까지 강조다"`, `"이름 꼴 태그는 적힌 그대로의 빈칸이다"`(`parse("Hi <NAME>!") == [{"text": "Hi "}, {"placeholder": "NAME"}, {"text": "!"}]`), `"이름 꼴이 아닌 꺾쇠는 글로 남는다"`(`parse("a <b c> d") == [{"text": "a <b c> d"}]`), `"글 속의 역슬래시 n 은 줄바꿈 문자다"`, `"영어는 texts_patch 가 앞선다"`, `"없는 TID 는 None 이다"`.
- [ ] **Step 2: 실패를 확인한다.** `python3 -B -m unittest test_tables test_texts` → `ModuleNotFoundError`.
- [ ] **Step 3: 구현한다.** CSV 는 첫 줄이 열 이름, 둘째 줄이 타입이다. 문구 CSV 는 첫 칸이 TID, 둘째 칸이 글이고 앞의 두 줄을 건너뛴다. 빈칸의 표기는 "문서의 모양" 절을 따른다.
- [ ] **Step 4: 통과를 확인한다.** 두 테스트 PASS.
- [ ] **Step 5: 커밋한다.** `feat(skills): 게임 표와 문장을 읽어 토막으로 나눈다`

### Task 4: 화면 기록과 식 풀기

**Files:**
- Create: `references/screens.json`, `references/words.json`, `scripts/evidence.py`, `scripts/expression.py`, `scripts/test_evidence.py`, `scripts/test_expression.py`

**Interfaces:**
- Consumes: Task 3 의 `Tables`, `Row`.
- Produces:
  - `evidence.load_screens(path) -> dict[str, dict]`(id → 기록), `evidence.check(rules: dict, screens: dict) -> list[str]`(규칙이 가리키는 근거 id 가운데 없는 것)
  - `expression.load_words(path) -> Words`
  - `expression.evaluate(expression: str, card: Row, buddy: Row | None, tables: Tables, words: Words) -> Outcome`
  - `Outcome.value: float | int | None`(풀리면 수), `Outcome.basis: "computed" | "unknown"`, `Outcome.words: list[WordUse]`, `Outcome.reason: str | None`. `WordUse = (table: str | None, word: str, type: "root" | "hop" | "alias" | "column" | "conversion", evidence: list[str])`.
  - 규칙이 다 있으면 `value` 가 나온다. 쓰인 낱말 가운데 `type != "column"` 이고 `evidence` 가 빈 것이 하나라도 있으면 `basis == "unknown"` 이다. 그때의 `value` 는 보고서의 계산값으로만 쓴다.

**`screens.json`** 은 기록의 목록이다. `{"id", "date", "gameVersion", "target", "buffy": bool, "part", "value", "note"}`. `target` 은 브롤러나 아이템의 id, `part` 는 `"health"`, `"movementSpeed"`, `"attack.figures.TID_STAT_DAMAGE"`, `"cooldown"`, `"description.VALUE1"`, `"buffy.description.card.value1"` 처럼 문서 안의 자리다. 빈칸의 자리는 접두(`description.`, `buffy.description.`, `buffy.difference.`, `attack.description.`, `super.description.`) 뒤가 통째로 빈칸 표기다. 일반 공격·특수 공격의 자리는 브롤러 id 를 대상으로 적는다. 화면 파일은 리포에 없으므로 경로를 요구하지 않는다(있으면 `"file"`, `"sha256"` 을 더한다). 처음 넣는 기록은 스펙 4.1 의 표다. 모두 `date` 2026-11-28, `gameVersion` 70.648 이다.

| id | target | buffy | part | value |
|---|---|---|---|---|
| gus-health | 16000061 | false | health | 6600 |
| gus-movement-speed | 16000061 | false | movementSpeed | 보통 |
| gus-attack-damage | 16000061 | false | attack.figures.TID_STAT_DAMAGE | 2160 |
| gus-attack-heal | 16000061 | false | attack.figures.TID_STAT_HEAL | 1600 |
| gus-attack-recharge | 16000061 | false | attack.figures.TID_HERO_INFO_ATTACK_SPEED | 보통 |
| gus-attack-range | 16000061 | false | attack.figures.TID_HERO_INFO_ATTACK_RANGE | 초장거리 |
| gus-super-shield | 16000061 | false | super.figures.TID_STAT_SHIELD | 5200 |
| gus-knockback-damage | 23000514 | true | buffy.description.card.accessory.skill.damage.scaletolevel | 520 |
| gus-knockback-cooldown | 23000514 | true | buffy.cooldown | 26 |
| gus-bonanza | 23000511 | true | buffy.description.card.value1 | 50 |
| gus-hypercharge-duration | 23000919 | true | buffy.duration | 7 |
| gus-hypercharge-speed / -damage / -shield | 23000919 | true | speedPercent / damagePercent / shieldPercent | 20 / 5 / 5 |
| ruffs-cover-count | 23000347 | false | description.VALUE1 | 3 |
| ruffs-cover-health | 23000347 | false | description.VALUE2 | 40 |
| ruffs-cover-cooldown | 23000347 | false | cooldown | 16 |
| ruffs-air-superiority | 23000345 | false | description.VALUE1 | 72 |
| ruffs-hypercharge | 23000860 | false | description.VALUE1 | 25 |
| ruffs-hypercharge-speed / -damage / -shield | 23000860 | false | speedPercent / damagePercent / shieldPercent | 20 / 5 / 5 |

**`words.json`** 의 모양과 처음 넣는 규칙(근거가 있는 것은 이 다섯뿐이다):

```json
{
  "roots": [{"word": "card", "row": "card", "evidence": ["gus-knockback-damage", "gus-bonanza"]}],
  "hops": [{"table": "cards", "word": "accessory", "column": "Skill", "to": "accessories", "evidence": ["gus-knockback-damage"]},
           {"table": "accessories", "word": "skill", "column": "Skill", "to": "skills", "evidence": ["gus-knockback-damage"]}],
  "aliases": [{"table": "cards", "word": "value1", "column": "Value", "evidence": ["gus-bonanza"]}],
  "conversions": [{"word": "scaletolevel", "operation": "level", "evidence": ["gus-knockback-damage"]}]
}
```

- 뿌리의 `row` 는 `"card"`, `"buddy"`, `"named"` 가운데 하나다. `named` 는 `areaeffect[행 이름]` 처럼 낱말 뒤에 행 이름을 직접 적은 뿌리이고 `{"word": "areaeffect", "row": "named", "to": "area_effects_logic", "evidence": []}` 로 적는다.
- 건너감은 지금 행의 `column` 값을 이름으로 `to` 표의 행을 찾는다. `word[2]` 는 그 칸의 셋째 값이다(0부터).
- 변환의 `operation` 은 `"level"`(×2), `"divide"`·`"multiply"`(`"by"` 와 함께), `"absolute"`, `"negate"` 다.
- 낱말은 대소문자를 가리지 않는다. 규칙은 소문자로 적는다.

- [ ] **Step 1: 실패하는 테스트를 쓴다.** `fixtures.write_tables` 로 작은 표를 만든다(카드 `C1`: `Skill=A1`, `Value=50`; 액세서리 `A1`: `Skill=S1`, `Cooldown=320`; 스킬 `S1`: `Damage=260`).
  - `"근거가 있는 낱말만으로 풀리면 computed 다"`: `card.accessory.skill.damage.scaleToLevel` → `value == 520`, `basis == "computed"`.
  - `"지금 표의 수 열과 이름이 같은 낱말은 규칙 없이 읽는다"`: `card.value` → 50, 그 낱말의 `type == "column"`.
  - `"다른 표의 열과 이름이 같을 뿐이면 읽지 않는다"`: `card.damage` → `value is None`, `basis == "unknown"`(`Damage` 는 skills 의 열이다).
  - `"근거 없는 규칙이 끼면 값은 나오되 unknown 이다"`: 근거가 빈 변환 `ticksasseconds`(divide 20)를 더한 규칙으로 `card.accessory.cooldown.ticksasseconds` → `value == 16`, `basis == "unknown"`.
  - `"규칙이 없는 낱말은 값 없이 unknown 이고 이유에 그 낱말이 적힌다"`.
  - `"가리키는 행이 없거나 칸이 비었거나 수가 아니면 값 없이 unknown 이다"`(예외를 던지지 않는다).
  - `"열이 표에 통째로 없으면 MissingColumn 이 올라온다"`: 규칙의 `column` 이 머리글에 없을 때다.
  - `"buddy 뿌리는 버피 행에서 출발하고, 버피 행이 없으면 unknown 이다"`.
  - `test_evidence.py`: `"규칙이 가리키는 근거가 화면 기록에 없으면 그 id 를 돌려준다"`, `"커밋된 words.json 의 근거는 모두 screens.json 에 있다"`.
- [ ] **Step 2: 실패를 확인한다.** `python3 -B -m unittest test_expression test_evidence` → `ModuleNotFoundError`.
- [ ] **Step 3: 구현한다.** 낱말을 왼쪽부터 본다. 지금 행에서 (건너감 규칙) → (다른 이름 규칙) → (지금 표의 열 이름과 같고 칸의 값이 수) 순으로 찾고, 값이 나온 뒤의 낱말은 변환 규칙에서만 찾는다.
- [ ] **Step 4: 통과를 확인한다.** 두 테스트 PASS.
- [ ] **Step 5: 커밋한다.** `feat(skills): 화면 기록을 근거로 삼아 식 빈칸을 푼다`

### Task 5: 수치

**Files:**
- Create: `references/figures.json`, `scripts/figures.py`, `scripts/test_figures.py`

**Interfaces:**
- Consumes: `Tables`, `Texts`, `evidence.load_screens`.
- Produces: `figures.load(path) -> FigureRules`; `figures.health(brawler: Row, rules) -> Value`; `figures.movement_speed(brawler, tables, texts, rules) -> Value`; `figures.skill_figures(card: Row, tables, texts, rules) -> list[tuple[dict, Value]]`(줄 이름의 언어별 글과 값); `figures.cooldown(card: Row, buddy: Row | None, tables, rules) -> Value`; `figures.hyper_charge(brawler: Row, buddy: Row | None, rules) -> dict[str, Value]`.
  `Value = (value, basis: "computed" | "unknown", rule: str | None)`. 문서에는 `basis == "computed"` 인 값만 들어가고 나머지는 null 이다.

**규칙의 모양.** `figures.json` 의 규칙마다 `"evidence": {"base": [id…], "buffy": [id…]}` 가 있다. 값은 **그 상태의 근거가 있을 때만** computed 다(스펙 4.1: 상태마다 읽는 행이 다른 값은 다른 상태의 근거로 쓰지 않는다). 처음 넣는 규칙:

| 규칙 | 읽는 자리 | 바꾸기 | 근거(base / buffy) |
|---|---|---|---|
| `health` | `characters.Hitpoints` | ×2 | gus-health / (없음) |
| `figure:attack:TID_STAT_DAMAGE` | 일반 공격 카드의 `Skill` → `skills.Damage`. 한 발이고 연사 구간이 없고 공격 방식과 퍼센트 피해가 따로 없는 스킬에만 computed 다(`NumBulletsInOneAttack == 1`, `ActiveTime < 2 × MsBetweenAttacks`, `AttackPattern` 과 `PercentDamage` 가 빈 칸). 아니면 값은 내되 unknown | ×2 | gus-attack-damage |
| `figure:super:TID_STAT_DAMAGE`, `figure:attack:TID_STAT_SHIELD` | 위·아래와 같은 자리 | ×2 | (없음. 값은 내되 unknown) |
| `figure:super:TID_STAT_SHIELD` | 특수 공격 카드의 `Skill` → `skills.Projectiles` → `projectiles_logic.ConsumableShield` | ×2 | gus-super-shield |
| `cooldown:accessory` | 가젯 카드의 `Skill` → `accessories.Cooldown` | ÷20 | ruffs-cover-cooldown / (없음) |
| `cooldown:skill` | 액세서리의 `Skill` → `skills.BonusSkillCooldown` | ÷1000 | (없음) / gus-knockback-cooldown |
| `speedPercent`, `damagePercent`, `shieldPercent` | `characters.OverchargeSpeedPercent` 등 | 그대로 | ruffs-hypercharge-* / gus-hypercharge-* |
| `class:movementSpeed` | `characters.Speed`, `client_globals.MOVEMENT_SPEED_CLASSES` | 단계 낱말 | 단계 2 의 baseline: gus-movement-speed |
| `class:recharge` | 일반 공격 스킬의 `RechargeTime`, `RELOAD_SPEED_CLASSES` | 단계 낱말 | 단계 2 의 baseline: gus-attack-recharge |
| `class:castingRange` | 일반 공격 스킬의 `CastingRange`, `RANGE_CLASSES` | 단계 낱말 | 단계 3 의 between: gus-attack-range |

- 수치 줄은 카드의 `PowerNumberTID`~`PowerNumber4TID` 로 정해진다. 줄 이름은 그 TID 의 언어별 글이다. 규칙이 없는 TID 의 줄은 이름만 싣고 값은 null 이다.
- 일반 공격의 수치 줄 뒤에 재장전 속도(`TID_HERO_INFO_ATTACK_SPEED`)와 사정거리(`TID_HERO_INFO_ATTACK_RANGE`) 줄을 붙인다. 이동 속도의 줄 이름은 화면이 정한다(문서에는 값만 있다).
- 단계는 기준값 배열에서 "값이 넘어선 기준의 수"다. 이동 속도와 사정거리는 값보다 작은 기준의 수, 재장전은 값보다 큰 기준의 수다(거스: 750 → 2, 1500 → 2, 28 → 3). 낱말은 `TID_HERO_INFO_SPEED_{n}`(이동 속도·재장전), `TID_HERO_INFO_RANGE_{n}`(사정거리)의 언어별 글이다. **근거는 (단계, 자리)마다 따로다.** 자리는 `baseline`(값이 기준 가운데 하나와 똑같다)과 `between`(기준 사이나 바깥이다) 둘이다. `figures.json` 의 모양은 `"classes": {"2": {"baseline": {"evidence": {…}}, "between": {"evidence": {…}}}}` 다. 기준은 구간의 경계라기보다 대표값이라(이동 속도는 111명 가운데 108명이 기준과 똑같다), 화면이 확인한 것은 "750 과 같은 값 → 보통", "1500 과 같은 값 → 보통", "27 과 30 사이 → 초장거리" 셋뿐이다. 근거가 없는 (단계, 자리)에 드는 값은 unknown 이다.
- 수치 판독기가 읽은 값이 0 이하이면 빈 칸과 같이 다룬다(문서에 들어가지 않는다). 코스모의 일반 공격은 `skills.Damage` 가 0 이고 피해가 다른 곳에 있다.
- 버피가 적용된 재사용 대기는 버피 행의 `Accessory` 가 가리키는 액세서리에서 같은 두 규칙으로 읽는다.
- 하이퍼차지의 `duration` 을 읽는 규칙은 없다(스펙 4.3). unknown 이다.
- 수치 줄의 규칙은 (카드 종류, 줄 이름)마다 따로다. 거스의 일반 공격 화면은 특수 공격 카드의 피해량을 받쳐 주지 않는다(스펙 5.3: 값을 읽는 자리가 다르면 따로 확인한다). 70.648 에서 등록된 브롤러 111명 가운데 일반 공격 피해량이 computed 인 것은 39명이다.
- `client_globals` 에 기준 행(`MOVEMENT_SPEED_CLASSES` 등)이 없으면 `tables.MissingRow("client_globals", 행 이름)` 으로 멈춘다.
- 피해량 규칙을 한 발짜리 스킬로 좁힌 까닭: 근거인 거스가 한 발이고, 게임에 `<AMMO> x <DAMAGE>` 로 적는 형식(`TID_HERO_INFO_ATTACK_DAMAGE_MULTIPLIER`)이 따로 있다. 70.648 에서 켜진 브롤러의 일반 공격은 한 발이 84, 빈칸이 11, 여러 발이 26이다. 여러 발과 빈칸은 화면을 볼 때까지 unknown 이다.

- [ ] **Step 1: 실패하는 테스트를 쓴다.** 작은 표로 쓴다.
  - `"체력은 Hitpoints 의 두 배다"`(3300 → 6600, computed).
  - `"상태의 근거가 없으면 같은 규칙이라도 unknown 이다"`: `cooldown:skill` 은 버피 상태에서 26(computed), 기본 상태에서는 값 26 에 unknown.
  - `"액세서리에 Cooldown 이 있으면 20으로 나눈 초다"`(320 → 16).
  - `"수치 줄은 PowerNumberTID 의 순서대로 나오고 규칙이 없는 줄은 값이 unknown 이다"`, `"한 번에 여러 발을 쏘는 스킬의 피해량은 unknown 이다"`(`NumBulletsInOneAttack` 3).
  - `"단계의 근거가 없는 브롤러의 이동 속도는 unknown 이다"`(Speed 800 → 단계 3, 근거 없음), `"근거가 있는 단계는 언어별 낱말이다"`(750 → `{"ko": "보통", "en": "NORMAL"}`).
  - `"재장전은 값보다 큰 기준의 수가 단계다"`(1500, 기준 2200·2000·1500·1400·1000 → 2).
  - `"기준 배열이 없으면 MissingColumn 이나 MissingTable 이 올라온다"`.
- [ ] **Step 2: 실패를 확인한다.** `python3 -B -m unittest test_figures` → `ModuleNotFoundError`.
- [ ] **Step 3: 구현한다.** 위 표를 `figures.json` 에 옮긴다. 읽는 자리는 코드에 두고(규칙 id 로 고른다) 근거는 파일에 둔다.
- [ ] **Step 4: 통과를 확인한다.** PASS. `test_evidence` 의 `"커밋된 규칙 파일의 근거는 모두 screens.json 에 있다"` 가 `figures.json` 도 보게 고친다.
- [ ] **Step 5: 커밋한다.** `feat(skills): 체력·수치 줄·단계 낱말·재사용 대기를 상태별 근거로 채운다`

### Task 6: `<VALUE>` 의 뜻과 수동 값

**Files:**
- Create: `references/meanings.json`, `references/manual-values.json`, `scripts/binding.py`, `scripts/test_binding.py`

**Interfaces:**
- Consumes: `expression.evaluate`, `Tables`, `Texts`, `environment.data_dir`.
- Produces:
  - `binding.template(texts: Texts, tid: str) -> str | None`: 영어 원문 문장 그대로(태그와 빈칸 포함).
  - `binding.linked_rows(card: Row, tables: Tables) -> list[Row]`: 카드 행과, 그 행의 칸 값을 이름으로 가진 `accessories`·`skills`·`projectiles_logic`·`area_effects_logic`·`status_effects_logic`·`traits`·`buddies`·`items_logic`·`components_logic` 의 행을 한 걸음씩 따라간 것 전부. `characters` 의 행은 넣지 않는다. 칸의 값이 `;` 로 이어진 이름 목록이면 나눠서 본다.
  - `binding.load_meanings(path) -> list[dict]`, `binding.load_manual_values(path) -> list[dict]`: 읽으면서 근거의 꼴을 본다. 뜻 줄의 `evidence` 가 비었거나, 수동 값의 `evidence` 가 비었는데 `source` 도 없으면 `ValueError` 다. 문서를 만드는 쪽은 두 파일을 이 함수로만 읽는다.
  - `binding.resolve_meaning(entry: dict, card: Row, buddy: Row | None, tables, texts, words) -> Resolved`
  - `binding.resolve_manual(entry: dict, tables, texts, entry_tables: Tables | None, entry_texts: Texts | None) -> Resolved`
  - `Resolved = (value, basis: "seen" | "computed" | "unknown", unbound: str | None, changes: list[str])`. `unbound` 는 풀린 이유, `changes` 는 `"accessories[Ruffs_Cover].Cooldown 320 → 340"` 꼴이다(없어지거나 생긴 행은 `"accessories[이름] 없어짐"`·`"생김"`).

**파일의 모양.**
- `meanings.json`: `[{"target": 23000345, "buffy": false, "placeholder": "VALUE1", "expression": "card.value", "template": "<영어 원문>", "gameVersion": "70.648", "value": 72, "evidence": ["ruffs-air-superiority"]}]`. 처음 넣는 줄은 넷이다: 23000345 `VALUE1` = `card.value`(72), 23000860 `VALUE1` = `card.value`(25), 23000347 `VALUE1` = `card.accessory.customvalue1`(3), 23000347 `VALUE2` = `card.accessory.customvalue4`(40). `template` 은 70.648 의 영어 원문을 그대로 넣는다.
- `manual-values.json`: `[{"target", "buffy", "part", "value", "gameVersion", "template", "column": "표.열" | null, "evidence": [화면 기록 id…], "source": {"description", "date"}}]`. `evidence` 는 다른 규칙 파일과 같이 `screens.json` 의 id 목록이다. 화면이 아닌 출처(공식 글 등)는 `source` 에 적고, 그때는 `evidence` 가 비어도 된다. `part` 는 `screens.json` 과 같은 자리 표기다. 처음 넣는 줄은 둘이다: 23000919 버피 `buffy.duration` 7(`column: null`, 근거 `gus-hypercharge-duration`), 16000061 `attack.figures.TID_STAT_HEAL` 1600(`column: "items_logic.Value"`, 근거 `gus-attack-heal`). 브롤러가 대상인 줄의 `template` 은 null 이고 원본은 그 브롤러의 일반 공격·특수 공격 카드에서 이어진 행이다.

**규칙 (스펙 5.3, 5.4).**
- 뜻 줄: 지금의 영어 원문이 `template` 과 다르면 풀린다. 같으면 식을 풀어 그 값을 쓴다. 값이 적어 둔 `value` 와 같으면 `seen`, 다르면 `computed` 이고 `changes` 에 전 → 후를 적는다(스펙 2.1 의 11). 식에 근거 없는 낱말이 있으면 unknown 이다. 뜻 줄의 식이 화면과 맞아도 그 낱말의 근거로 치지 않는다.
- 수동 값: (1) `template` 이 다르면 풀린다. (2) `column` 이 있으면 그 칸의 값이 적을 때의 버전과 다를 때 풀린다. (3) `column` 이 없으면 `linked_rows` 의 어느 칸이든 적을 때의 버전과 다를 때 풀린다. 더해지거나 없어진 열은 그 행에 값이 있었거나 생겼을 때만 다른 것이다. (4) 적을 때의 버전의 데이터가 없으면(`entry_tables is None`) 풀린다. 적을 때의 버전이 지금 버전과 같으면 견주지 않고 쓴다. 풀리지 않은 값은 `seen` 이다.

- [ ] **Step 1: 실패하는 테스트를 쓴다.** 작은 표 둘(전·후)로 쓴다.
  - `"틀이 같고 식의 값이 그대로면 seen 이다"`, `"틀이 같고 식의 값이 바뀌면 새 값이 computed 로 나오고 전 → 후가 적힌다"`(72 → 75), `"틀이 다르면 뜻 줄을 쓰지 않는다"`, `"뜻 줄의 식에 근거 없는 낱말이 있으면 unknown 이다"`.
  - `"이어진 행이 그대로면 수동 값을 쓴다"`, `"이어진 행의 칸 하나가 바뀌면 풀리고 그 열과 전·후 값이 적힌다"`, `"브롤러 행만 바뀌면 풀리지 않는다"`, `"빈 채로 더해진 열은 다른 것으로 치지 않는다"`, `"읽는 열을 적은 값은 그 칸이 바뀔 때만 풀린다"`, `"적을 때의 데이터가 없으면 풀리고 이유가 적힌다"`.
- [ ] **Step 2: 실패를 확인한다.** `python3 -B -m unittest test_binding` → `ModuleNotFoundError`.
- [ ] **Step 3: 구현한다.**
- [ ] **Step 4: 통과를 확인한다.** PASS. `test_evidence` 가 `meanings.json` 의 근거도 보게 고친다.
- [ ] **Step 5: 커밋한다.** `feat(skills): VALUE 빈칸의 뜻과 수동 값을 문장의 틀과 원본에 묶는다`

### Task 7: 등록된 대상 읽기

**Files:**
- Create: `scripts/registered.py`, `scripts/test_registered.py`

**Interfaces:**
- Produces: `registered.load(fetch=fetch_json) -> list[Registered]`, `Registered = (brawler_id: int, name: dict, gadget_ids: list[int], star_power_ids: list[int], hyper_charge_id: int | None, buffy_types: set[str], item_names: dict[int, dict])`. `buffy_types` 의 값은 `"GADGET"`, `"STAR_POWER"`, `"HYPER_CHARGE"` 다. 실패는 `RegisteredUnavailable(reason)` 이다.

- [ ] **Step 1: 실패하는 테스트를 쓴다.** 대역 응답은 실제 모양을 따른다: `GET /v1/brawlers` → `{"content": [{"id": 16000061, "name": {"en": "GUS", "ko": "거스"}}]}`, `GET /v1/brawlers/16000061` → `{"brawler": {…}, "items": {"gadgets": [{"id": 23000513, "name": {…}}], "starPowers": [...], "gears": [...], "hyperCharge": {"id": 23000919, …} | null, "buffies": {"gadget": {"type": "GADGET"}, "starPower": {…}, "hyperCharge": {…}}}}`.
  - `"브롤러마다 아이템 id 와 버피 유형을 읽는다"`, `"buffies 가 없거나 null 이면 버피 유형이 비어 있다"`, `"hyperCharge 가 null 이면 None 이다"`, `"응답이 실패하거나 content 가 목록이 아니면 RegisteredUnavailable 이다"`, `"브롤러 하나의 상세가 실패해도 RegisteredUnavailable 이다"`.
- [ ] **Step 2: 실패를 확인한다.** → `ModuleNotFoundError`.
- [ ] **Step 3: 구현한다.** 기본 주소는 상수 `OWN_API = "https://api.imstargg.com"` 이다. `asset-collect/scripts/asset.py` 의 `registered` 와 같은 주소를 읽지만 코드는 따로 둔다.
- [ ] **Step 4: 통과를 확인한다.** PASS.
- [ ] **Step 5: 커밋한다.** `feat(skills): 등록된 브롤러와 아이템, 버피 유형을 공개 API 에서 읽는다`

### Task 8: 문서 만들기와 검사

**Files:**
- Create: `scripts/document.py`, `scripts/validation.py`, `scripts/test_document.py`, `scripts/test_validation.py`
- Modify: `scripts/texts.py`(`expressions(raw)`: 문장의 식 빈칸 표기 집합)

**Interfaces:**
- Consumes: Task 3~7 의 것 전부.
- Produces:
  - `document.build(registered: Registered, source: Source) -> tuple[dict | None, list[Note]]`. `Source` 는 `tables`, `texts`, `words`, `figure_rules`, `meanings`, `manual_values`, `screens`, `game_version`, `entry_data: Callable[[str], tuple[Tables, Texts] | None]` 를 묶은 것이다. `Note = (type: str, target: int, part: str, detail: dict)` 는 보고서의 재료다.
  - `validation.validate(document: dict) -> list[str]`: "문서의 모양" 절에 어긋난 점의 목록. 빈 목록이면 맞는 문서다. `document.py` 는 만드는 일만 하고, 모양 검사는 `validation.py` 에 있다.

**찾는 길 (70.648 에서 확인한 것).**
- 브롤러 행: `characters` 에서 id 로 찾는다. 설명은 `TID` + `_DESC`.
- 그 브롤러의 카드: `cards.Target` 이 브롤러 행의 이름인 행. `MetaType` 2 가 일반 공격, 3 이 특수 공격, 4 스타파워, 5 가젯, 6 하이퍼차지다. 이름은 `TID`, 설명은 `TID` + `_DESC`.
- 버피: 카드의 `Buddies` 가 가리키는 `buddies` 행의 `DescriptionTID`(전체 문장), `DifferenceTID`(달라진 점). 그 유형이 `buffy_types` 에 있을 때만 싣는다(스타파워 → `STAR_POWER`, 가젯 → `GADGET`, 하이퍼차지 → `HYPER_CHARGE`).
- 아이템은 등록된 id 의 순서로 싣는다. 카드 id 가 등록된 id 와 같은 행을 쓴다.

**빈칸을 채우는 순서.** 식 빈칸은 `expression.evaluate`(computed 만 넣는다). `VALUE` 빈칸과 이름 꼴의 다른 빈칸(`time`, `DAMAGE`)은 뜻 줄 → 수동 값 순으로 찾고 없으면 null 이다. 뜻 줄의 대상은 그 문장이 달린 카드의 id 다(일반 공격·특수 공격 문장도 그 카드의 id). 수치는 수동 값이 있으면 그것이 앞서고(풀리지 않았을 때), 없으면 `figures` 의 computed 값이다. 수동 값이 가리키는 수치 줄이 카드에 없는 줄이면(거스의 치유량) 카드의 수치 줄 바로 뒤, 재장전 속도·사정거리 줄 앞에 더한다. 줄 이름은 그 TID 의 글이다.

**Note 의 종류.** `Note = (type, target, part, detail)` 에서 `target` 은 브롤러나 아이템의 id, `part` 는 문서 안의 자리다. 보고서가 이것으로 만들어진다.

| type | 언제 | detail |
|---|---|---|
| `basis` | 빈칸과 수치 하나마다 하나씩(문서에 들어갔든 아니든) | `of`(`"placeholder"`·`"figure"`), `type`(`"brawler"`·`"attack"`·`"super"`·`"gadget"`·`"starPower"`·`"hyperCharge"`·`"buffy"`), `basis`, `rule`(수치 규칙 id 나 None), `class`·`position`(단계 규칙이면 단계 번호와 자리), `words`(식에서 온 값이면 쓴 낱말: 표·낱말·종류·근거 여부), `computed`(문서에 넣지 않은 계산값) |
| `unknownPlaceholder` | 빈칸의 값이 null 일 때 | `expression`(식이면), `computed`(계산값이나 None), `words`(쓴 낱말마다 `table`·`word`·`type`·근거가 있는지) |
| `columnWord` | 문서에 들어간 식이 화면 없이 쓴 열 이름 낱말마다 | `table`, `word` |
| `meaning` | 뜻 줄을 본 빈칸마다, 그리고 쓰이지 않은 뜻 줄마다 | `entry`(목록의 순번), `status`(`"seen"`·`"changed"`·`"unbound"`·`"unknown"`), `before`·`after`, `unbound`(이유), `expressions`(빈칸이 식으로 옮겨진 문장이면 식마다 `expression`·`computed`·`basis`) |
| `manualValue` | 수동 값을 본 자리마다, 그리고 쓰이지 않은 수동 값마다 | `entry`, `status`(`"used"`·`"unbound"`), `unbound`(이유), `changes`, `redundant`(규칙이 같은 값을 computed 로 냈는지), `expressions` |
| `valuePair` | 기본 문장의 `VALUE`·이름 꼴 빈칸과 같은 순번에 버피 전체 문장의 식 빈칸이 있고, 그 앞의 영어 글이 같을 때 | `placeholder`, `expression`, `computed` |
| `renamedItem` | 등록된 영어 이름과 게임 데이터의 영어 이름이 대소문자를 무시하고 다를 때 | `registered`, `game` |
| `placeholderMismatch` | 한 문장의 언어 사이에 빈칸의 구성이 다를 때 | 언어별 빈칸 목록 |
| `unknownTag` | 글 토막에 꺾쇠 태그(`<…>`)가 남았을 때 | `language`, `text` |
| `missingBrawler`, `missingItem`, `missingSkill`, `missingBuffy`, `missingSentence` | 게임 데이터에 없을 때 | 무엇이 없는지 |
| `screenMismatch`, `screenUnfilled`, `screenStale` | 화면 기록과 견줄 때 | `screen`(기록 id), `seen`, `document` |

- **쓰이지 않은 뜻 줄과 수동 값.** 대상이 이 브롤러의 id, 등록된 아이템 id, 일반 공격·특수 공격 카드 id 인 줄 가운데 채우는 동안 한 번도 쓰이지 않은 줄마다 status `"unbound"` 의 Note 를 남긴다. 이유는 대상이 게임 데이터에 없다, 틀이 달라졌다, 문장에 그 빈칸이 없다, 문서에 그 자리가 없다, 그 자리를 뜻 줄이 채웠다 가운데 하나다.
- **화면 기록과 견주기.** 기록의 자리에 있는 문서의 값이 기록과 같으면 Note 가 없다. 문서의 값이 null 이거나 그 자리가 없으면 `screenUnfilled`. 값이 다르고 기록의 `gameVersion` 이 지금과 같으면 `screenMismatch`, 다르면 `screenStale`. 단계 낱말의 기록은 문서의 `ko` 낱말과 견준다.
- 가젯의 `cooldown`, 하이퍼차지의 `duration` 과 세 퍼센트도 수동 값이 앞선다(풀리지 않았을 때). 하이퍼차지의 세 퍼센트는 기본 상태로 읽는다. `buffy.difference` 와 브롤러 설명은 뜻 줄을 보지 않는다.
- 일반 공격·특수 공격 카드가 없으면 `attack`·`super` 는 null 이고 `missingSkill` 이 남는다. 버피 유형이 등록됐는데 버피 행이 없으면 `buffy` 를 빼고 `missingBuffy` 를 남긴다.

- [ ] **Step 1: 실패하는 테스트를 쓴다.** 작은 표로 쓴다.
  - `"겉의 네 키가 있고 validate 가 빈 목록을 돌려준다"`.
  - `"빈칸은 언어가 달라도 같은 표기의 값 하나를 본다"`: 한국어와 영어의 빈칸 순서가 달라도 `values` 의 열쇠는 하나씩이다.
  - `"한 언어의 문장에만 있는 빈칸도 values 에 있고 Note 가 남는다"`(type `"placeholderMismatch"`).
  - `"근거 없는 낱말이 든 식의 값은 null 이고 계산값이 Note 에 남는다"`(type `"unknownPlaceholder"`, detail 에 `expression`, `computed`, `words`).
  - `"버피 유형이 등록되지 않은 아이템에는 buffy 가 없다"`, `"기본 문장의 값과 버피 문장의 값은 따로 담긴다"`.
  - `"등록됐지만 게임 데이터에 없는 아이템은 빠지고 Note 가 남는다"`(type `"missingItem"`), `"브롤러 행이 없으면 문서가 None 이고 Note 가 남는다"`(type `"missingBrawler"`).
  - `"모르는 태그가 글로 남은 문장은 Note 가 남는다"`(type `"unknownTag"`).
  - `"한국어 문장이 없으면 segments 에 ko 가 없고 Note 가 남는다"`, `"영어 문장도 없으면 그 항목의 description 은 빈 segments 다"`.
  - `"화면 기록과 같은 버전인데 문서의 값이 다르면 Note 가 남는다"`(type `"screenMismatch"`), `"화면 기록이 있는데 문서의 그 자리가 null 이면 어긋난 것이 아니라 채울 것으로 남는다"`(type `"screenUnfilled"`), `"화면 기록의 버전이 데이터보다 옛것이면 다시 볼 것으로 남는다"`(type `"screenStale"`).
  - `validate`: `"겉의 키가 없으면 지적한다"`, `"토막에 text 와 placeholder 가 함께 있으면 지적한다"`, `"segments 의 빈칸이 values 에 없으면 지적한다"`, `"값이 수도 null 도 아니면 지적한다"`.
- [ ] **Step 2: 실패를 확인한다.** → `ModuleNotFoundError`.
- [ ] **Step 3: 구현한다.**
- [ ] **Step 4: 통과를 확인한다.** PASS.
- [ ] **Step 5: 커밋한다.** `feat(skills): 등록된 브롤러의 정보 문서를 만들고 모양을 검사한다`

### Task 9: 보고서와 수집 명령

**Files:**
- Create: `scripts/report.py`, `scripts/collect.py`, `scripts/test_report.py`, `scripts/test_collect.py`

**Interfaces:**
- Consumes: `document.build`, `validation.validate`, `registered.load`, `environment`, `evidence.check`, `binding.load_meanings`·`load_manual_values`, Task 8 의 Note 의 종류.
- Produces: `report.build(notes: list[Note], documents: list[dict], source: Source, registered: list[Registered]) -> dict`(`registered` 는 `--brawler` 로 좁히기 전의 전체 목록이다), `report.markdown(report: dict) -> str`, `collect.run(version, commit, out, brawler_ids=None, fetch=…) -> int`.

**보고서의 키 (스펙 5.5).** `gameVersion`, `scope`(등록된 브롤러 수와 만든 문서 수. 좁혀서 돌린 보고서를 전체로 읽지 않게 한다), `counts`(종류마다 — 브롤러·일반 공격·특수 공격·가젯·스타파워·하이퍼차지·버피 — 빈칸과 수치의 `seen`/`computed`/`unknown` 수), `wordsWithoutEvidence`(낱말 규칙마다 풀어 줄 빈칸 수와 계산값의 예 셋), `screensToTake`(화면 한 장으로 가장 많이 풀리는 아이템 열 개: 아이템 id, 이름, 버피 여부, 새로 근거를 얻을 낱말, 풀릴 빈칸 수), `columnWords`(화면 없이 쓴 낱말마다 표·열·쓰인 수), `unknownPlaceholders`, `valuePairs`(기본 문장의 `VALUE` 와 같은 자리의 버피 식, 계산값), `meanings`(값이 달라진 뜻 줄의 전 → 후, 풀린 뜻 줄), `manualValues`(쓴 것, 풀린 것과 바뀐 열, 규칙이 같은 값을 내 필요 없어진 것, 전체를 돌렸을 때 어느 브롤러에도 쓰이지 않은 줄. 뜻 줄도 같다), `screens`(계산값과 맞아 근거가 될 수 있는 후보, 어긋난 것, 아직 채워지지 않은 것, 다시 볼 것, 전체를 돌렸을 때 대상이 어느 문서에도 없어 견주지 않은 것. 후보와 채워지지 않은 것에는 기록의 게임 버전을 싣는다), `figureRules`(수치 규칙마다 값을 채운 브롤러 수), `placeholderMismatches`, `renamedItems`(같은 id 인데 게임 데이터의 이름이 등록된 이름과 다른 것), `missing`(게임 데이터에 없는 브롤러·아이템, 문장을 찾지 못한 항목), `unregisteredRows`(`characters` 에서 `Type` 이 `Hero` 이고 켜져 있는데 등록된 브롤러가 아닌 행. 변신한 모습과 출시 전 브롤러가 여기에 나온다. 문서는 기본 모습만 담는다), `unknownTags`, `columnsUnbindingMany`(수동 값을 다섯 넘게 푼 열), `invalidDocuments`(모양 검사가 지적한 문서와 그 문제), `names`(등록된 id → 이름. 보고서 글이 대상에 이름을 붙이는 데 쓴다).

**보고서 글(`report.md`).** 사람이 읽는 요약이다. 먼저 봐야 할 것이 위에 온다: 어긋난 화면, 견주지 않은 화면 기록, 모양이 틀린 문서, 풀린 뜻 줄·수동 값, 게임 데이터에 없는 것. 그다음 등급별 수, 찍을 화면, 나머지다. 모르는 빈칸은 한 줄씩 싣지 않고 꼴마다의 수와 식 빈칸을 막는 이유마다의 수(많은 순 스무 줄)로 싣는다. 다른 표는 쉰 줄까지 싣고 나머지 수를 적는다. 대상은 id 뒤에 등록된 이름을 붙인다. 전체 목록은 `report.json` 에 있다.

**명령.** `python3 collect.py --version 70.648 --commit <40자> [--brawler <id> …] [--out DIR]`
- 결과물: `{out}/documents/{brawlStarsId}.json`, `{out}/report.json`, `{out}/report.md`, `{out}/manifest.json`(`{"gameVersion", "commit", "documents": [{"brawlStarsId", "file", "sha256"}]}`). `--out` 이 없으면 `environment.out_dir("{오늘 날짜}-{version}")` 이다.
- `--brawler` 에 등록되지 않은 id 를 주면 2 로 끝난다. 수동 값을 적을 때의 데이터는 같은 버전의 데이터 폴더에서 찾고(지금 커밋의 것이 먼저다), 없으면 그 수동 값은 풀린다.
- 종료 코드: 0 성공, 1 문서를 쓰지 않음(같은 버전의 화면 기록과 다른 값이 문서에 있다, `validate` 가 지적한 문서가 있다. 화면 기록의 자리가 null 인 것은 어긋난 것이 아니므로 0 이다), 2 실행할 수 없음(데이터 폴더 없음, `MissingTable`·`MissingColumn`·`MissingRow`, `RegisteredUnavailable`, 규칙 파일을 읽는 함수의 `ValueError`, 규칙 파일과 화면 기록의 다른 오류(빠진 키, 틀린 꼴, 겹친 낱말 규칙, `buffy` 표시가 `part` 의 `buffy.` 접두와 어긋난 화면 기록, 파일 없음), 규칙 파일의 근거 id 가 `screens.json` 에 없음, 근거 화면의 상태(기본·버피)가 근거를 적은 자리와 다름, 근거 화면의 자리가 그 규칙을 쓴 자리가 아님, 전체를 돌렸는데 근거 화면의 대상이 어느 문서에도 없음. 근거 id 와 상태, 뜻 줄·수동 값의 자리는 문서를 만들기 전에 보고, 낱말 규칙과 수치 규칙이 인용한 화면이 그 규칙을 쓴 자리인지는 문서를 만든 뒤 `basis` Note 로 본다). 2 로 끝나면 아무것도 쓰지 않는다. 이미 있는 결과 폴더는 건드리지 않는다. 0 과 1 은 쓸 것을 모두 만든 뒤에 앞선 실행의 결과물을 지우고 쓴다. 1 과 2 는 이유를 표준 오류에 한 줄씩 적고 스택 트레이스를 내지 않는다.
- 표준 출력은 결과 폴더의 경로와 등급별 수다.

- [ ] **Step 1: 실패하는 테스트를 쓴다.**
  - `test_report.py`: Note 몇 개로 위 키가 채워지는지 본다. `"화면 한 장으로 풀리는 수가 많은 아이템이 앞에 온다"`, `"수동 값과 규칙의 값이 같으면 필요 없어진 것으로 나온다"`, `"VALUE 가 식으로 바뀐 아이템은 적어 둔 값과 새 계산값이 나란히 나온다"`.
  - `test_collect.py`: 작은 데이터 폴더와 대역 `fetch` 로 쓴다. `"문서와 보고서와 manifest 가 폴더에 남는다"`, `"--brawler 를 주면 그 브롤러만 만든다"`, `"읽는 열이 없으면 2 로 끝나고 폴더를 남기지 않는다"`, `"공개 API 가 실패하면 2 로 끝나고 문서를 만들지 않는다"`, `"화면 기록과 어긋나면 1 로 끝나고 documents 폴더를 남기지 않는다"`(보고서는 남긴다), `"데이터 폴더가 없으면 2 로 끝나고 받는 명령을 알려 준다"`.
- [ ] **Step 2: 실패를 확인한다.** → `ModuleNotFoundError`.
- [ ] **Step 3: 구현한다.**
- [ ] **Step 4: 통과를 확인한다.** 전체 테스트 PASS.
- [ ] **Step 5: 커밋한다.** `feat(skills): 수집 명령이 문서와 보고서를 내고 어긋나면 멈춘다`

### Task 10: 실데이터 시험, 후보 규칙, 예시 문서, 스킬 안내

**Files:**
- Create: `scripts/test_live_data.py`, `references/examples/16000061.json`, `references/examples/16000044.json`, `.agents/skills/brawler-info`(심볼릭 링크)
- Modify: `SKILL.md`, `references/words.json`

**Interfaces:**
- Produces: 예시 문서 둘. 둘째 계획이 화면과 도구의 시험 자료로 쓴다.

- [ ] **Step 1: 실데이터 테스트를 쓴다.** `test_live_data.py` 는 `environment.data_dir` 의 70.648·69.230 폴더를 읽는다. 없으면 실패한다. 등록된 대상은 대역으로 준다(거스 16000061: 가젯 23000513·23000514, 스타파워 23000511·23000512, 하이퍼차지 23000919, 버피 셋. 러프스 16000044: 가젯 23000347·23000402, 스타파워 23000345·23000346, 하이퍼차지 23000860, 버피 없음. 그리고 아래 가젯의 브롤러).
  - `"화면 기록의 값이 모두 그대로 나온다"`: `screens.json` 의 줄마다 문서의 그 자리가 같은 값이다. null 이어도 실패다. 커밋된 화면 기록은 모두 규칙의 근거, 뜻 줄, 수동 값 가운데 하나로 채워져 있어야 한다.
  - 계산값(화면으로 보지 않았다, 기본 상태): 23000514 → 520, 23000265 → 2000, 23000247 → 1000, 23000274 → 500, 23000319 → 1200, 23000272 → 1600, 23001298 → 800. 빈칸은 모두 `card.accessory.skill.damage.scaletolevel` 이다.
  - null 이어야 하는 것: 23000511 기본의 `VALUE1`, 23000513 기본의 `VALUE1`, 23000512 의 기본·버피 빈칸 전부, 23000346 의 `VALUE1`, 23000402 의 `VALUE1`, 23000514 기본의 `cooldown`, 23000513 버피의 `cooldown`, 23000919 기본의 `duration`.
  - 그 밖의 값: 러프스 `health` 6000(computed), 23000513 기본의 `cooldown` 16, 거스 일반 공격 수치 줄의 이름이 `피해량`, `치유량`, `재장전 속도`, `사정거리` 순이고 값이 2160, 1600, 보통, 초장거리.
  - `"러프스 문서에는 buffy 가 없다"`, `"두 문서가 validate 를 통과한다"`.
  - `"69.230 에 적은 23000400 의 수동 값은 70.648 에서 풀린다"`: `template` 이 `"Instantly adds <c00cc00><VALUE1>%</c> freeze meter to opponents inside Lou's Super."` 인 수동 값을 시험 안에서 만들어 쓴다. `"69.230 에 적은 23000345 의 수동 값은 70.648 에서도 쓰인다"`.
  - `"cards 에서 Value 열을 지운 사본으로 수집하면 MissingColumn 이다"`.
- [ ] **Step 2: 돌려서 맞춘다.** 실패하는 줄은 규칙이나 찾는 길이 실제 데이터와 다른 것이다. 기대값을 바꾸지 말고 코드를 고친다. 기대값이 틀렸다고 판단되면 멈추고 보고한다.
- [ ] **Step 3: 후보 규칙을 더한다.** `words.json` 에 근거가 빈(`"evidence": []`) 규칙을 더해, 보고서의 `unknownPlaceholders` 에 계산값이 나오게 한다. 대상은 쓰임이 많은 낱말이다: 뿌리 `buddy`, 변환 `ticksasseconds`(÷20)·`msasseconds`(÷1000)·`scalestattolevel`, 건너감 `trait`·`statuseffect`·`component`·`projectile`·`areaeffect`·`character`·`weaponskill`·`statuseffectenemy`·`statuseffectally`·`overchargedversion`, 다른 이름 `duration`(`DurationTicks` 로 보인다)·`value2`. 표와 열은 데이터에서 확인해 적는다. 뜻을 정하지 못한 낱말은 더하지 않는다. 후보 규칙은 문서의 값을 바꾸지 않는다: Step 1 의 null 기대가 그대로 통과해야 한다.
- [ ] **Step 4: 예시 문서를 만든다.** `collect.py --version 70.648 --commit 437af4bf141583719a77f4fc83d8763154191484 --brawler 16000061 --brawler 16000044` 를 실제 공개 API 로 돌리고, 나온 두 문서를 `references/examples/` 에 복사한다. `test_live_data.py` 에 `"예시 문서가 지금의 수집 결과와 같다"` 를 더한다(대역 대신 예시가 만들어질 때의 등록 대상을 쓴다).
- [ ] **Step 5: 스킬 안내를 쓴다.** `SKILL.md` 의 머리는 `name: brawler-info` 와 `description`(브롤러 설명·수치 문서를 게임 데이터에서 만들 때, 게임 버전이 바뀌었을 때, 새 게임 화면을 근거로 올릴 때 쓴다. 올리는 일과 이미지 수집에는 쓰지 않는다) 둘이다. 본문은 다음 절차를 명령과 함께 적는다.
  - 받기와 수집, 결과물 폴더, 종료 코드.
  - 새 화면을 받았을 때: `screens.json` 에 기록을 더한다 → 수집(그 자리는 아직 null 이고 보고서의 `screens` 에 "채워지지 않은 것"으로 나온다) → 계산값과 맞은 후보를 사용자에게 보인다 → 사용자가 승인한 낱말·규칙에만 근거 id 를 적는다. `VALUE` 빈칸이면 `meanings.json` 에 뜻 줄을, 규칙으로 못 내는 값이면 `manual-values.json` 에 수동 값을 더한다. 기록이 채워져 실데이터 테스트가 통과해야 끝난 것이다.
  - 문서의 값이 화면과 어긋났을 때(수집이 1 로 끝난다): 그 식에 든 낱말에서 근거 id 를 지워 그 낱말을 쓰는 값을 모름으로 돌리고, 어느 낱말이 틀렸는지 사용자와 가린다. 화면 없이 쓰던 열 이름 낱말이 틀린 것이면 그 표의 그 낱말을 다른 이름 규칙으로 옮긴다(스펙 5.3).
  - 게임 버전이 바뀔 때(스펙 8장의 네 단계)와 서버 패치를 수동 값으로 적는 법.
  - 지킬 것: 근거 없이 규칙에 근거 id 를 적지 않는다, 위키의 수치를 근거로 쓰지 않는다, 시험에 쓰는 버전의 데이터 폴더를 지우지 않는다.
  - `.agents/skills/brawler-info` → `../../.claude/skills/brawler-info` 링크를 만든다.
- [ ] **Step 6: 전체를 확인한다.** `(cd .claude/skills/brawler-info/scripts && python3 -B -m unittest)` 전체 PASS. 보고서의 `counts` 와 `screensToTake` 위 다섯 줄을 작업 보고에 적는다.
- [ ] **Step 7: 커밋한다.** `feat(skills): 실데이터로 수집을 고정하고 예시 문서와 안내를 둔다`
