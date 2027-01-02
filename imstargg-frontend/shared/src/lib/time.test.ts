import { describe, it, expect } from "vitest";
import { computeCountdown, formatAbsoluteTime, formatCountdown, formatRelativeTime, formatRemaining, remainingLabel } from "./time";



const NOW = new Date("2026-04-29T12:00:00Z").getTime();

describe("formatRelativeTime", () => {
  it("1분이 안 되면 '방금 전' 이고 '0분 전' 은 없다", () => {
    expect(formatRelativeTime("2026-04-29T11:59:50Z", NOW)).toBe("방금 전");
    expect(formatRelativeTime("2026-04-29T11:59:01Z", NOW)).toBe("방금 전");
    expect(formatRelativeTime("2026-04-29T11:59:00Z", NOW)).toBe("1분 전");
  });
  it("분 단위", () => {
    expect(formatRelativeTime("2026-04-29T11:55:00Z", NOW)).toBe("5분 전");
  });
  it("시간 단위", () => {
    expect(formatRelativeTime("2026-04-29T09:00:00Z", NOW)).toBe("3시간 전");
  });
  it("일 단위 (7일 이내)", () => {
    expect(formatRelativeTime("2026-04-26T12:00:00Z", NOW)).toBe("3일 전");
  });
  it("7일 초과는 절대 날짜 yyyy.MM.dd", () => {
    // 로컬 자정과 멀리 떨어진 시각을 사용해 타임존 경계 이슈를 회피
    const iso = "2026-04-20T12:00:00Z";
    const d = new Date(iso);
    const expected = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
    expect(formatRelativeTime(iso, NOW)).toBe(expected);
  });
});

describe("formatAbsoluteTime", () => {
  it("ISO 문자열을 YYYY.MM.DD HH:mm 으로 포맷한다", () => {
    expect(formatAbsoluteTime("2026-06-03T14:09:00")).toBe("2026.06.03 14:09");
  });

  it("한 자리 월/일/시/분을 0으로 패딩한다", () => {
    expect(formatAbsoluteTime("2026-01-05T03:07:00")).toBe("2026.01.05 03:07");
  });
});



describe("computeCountdown", () => {
  it("computes hours/minutes/seconds for 2h13m45s remaining", () => {
    const now = new Date("2026-04-28T00:00:00Z").getTime();
    const end = "2026-04-28T02:13:45Z";
    const cd = computeCountdown(end, now);
    expect(cd.hours).toBe(2);
    expect(cd.minutes).toBe(13);
    expect(cd.seconds).toBe(45);
    expect(cd.ended).toBe(false);
    expect(cd.totalMs).toBe(2 * 3600_000 + 13 * 60_000 + 45_000);
  });

  it("flags ended when totalMs is zero or negative", () => {
    const now = new Date("2026-04-28T02:00:00Z").getTime();
    const end = "2026-04-28T01:00:00Z";
    const cd = computeCountdown(end, now);
    expect(cd.ended).toBe(true);
    expect(cd.hours).toBe(0);
    expect(cd.minutes).toBe(0);
    expect(cd.seconds).toBe(0);
  });

  it("clamps negative remaining to zero parts", () => {
    const cd = computeCountdown("2026-04-28T01:00:00Z", new Date("2026-04-29T01:00:00Z").getTime());
    expect(cd.hours).toBe(0);
    expect(cd.minutes).toBe(0);
    expect(cd.seconds).toBe(0);
    expect(cd.totalMs).toBeLessThan(0);
    expect(cd.ended).toBe(true);
  });
});

describe("formatCountdown", () => {
  it("pads to HH:MM:SS", () => {
    expect(
      formatCountdown({ hours: 2, minutes: 3, seconds: 5, totalMs: 1, ended: false }),
    ).toBe("02:03:05");
  });

  it("returns 종료됨 when ended", () => {
    expect(
      formatCountdown({ hours: 0, minutes: 0, seconds: 0, totalMs: -1, ended: true }),
    ).toBe("종료됨");
  });
});

const REMAIN_NOW = Date.parse("2026-12-08T00:00:00Z");

describe("formatRemaining", () => {
  it("큰 단위 하나만 쓴다", () => {
    expect(formatRemaining("2026-12-10T00:00:00Z", REMAIN_NOW)).toBe("2일");
    expect(formatRemaining("2026-12-08T05:30:00Z", REMAIN_NOW)).toBe("5시간");
    expect(formatRemaining("2026-12-08T00:12:40Z", REMAIN_NOW)).toBe("12분");
  });
  it("1분 미만", () => {
    expect(formatRemaining("2026-12-08T00:00:30Z", REMAIN_NOW)).toBe("1분 미만");
  });
  it("지나면 종료", () => {
    expect(formatRemaining("2026-12-07T23:59:00Z", REMAIN_NOW)).toBe("종료");
    expect(formatRemaining("2026-12-08T00:00:00Z", REMAIN_NOW)).toBe("종료");
  });
});

describe("remainingLabel", () => {
  const NOW = Date.parse("2026-12-05T23:12:00Z");

  it("큰 단위 하나 + '남음'(EventCard 규칙)", () => {
    expect(remainingLabel("2026-12-06T08:00:00Z", NOW)).toBe("8시간 남음");
    expect(remainingLabel("2026-12-06T00:00:00Z", NOW)).toBe("48분 남음");
    expect(remainingLabel("2026-12-08T00:00:00Z", NOW)).toBe("2일 남음");
    expect(remainingLabel(new Date(NOW + 30_000).toISOString(), NOW)).toBe("1분 미만 남음");
  });

  it("끝났으면 칩을 두지 않는다(null) — '종료 남음' 이 나오지 않게", () => {
    expect(remainingLabel("2026-12-05T23:12:00Z", NOW)).toBeNull();
    expect(remainingLabel("2026-12-05T20:00:00Z", NOW)).toBeNull();
  });
});
