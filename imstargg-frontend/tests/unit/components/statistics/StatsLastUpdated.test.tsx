import { render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StatsLastUpdated } from "@app/_components/statistics/StatsLastUpdated";

const LAST_BATTLE_AT = "2026-11-17T00:00:00Z";

describe("StatsLastUpdated", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(new Date(LAST_BATTLE_AT).getTime() + 55 * 60 * 1000));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("서버 렌더 결과에는 상대 시간이 없고 마운트 뒤에 나타난다", () => {
    const html = renderToString(<StatsLastUpdated lastBattleAt={LAST_BATTLE_AT} />);
    expect(html).not.toContain("전");

    render(<StatsLastUpdated lastBattleAt={LAST_BATTLE_AT} />);
    expect(screen.getByText("최근 업데이트: 55분 전")).toBeInTheDocument();
  });
});
