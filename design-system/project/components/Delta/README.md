# Delta

트로피나 순위가 오르고 내린 양을 보이는 숫자다.

## 넣는 것

- 트로피는 `<span class="isg-delta isg-delta--up|down|flat">` 에 "+84", "−12", "0" 을 쓴다. 빼기는 U+2212 "−" 다.
- 순위는 "▲ 2", "▼ 1", "–" 를 쓴다. 기호는 `<span aria-hidden="true">` 로 감추고, 읽어 줄 문장을 `<span class="isg-sr">2계단 오름</span>` 으로 함께 넣는다.
- 새로 순위에 든 줄은 `isg-delta--flat` 에 "신규"(`aria-hidden`) + `<span class="isg-sr">신규 진입</span>` 이다.

## 규칙

- 오름은 `up`, 내림은 `down`, 변동 없음은 `ink-3` 다.
- 부호나 화살표를 늘 함께 쓴다. 색만으로 오르내림을 전하지 않는다.
- 승률 숫자에는 쓰지 않는다. 승률은 색 없이 굵기로만 강조한다.
