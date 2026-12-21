규칙 파일 넷과 화면 기록을 쓰는 법. 모두 이 폴더에 있고 커밋한다. 대상은 공식 API 의 id 로 가리킨다(브롤러 16000000 + `characters` 행 순번, 아이템 23000000 + `cards` 행 순번). 게임 데이터의 행 이름이나 TID 로 가리키지 않는다. 수치 줄만은 줄 이름의 TID 로 가리킨다.

## 1. 화면 기록 (`screens.json`)

게임 화면에서 본 값 하나가 한 줄이다. 규칙·뜻 줄·수동 값의 `evidence` 는 이 줄의 `id` 를 가리킨다. 수집은 근거 id 마다 셋을 보고, 하나라도 어긋나면 2 로 끝난다.

- 그 id 의 기록이 있다.
- 상태가 같다. `figures.json` 의 `base` 에는 `buffy: false` 인 기록, `buffy` 에는 `buffy: true` 인 기록만 적는다. 뜻 줄과 수동 값은 줄의 `buffy` 와 같은 기록만 적는다.
- 그 자리다. 뜻 줄과 수동 값은 그 줄이 채우는 대상·자리의 기록만 적는다(일반 공격·특수 공격 카드의 뜻 줄은 브롤러 id 와 `attack.description.<빈칸>`·`super.description.<빈칸>`). 낱말 규칙과 수치 규칙은 그 규칙을 쓴 자리의 기록만 적는다: 그 자리의 식이 그 (표, 낱말, 갈래)를 썼거나, 그 자리의 수치 규칙이 그 규칙이다(단계 규칙은 단계 번호와 자리까지). 뜻 줄이나 수동 값이 채운 자리는 낱말 규칙의 근거가 아니다. 이 검사는 문서를 만든 뒤에 한다. 전체를 돌렸는데 기록의 대상이 어느 문서에도 없으면(대상 id 를 잘못 적었거나, 등록됐지만 게임 데이터에 없어 문서에서 빠졌다) 2 로 끝나고, `--brawler` 로 좁혀 그 대상을 만들지 않았으면 건너뛴다.

화면 기록은 읽을 때 꼴을 본다. 아래 표의 키(`date`, `note` 밖)가 모두 있고, `target` 은 정수, `buffy` 는 `true`·`false`, `part` 는 비지 않은 글이어야 한다. `buffy` 는 `part` 가 `buffy.` 로 시작하는지와 같아야 한다. 예외는 하이퍼차지의 세 퍼센트(`speedPercent`·`damagePercent`·`shieldPercent`)뿐이다. 문서가 그 셋을 기본 상태로만 읽고 버피 자리가 없어서, 버피 계정의 화면도 그 자리에 `buffy: true` 로 적는다. 어긋나면 몇째 기록의 무엇인지 적고 2 로 끝난다.

```json
{"id": "gus-knockback-damage", "date": "2026-11-28", "gameVersion": "70.648", "target": 23000514, "buffy": true,
 "part": "buffy.description.card.accessory.skill.damage.scaletolevel", "value": 520, "note": "거스 가젯 화면의 설명 속 피해량, 버피 적용 계정"}
```

| 키 | 담는 것 |
|---|---|
| `id` | 파일 안에서 하나뿐인 이름(`브롤러-무엇`) |
| `date`, `gameVersion` | 화면을 본 날과 그때의 게임 버전 |
| `target` | 브롤러 id 나 아이템 id |
| `buffy` | 자리가 버피 상태의 자리(`buffy.` 로 시작)이면 `true`. 버피가 적용된 계정에서 찍었어도 기본 자리(`health`, `cooldown`, `description.<빈칸>`)의 값은 `false` 다. 예외는 하이퍼차지의 세 퍼센트로, 버피 계정의 화면이면 `true` |
| `part` | 문서의 자리(아래 표) |
| `value` | 화면의 수(11레벨, 초·퍼센트). 단계 낱말이면 한국어 낱말(`"보통"`) |
| `note` | 어느 화면의 무엇인지 한 줄 |

**자리(`part`)**

| 대상 | 자리 |
|---|---|
| 아이템 | `description.<빈칸>`, `buffy.description.<빈칸>`, `buffy.difference.<빈칸>`, `cooldown`, `buffy.cooldown`, `duration`, `buffy.duration`, `speedPercent`, `damagePercent`, `shieldPercent` |
| 브롤러 | `health`, `movementSpeed`, `description.<빈칸>`, `attack.description.<빈칸>`, `super.description.<빈칸>`, `attack.figures.<TID>`, `super.figures.<TID>` |

`<빈칸>` 은 문서의 빈칸 표기 그대로다(`VALUE1`, 식은 소문자 `card.accessory.skill.damage.scaletolevel`). 점이 들어 있어도 접두 뒤가 통째로 빈칸이다.

## 2. 식의 낱말 (`words.json`)

식 빈칸(`<!card.accessory.skill.damage.scaleToLevel>`)을 점으로 나눈 낱말마다의 규칙이다. 낱말은 소문자로 적는다.

| 갈래 | 모양 | 뜻 |
|---|---|---|
| `roots` | `{"word", "row": "card"·"buddy"·"named", "to"?, "evidence"}` | 첫 낱말. `card` 는 그 카드 행, `buddy` 는 버피 행, `named` 는 `낱말[행 이름]` 으로 `to` 표의 행 |
| `hops` | `{"table", "word", "column", "to", "evidence"}` | `table` 의 행에서 `column` 칸에 적힌 이름으로 `to` 표의 행에 간다 |
| `aliases` | `{"table", "word", "column", "evidence"}` | `table` 의 행에서 `column` 칸의 수를 읽는다 |
| `conversions` | `{"word", "operation": "level"·"divide"·"multiply"·"absolute"·"negate", "by"?, "evidence"}` | 읽은 수를 바꾼다. `level` 은 ×2(11레벨), 틱은 `divide` 20, 밀리초는 `divide` 1000 |

- 줄마다 그 갈래의 키(뿌리 `word`·`row`·`evidence`, 건너감 `table`·`word`·`column`·`to`·`evidence`, 다른 이름 `table`·`word`·`column`·`evidence`, 변환 `word`·`operation`·`evidence`)가 모두 있어야 한다. 빠지면 갈래와 몇째 줄의 어느 키인지 적고 2 로 끝난다.
- 건너감과 다른 이름은 (표, 낱말)마다 한 줄이다. 같은 낱말도 표가 다르면 따로 적고 따로 근거를 얻는다. 뿌리와 변환은 낱말마다 한 줄이다. 같은 것을 두 줄 적으면 뒤의 줄이 앞 줄의 근거를 가리므로 읽을 때 2 로 끝난다.
- 지금 표의 열과 이름이 같고(대소문자 무시) 칸이 수인 낱말은 규칙 없이 그 열을 읽는다. 화면이 필요 없다. 그런 (표, 낱말)에 규칙을 적으면 규칙이 열보다 앞선다.
- `evidence` 는 화면 기록 id 의 목록이다. 다른 꼴(`{"base": [], "buffy": []}` 등)이면 읽을 때 2 로 끝난다.
- 식의 낱말 가운데 하나라도 `evidence` 가 비어 있으면 그 빈칸은 모름(문서에 null)이다. 계산값은 보고서에만 나온다.
- `evidence` 가 빈 규칙은 후보다. 보고서의 "찍을 화면"과 "근거가 없는 낱말"이 후보 규칙으로 계산값을 내고, 화면과 맞는지 볼 곳을 알려 준다.
- 칸 하나에 이름이 `;` 로 여럿 적혔거나, 한 (표, 낱말)이 행마다 다른 표로 가면 지금 모양으로 적을 수 없다. 적지 않는다.

## 3. 수치 (`figures.json`)

읽는 자리는 `figures.py` 에 있고, 이 파일은 규칙 id 마다 상태별 근거만 담는다.

```json
"cooldown:accessory": {"evidence": {"base": ["ruffs-cover-cooldown"], "buffy": []}},
"class:movementSpeed": {"classes": {"2": {"baseline": {"evidence": {"base": ["gus-movement-speed"], "buffy": []}},
                                          "between": {"evidence": {"base": [], "buffy": []}}}}}
```

- 규칙 id 는 `health`, `figure:<attack|super>:<TID>`, `cooldown:accessory`, `cooldown:skill`, `speedPercent`·`damagePercent`·`shieldPercent`, `class:movementSpeed`·`class:recharge`·`class:castingRange` 다. 새 id 는 `figures.py` 에 읽는 자리가 있어야 쓸 수 있다.
- 기본 상태의 화면은 `base`, 버피 상태의 화면은 `buffy` 에 적는다. 그 상태의 근거가 없으면 그 상태의 값은 모름이다.
- 보고서의 "수치 규칙" 표(`figureRules`)는 규칙마다 근거 등급별 대상 수와, 근거 등급과 상관없이 계산한 수의 최소·최대를 싣는다(단계 낱말은 수가 아니라 비운다).
- 수를 읽는 판독기(피해량, 보호막, 체력, 재사용 대기, 하이퍼차지의 세 퍼센트)는 읽은 수가 0 이하이면 빈 칸과 같이 다룬다. 값이 없고 모름이다. 단계 규칙은 기준과 견줄 뿐 이렇게 읽지 않는다.
- 일반 공격의 피해량(`figure:attack:TID_STAT_DAMAGE`)은 한 발이고 연사 구간이 없으며 `AttackPattern`·`PercentDamage` 가 빈 스킬만 근거가 덮는다. 그 밖의 스킬은 값을 내되 모름이다.
- 단계 낱말(이동 속도, 재장전, 사정거리)은 단계 번호와 자리마다 근거를 둔다. 단계 번호는 `"2"` 처럼 적는다(`"02"` 는 2 로 끝난다). 단계 번호는 값이 넘어선 기준(`client_globals` 의 `*_CLASSES`)의 수다. 자리는 둘이다: `baseline` 은 값이 기준 가운데 하나와 똑같다, `between` 은 기준 사이나 바깥이다. 한 단계의 두 자리를 모두 적는다(근거가 비어도). 기준과 같은 값의 화면은 그 단계의 사이 값을, 사이 값의 화면은 기준과 같은 값을 덮지 않는다.

## 4. 뜻 줄 (`meanings.json`)

`<VALUE1>` 류와 이름 꼴 빈칸(`<time>`)이 그 카드에서 어느 식과 같은지 적는다. 그 카드의 그 빈칸에만 쓴다. 같은 종류의 다른 카드로 넓히지 않는다.

```json
{"target": 23000345, "buffy": false, "placeholder": "VALUE1", "expression": "card.value",
 "template": "Supply Drop now includes a bomb that adds <c00cc00><VALUE1>%</c> more damage to the drop and also allows it to destroy walls.",
 "gameVersion": "70.648", "value": 72, "evidence": ["ruffs-air-superiority"]}
```

- `target` 은 문장이 달린 카드 id 다(아이템 카드, 또는 일반 공격·특수 공격 카드).
- `template` 은 게임 데이터의 영어 문장 그대로다(태그와 빈칸 포함). `buffy` 가 `false` 면 그 카드의 기본 설명, `true` 면 버피 행의 버피 전체 문장(`DescriptionTID`)이다. 문장이 달라지면 줄이 풀린다.
- `expression` 에는 근거가 있는 낱말과 열 이름 낱말만 쓴다. 뜻 줄의 식이 화면과 맞아도 그 식의 낱말은 근거를 얻지 않는다.
- `value` 는 화면의 값이다. 식의 값이 달라지면 문서는 새 값을 따라가고 보고서가 전 → 후를 적는다.
- `evidence` 는 비울 수 없다.
- 줄마다 위의 키(`target`, `buffy`, `placeholder`, `expression`, `template`, `gameVersion`, `value`, `evidence`)가 모두 있어야 한다. 빠지면 몇째 줄의 어느 키인지 적고 2 로 끝난다.

## 5. 수동 값 (`manual-values.json`)

규칙과 뜻 줄로 내지 못한 값, 게임 데이터에 아직 없는 서버 패치의 값이다.

```json
{"target": 16000061, "buffy": false, "part": "attack.figures.TID_STAT_HEAL", "value": 1600, "gameVersion": "70.648",
 "template": null, "column": "items_logic.Value", "evidence": ["gus-attack-heal"]}
```

| 키 | 담는 것 |
|---|---|
| `target`, `buffy`, `part` | 화면 기록과 같은 자리 표기. `buffy` 는 `part` 가 `buffy.` 로 시작하는지와 같아야 한다(다르면 읽을 때 2) |
| `value` | 적는 수 |
| `gameVersion` | 적을 때 받아 둔 데이터의 버전. 다음 버전에서 이 버전의 데이터와 견준다 |
| `template` | 아이템이면 그 카드의 기본 설명 영어 문장 그대로(버피 자리여도 버피 문장이 아니라 기본 설명), 브롤러면 `null` |
| `column` | 그 값이 읽는 열을 알면 `"표.열"`, 모르면 `null` |
| `evidence` | 화면 기록 id 목록. 화면이 없으면 `[]` 로 두고 `"source"` 에 공식 글과 날짜 또는 사용자가 허용한 외부 자료의 URL과 확인일을 적는다 |

`source` 밖의 키는 줄마다 모두 있어야 한다. 빠지면 몇째 줄의 어느 키인지 적고 2 로 끝난다.

- 문장의 틀이 달라지거나, `column` 의 칸이 달라지거나(`column` 이 `null` 이면 그 카드에서 이름으로 이어진 행 어느 칸이든), 적을 때의 버전의 데이터가 없으면 그 값은 풀린다. 문서에는 근거가 있는 계산값이 있으면 그 값을 넣고, 없으면 null 을 넣는다. 보고서의 "풀린 수동 값"에서 바뀐 열과 전·후를 확인한다.
- `VALUE1` 같은 이름 꼴 빈칸은 뜻 줄이 같은 자리를 채우면 뜻 줄이 앞선다.
- 식 빈칸은 `description.card.value1`처럼 전체 경로를 적는다. 유효한 수동 값은 식의 계산값보다 우선한다. 기본 설명, 버피 설명, 버피 변경점은 각각 따로 적는다. 이 값은 식을 이루는 낱말의 근거로 전파되지 않는다.
- 식 빈칸과 수치 자리(체력, 수치 줄, 재사용 대기, 하이퍼차지)의 수동 값은 근거가 있는 규칙이 같은 값을 계산하게 되면 보고서의 "필요 없어진 수동 값"에 나온다. 그 줄은 지운다.
- 하이퍼차지의 지속 시간(`duration`, `buffy.duration`)은 읽는 규칙이 없어 수동 값으로만 채운다.
