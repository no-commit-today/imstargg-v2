브롤러 정보 문서의 모양. 수집 스킬이 만들고, 올리는 도구와 화면이 읽는다.

## 문서의 모양 (판 1)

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
- **빈칸 표기:** `<VALUE1>` 은 `"VALUE1"`(대문자 그대로), 식 `<!Card.Accessory.Skill.Damage.scaleToLevel>` 은 소문자 `"card.accessory.skill.damage.scaletolevel"`. 언어 사이의 짝은 이 표기로 맞춘다. 그 밖의 이름 꼴 태그(`<time>`, `<DAMAGE>`)는 적힌 그대로(`"time"`, `"DAMAGE"`)다.
- 글 속의 줄바꿈은 줄바꿈 문자다(게임 문장의 두 글자 `\n` 을 바꾼 것). 화면은 줄을 바꿔 그린다.
- **Figure** = `{"name": {"ko": "피해량", "en": "Damage"}, "value": 수 | {"ko": "보통", "en": "NORMAL"} | null}`.
- 수는 화면에 보일 값이다(11레벨, 초·퍼센트로 바꾼 뒤). 단위는 문장과 화면이 붙인다. `cooldown`, `duration` 은 초다.
- null 은 "모름"이고 화면은 `?` 로 그린다. `movementSpeed`, `health` 도 null 일 수 있다.
- `buffy` 는 그 유형의 버피가 등록된 브롤러의 아이템에만 있다. 아이템 자리의 값은 기본 상태, `buffy` 자리의 값은 버피가 적용된 상태다.
- `hyperCharge` 는 없으면 null 이다. 한 언어에 문장이 없으면 `segments` 에서 그 언어 키가 빠진다.
- 겉의 네 키(`brawlStarsId`, `documentVersion`, `gameVersion`, `level`)는 반드시 있다. 모양이 바뀌면 `documentVersion` 을 올린다. 새 판의 문서는 프런트가 새 판을 읽게 배포된 뒤에 올린다(프런트는 모르는 판의 문서를 오류 없이 버려 정보가 사라진다). 그 프런트는 올리기가 끝날 때까지 옛 판도 읽는다.
