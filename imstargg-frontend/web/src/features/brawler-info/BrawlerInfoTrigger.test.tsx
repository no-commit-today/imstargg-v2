import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../shared/tests/setup/msw";
import { renderWithProviders } from "../../../tests/setup/renderWithProviders";
import { BrawlerInfoTrigger } from "./BrawlerInfoTrigger";

const INFO = {
  brawlStarsId: 16000000,
  documentVersion: 1,
  level: 11,
  description: { segments: { ko: [{ text: "총을 " }, { text: "빠르게", emphasis: true }, { text: " 쏴요" }] } },
  health: 5600,
  movementSpeed: { ko: "보통" },
  attack: { name: { ko: "리볼버" }, description: { segments: { ko: [{ text: "탄환 여섯 발" }] } }, figures: [] },
  gadgets: [{ brawlStarsId: 23000255, cooldown: 7, description: { segments: { ko: [{ text: "빠르게 장전해요" }] } } }],
};
const DETAIL = {
  brawler: { id: 16000000, name: { ko: "콜트" }, rarity: "RARE", role: "DAMAGE_DEALER", portraitImageUrl: null },
  items: {
    gadgets: [{ id: 23000255, name: { ko: "쾌속 장전기" }, imageUrl: null }],
    gears: [],
    starPowers: [],
    hyperCharge: null,
    buffies: null,
  },
};

function setup() {
  const calls = { info: 0, detail: 0 };
  server.use(
    http.get("*/v1/brawlers/16000000/info", () => {
      calls.info += 1;
      return HttpResponse.json(INFO);
    }),
    http.get("*/v1/brawlers/16000000", () => {
      calls.detail += 1;
      return HttpResponse.json(DETAIL);
    }),
  );
  renderWithProviders(
    <BrawlerInfoTrigger
      brawlerId={16000000}
      name="콜트"
      trigger={
        <button className="isg-btn isg-btn--icon" type="button" aria-label="콜트 정보">
          i
        </button>
      }
    />,
  );
  return calls;
}

describe("BrawlerInfoTrigger", () => {
  it("열기 전에는 요청하지 않고, 처음 열 때 한 번 받고, 다시 열면 캐시를 쓴다", async () => {
    const user = userEvent.setup();
    const calls = setup();
    expect(calls.info).toBe(0);

    await user.click(screen.getByRole("button", { name: "콜트 정보" }));
    const dialog = await screen.findByRole("dialog", { name: "콜트" });
    expect(await screen.findByText("Lv.11")).toBeInTheDocument();
    expect(await screen.findByText("5,600")).toBeInTheDocument();
    expect(screen.getByText("빠르게").tagName).toBe("STRONG");
    expect(await screen.findByText("쾌속 장전기")).toBeInTheDocument();
    expect(calls.info).toBe(1);

    await user.click(screen.getByRole("button", { name: "닫기" }));
    expect(dialog).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "콜트 정보" }));
    expect(await screen.findByText("5,600")).toBeInTheDocument();
    expect(calls.info).toBe(1);
  });

  it("정보를 받지 못하면 오류를 보인다", async () => {
    const user = userEvent.setup();
    server.use(http.get("*/v1/brawlers/16000000/info", () => new HttpResponse(null, { status: 500 })));
    renderWithProviders(
      <BrawlerInfoTrigger brawlerId={16000000} name="콜트" trigger={<button type="button">정보</button>} />,
    );
    await user.click(screen.getByRole("button", { name: "정보" }));
    expect(await screen.findByText(/불러오지 못했어요/)).toBeInTheDocument();
  });
});
