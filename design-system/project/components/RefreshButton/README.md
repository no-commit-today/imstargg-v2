# RefreshButton

플레이어 전적을 새로 불러오는 주 버튼과 그 상태 문구다. 상태는 가능, 진행 중, 지연, 실패, 기록 없음 다섯 가지다.

## 넣는 것

- `<div class="isg-refresh" data-state="ready|running|delayed|failed|none">` 안에 주 버튼(`isg-btn isg-btn--primary`)과 `<div class="isg-refresh__info">` 를 넣는다. info 안에는 `<p class="isg-refresh__meta">` 를 한두 줄 둔다.
- 지연·실패 문구 앞에는 `circle-alert` 아이콘을 둔다(`down` 색).

| 상태 | 버튼 | 문구 |
|---|---|---|
| 가능 | 전적 갱신 (`refresh-cw`) | 최근 업데이트: 3분 전 |
| 진행 중 | 갱신 중… (`loader-circle`, `disabled` + `aria-busy="true"`) | 최근 업데이트: 진행 중… |
| 지연 | 전적 갱신 | 갱신이 지연되고 있어요 — 다시 시도해 주세요 |
| 실패 | 다시 시도 | 갱신 실패 — 잠시 후 다시 시도해 주세요 · 최근 업데이트: 3분 전 |
| 기록 없음 | 전적 갱신 | 최근 업데이트 없음 |

## 규칙

- 플레이어 화면의 주 버튼이다. 같은 화면에 다른 주 버튼을 두지 않는다.
- 문구는 표의 문장 그대로 쓴다. 시간은 "3분 전"처럼 상대 시간으로 쓴다.
- 1024 미만에서도 버튼은 글자 폭이다. 문구가 길면 버튼 아래로 내려간다.
