import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PlayerHero } from "@app/players/[tag]/_components/PlayerHero";
import type { Player, PlayerFame, PlayerRanked } from "@/domains/player/model";
import type { FameTier } from "@/domains/player/dto";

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

  describe("경쟁전·명성", () => {
    const ranked: PlayerRanked = {
      seasonId: 51,
      current: { rank: "MASTERS_2", elo: 9250 },
      highestSeason: { rank: "MASTERS_3", elo: 9512 },
      highestAllTime: { rank: "PRO", elo: 11979 },
    };
    const fame: PlayerFame = {
      fame: 66242,
      tierName: "SOLAR FAME II",
      tier: "SOLAR",
      tierLevel: 2,
      tierImageUrl: "https://cdn.test/player/icon/28000402.png",
    };
    const labels = (container: HTMLElement) =>
      Array.from(container.querySelectorAll("dt")).map((dt) => dt.textContent);
    const renderHero = (p: Player) => render(wrap(<PlayerHero player={p} />));

    it("새 값이 없으면 네 칸만 그린다", () => {
      const { container } = renderHero(player);
      expect(labels(container)).toEqual(["트로피", "최고 트로피", "3v3 승", "쇼다운 승"]);
    });

    it("칸 순서는 역대 최고, 시즌, 트로피, 최고 트로피, 명성, 3v3 승, 쇼다운 승이다", () => {
      const { container } = renderHero({ ...player, ranked, fame });
      expect(labels(container)).toEqual([
        "경쟁전 역대 최고",
        "경쟁전 시즌 51",
        "트로피",
        "최고 트로피",
        "명성",
        "3v3 승",
        "쇼다운 승",
      ]);
    });

    it("시즌 id 가 0 이면 경쟁전 이번 시즌이다", () => {
      const { container } = renderHero({ ...player, ranked: { ...ranked, seasonId: 0 }, fame });
      expect(labels(container)).toContain("경쟁전 이번 시즌");
    });

    it("랭크와 엘로를 보인다", () => {
      renderHero({ ...player, ranked, fame });
      expect(screen.getByText("프로")).toBeInTheDocument();
      expect(screen.getByText("11,979")).toBeInTheDocument();
      expect(screen.getByText("마스터 II")).toBeInTheDocument();
      expect(screen.getByText("9,250")).toBeInTheDocument();
    });

    it("시즌 최고가 현재와 다르면 아래 줄에 보이고 같으면 숨긴다", () => {
      const { unmount } = renderHero({ ...player, ranked, fame });
      expect(screen.getByText("시즌 최고 마스터 III 9,512")).toBeInTheDocument();
      unmount();
      renderHero({
        ...player,
        ranked: { ...ranked, highestSeason: { rank: "MASTERS_2", elo: 9250 } },
        fame,
      });
      expect(screen.queryByText(/시즌 최고/)).not.toBeInTheDocument();
    });

    it("엘로만 달라도 시즌 최고 줄을 보인다", () => {
      renderHero({
        ...player,
        ranked: { ...ranked, highestSeason: { rank: "MASTERS_2", elo: 9300 } },
        fame,
      });
      expect(screen.getByText("시즌 최고 마스터 II 9,300")).toBeInTheDocument();
    });

    it("랭크가 null 이면 기록 없음이다", () => {
      renderHero({
        ...player,
        ranked: {
          seasonId: 51,
          current: { rank: null, elo: 0 },
          highestSeason: { rank: null, elo: 0 },
          highestAllTime: { rank: null, elo: 0 },
        },
        fame,
      });
      expect(screen.getAllByText("기록 없음")).toHaveLength(2);
      expect(screen.queryByText(/시즌 최고/)).not.toBeInTheDocument();
    });

    it("현재가 null 이고 시즌 최고가 있으면 기록 없음과 시즌 최고 줄을 함께 보인다", () => {
      renderHero({
        ...player,
        ranked: { ...ranked, current: { rank: null, elo: 0 } },
        fame,
      });
      expect(screen.getAllByText("기록 없음")).toHaveLength(1);
      expect(screen.getByText("시즌 최고 마스터 III 9,512")).toBeInTheDocument();
    });

    it("명성을 그림과 한국어 등급 이름과 점수로 보인다", () => {
      const { container } = renderHero({ ...player, ranked, fame });
      expect(screen.getByText("태양 명성 II")).toBeInTheDocument();
      expect(screen.getByText("66,242")).toBeInTheDocument();
      expect(
        container.querySelector('img[src="https://cdn.test/player/icon/28000402.png"]'),
      ).not.toBeNull();
    });

    it("명성 점수가 0 이면 아직 명성 없음이다", () => {
      const { container } = renderHero({
        ...player,
        ranked,
        fame: { ...fame, fame: 0, tierName: "GLOBAL FAME I", tier: "GLOBAL", tierLevel: 1 },
      });
      expect(screen.getByText("아직 명성 없음")).toBeInTheDocument();
      expect(screen.queryByText("글로벌 명성 I")).not.toBeInTheDocument();
      expect(
        container.querySelector('img[src="https://cdn.test/player/icon/28000402.png"]'),
      ).toBeNull();
    });

    it("그림 주소가 없으면 이름과 점수만 보인다", () => {
      const { container } = renderHero({ ...player, ranked, fame: { ...fame, tierImageUrl: null } });
      expect(screen.getByText("태양 명성 II")).toBeInTheDocument();
      expect(screen.getByText("66,242")).toBeInTheDocument();
      expect(container.querySelector("img[src*='28000402']")).toBeNull();
    });

    it("등급을 모르면 원문 이름을 보인다", () => {
      const unknown: PlayerFame = {
        fame: 400000,
        tierName: "COSMIC FAME I",
        tier: null,
        tierLevel: null,
        tierImageUrl: null,
      };
      const { unmount } = renderHero({ ...player, ranked, fame: unknown });
      expect(screen.getByText("COSMIC FAME I")).toBeInTheDocument();
      expect(screen.getByText("400,000")).toBeInTheDocument();
      unmount();
      renderHero({
        ...player,
        ranked,
        fame: { ...unknown, tier: "COSMIC" as FameTier, tierLevel: 1 },
      });
      expect(screen.getByText("COSMIC FAME I")).toBeInTheDocument();
      expect(screen.getByText("400,000")).toBeInTheDocument();
    });
  });
});
