import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { PageHead, SectionHead } from "./PageHead";

const ART = [
  { src: "/assets/colt_default.webp", height: 106 },
  { src: "/assets/spike_default.webp", height: 86 },
];

describe("PageHead", () => {
  it("제목(h1) · 설명 한 줄 · 전투 수 줄을 띠의 글 칸에 둔다", () => {
    const { container } = render(<PageHead title="브롤러" desc="브롤러를 누르면 볼 수 있어요" meta="1,284,302전투" art={ART} />);
    expect(screen.getByRole("heading", { level: 1, name: "브롤러" })).toHaveClass("isg-page-title");
    const text = container.querySelector(".isg-pagehead > .isg-pagehead__in > .isg-pagehead__text");
    expect(text?.querySelector("p.isg-pagehead__desc.data")).toHaveTextContent("브롤러를 누르면 볼 수 있어요");
    expect(text?.querySelector("p.isg-pagehead__meta")).toHaveTextContent("1,284,302전투");
  });

  it("통계가 준비 중이면 전투 수 줄을 두지 않는다", () => {
    const { container } = render(<PageHead title="이벤트" desc="설명" art={ART} />);
    expect(container.querySelector(".isg-pagehead__meta")).toBeNull();
  });

  it("그림은 꾸밈이다: 읽히지 않고, 1024 이상의 높이를 --h 로 받고, 보이지 않는 폭에서는 받지 않는다", () => {
    const { container } = render(<PageHead title="브롤러" desc="설명" art={ART} />);
    const art = container.querySelector(".isg-pagehead__art")!;
    expect(art).toHaveAttribute("aria-hidden", "true");
    const images = Array.from(art.querySelectorAll("img"));
    expect(images.map((img) => img.getAttribute("src"))).toEqual(ART.map((a) => a.src));
    expect(images.map((img) => img.style.getPropertyValue("--h"))).toEqual(["106px", "86px"]);
    for (const img of images) {
      expect(img).toHaveAttribute("alt", "");
      expect(img).toHaveAttribute("loading", "lazy");
    }
    // 미리 받기는 띠가 서는 폭에서만. React 가 head 로 올린다.
    const preloads = Array.from(document.head.querySelectorAll('link[rel="preload"][as="image"]'));
    expect(preloads.map((l) => l.getAttribute("href"))).toEqual(expect.arrayContaining(ART.map((a) => a.src)));
    for (const link of preloads) expect(link).toHaveAttribute("media", "(min-width: 744px)");
  });

  it("브롤러 목록은 744 이상에서만 보이는 머리다", () => {
    const { container, rerender } = render(<PageHead title="브롤러" desc="설명" art={ART} desktopOnly />);
    expect(container.querySelector(".isg-pagehead")).toHaveClass("isg-pagehead--desktop");
    rerender(<PageHead title="브롤러" desc="설명" art={ART} />);
    expect(container.querySelector(".isg-pagehead")).not.toHaveClass("isg-pagehead--desktop");
  });

  it("제목 앞의 그림은 제목 이름에 들지 않는다", () => {
    render(<PageHead title="트로피 랭킹" iconUrl="/assets/icon_leaderboards.png" desc="설명" art={ART} />);
    const heading = screen.getByRole("heading", { level: 1, name: "트로피 랭킹" });
    expect(heading.querySelector("img.isg-pagehead__icon")).toHaveAttribute("alt", "");
  });
});

describe("SectionHead", () => {
  it("절 제목(h2)과 설명 한 줄", () => {
    const { container } = render(<SectionHead id="now" title="현재 진행 중" desc="곧 끝나는 맵부터 보여요" />);
    expect(screen.getByRole("heading", { level: 2, name: "현재 진행 중" })).toHaveAttribute("id", "now");
    expect(container.querySelector(".isg-sectionhead > p")).toHaveTextContent("곧 끝나는 맵부터 보여요");
  });
});
