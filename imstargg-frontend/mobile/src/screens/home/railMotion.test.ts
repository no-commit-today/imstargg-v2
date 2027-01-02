import { axisOf, flow, isGliding, ownSpeed, release, wrap, type Lap, type Rail } from "./railMotion";

const LAP: Lap = { width: 1000, count: 10, start: 16 };
/** 카드 하나에 3.5초. */
const OWN = 1000 / 35_000;
/** 놓은 빠르기가 1/e 로 줄기까지. */
const DECAY = 325;
const ROOM = 412;
const railAt = (x: number): Rail => ({ x, extra: 0, decay: DECAY });

/** `ms` 동안 프레임마다 흘린다. `gone` 은 감긴 것을 편 거리다. */
function run(from: Rail, ms: number, frame = 16) {
  let at = from;
  let gone = 0;
  for (let t = 0; t < ms; t += frame) {
    const next = flow(at, frame, LAP);
    gone += ((next.x - at.x + 1500) % 1000) - 500;
    at = next;
  }
  return { at, gone };
}

test("한 바퀴의 시간이 이벤트 수를 따른다", () => {
  expect(ownSpeed(LAP)).toBeCloseTo(OWN);
  expect(ownSpeed({ ...LAP, count: 5 })).toBeCloseTo(OWN * 2);
});

test("처음 여백은 그대로 지나고, 여백만큼 더 간 뒤에 감는다", () => {
  expect(flow(railAt(0), 16, LAP).x).toBeCloseTo(OWN * 16);
  expect(flow(railAt(1015.9), 16, LAP).x).toBeCloseTo(1015.9 + OWN * 16 - 1000);
  expect(wrap(-4, LAP)).toBe(996);
  expect(wrap(1015, LAP)).toBe(1015);
  expect(wrap(1016, LAP)).toBe(16);
});

test("놓은 빠르기로 미끄러지다 제 빠르기로 이어지고, 프레임의 길이와 상관없이 같은 만큼 간다", () => {
  const thrown = release(railAt(500), 0.5, LAP, ROOM);
  expect(isGliding(thrown)).toBe(true);
  const { at, gone } = run(thrown, 3200);
  expect(isGliding(at)).toBe(false);
  expect(gone).toBeCloseTo((0.5 - OWN) * DECAY + OWN * 3200, 0);
  expect(run(thrown, 3200, 8).gone).toBeCloseTo(gone, 3);
});

test("아무리 세게 밀어도 보이는 폭까지만 미끄러진다", () => {
  const { gone } = run(release(railAt(500), 5, LAP, ROOM), 1600);
  expect(gone - OWN * 1600).toBeCloseTo(ROOM, 0);
});

test("지나간 쪽으로 밀면 느려졌다가 돌아선다", () => {
  const back = release(railAt(500), -0.5, LAP, ROOM);
  expect(flow(back, 16, LAP).x).toBeLessThan(500);
  const { at } = run(back, 3200);
  expect(flow(at, 16, LAP).x - at.x).toBeCloseTo(OWN * 16, 3);
});

test("뒤로 미끄러져 처음 여백에 다시 들어오면 감는다. 왼쪽 끝에는 마지막 카드가 있다", () => {
  expect(flow({ x: 18, extra: -0.5, decay: DECAY }, 16, LAP).x).toBeGreaterThan(1000);
  // 아직 떠나지 않은 줄은 그대로다
  expect(flow(railAt(10), 16, LAP).x).toBeCloseTo(10 + OWN * 16);
});

test("뒤에 있다가 돌아온 긴 프레임에도 한꺼번에 밀리지 않는다", () => {
  expect(flow(railAt(100), 60_000, LAP).x).toBeCloseTo(100 + OWN * 64);
});

test("비스듬히 빠르게 민 것은 가로이고, 세로가 같거나 크면 세로이고, 5 가 되기 전에는 모른다", () => {
  expect(axisOf(20, 6)).toBe("x");
  expect(axisOf(12, 5.5)).toBe("x");
  expect(axisOf(5, 0)).toBe("x");
  expect(axisOf(6, 6)).toBe("y");
  expect(axisOf(3, 5)).toBe("y");
  expect(axisOf(4, 4)).toBeNull();
});
