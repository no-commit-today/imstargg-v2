import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PlayerHero } from "@app/players/[tag]/_components/PlayerHero";
import type { Player } from "@/domain/player/types";

const player: Player = {
  tag: "#88J8Q9RPV",
  name: "惡鬼滅殺",
  nameColor: null,
  iconId: 28000010,
  iconImageUrl: null,
  trophies: 34679,
  highestTrophies: 34679,
  expLevel: 150,
  expPoints: 116278,
  victories3vs3: 7286,
  victoriesSolo: 321,
  victoriesDuo: 184,
  totalPrestigeLevel: 2,
  ranked: null,
  fame: null,
  club: { tag: "#SJCE", name: "SJCE" },
};

function wrap(ui: ReactNode) {
  const qc = new QueryClient();
  return <QueryClientProvider client={qc}>{ui}</QueryClientProvider>;
}

describe("PlayerHero", () => {
  it("이름·태그·4 stats·클럽을 모두 노출한다", () => {
    render(wrap(<PlayerHero player={player} />));
    expect(screen.getByRole("heading", { name: /惡鬼滅殺/ })).toBeInTheDocument();
    expect(screen.getByText("#88J8Q9RPV")).toBeInTheDocument();
    expect(screen.getAllByText("34,679").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("7,286")).toBeInTheDocument();
    expect(screen.getByText("505")).toBeInTheDocument();
    expect(screen.getByText(/SJCE/)).toBeInTheDocument();
  });

  it("아이콘 주소가 있으면 아이콘 이미지를 그린다", () => {
    const withIcon: Player = {
      ...player,
      iconImageUrl: "https://cdn.test/player/icon/28000010.png",
    };
    render(wrap(<PlayerHero player={withIcon} />));
    const icons = screen.getAllByAltText(withIcon.name);
    expect(icons.length).toBeGreaterThanOrEqual(1);
    expect(icons[0]).toHaveAttribute("src", "https://cdn.test/player/icon/28000010.png");
  });

  it("아이콘 주소가 없으면 이름 첫 글자를 그린다", () => {
    render(wrap(<PlayerHero player={player} />));
    expect(screen.queryByAltText(player.name)).not.toBeInTheDocument();
    expect(screen.getAllByText("惡").length).toBeGreaterThanOrEqual(1);
  });

  it("club null 이면 '소속 클럽 없음' 을 노출한다", () => {
    const noClub: Player = { ...player, club: null };
    render(wrap(<PlayerHero player={noClub} />));
    expect(screen.getByText("소속 클럽 없음")).toBeInTheDocument();
  });
});
