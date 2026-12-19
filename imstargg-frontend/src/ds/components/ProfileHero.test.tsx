import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { ProfileHero, ProfileRecord, ProfileSub } from "./ProfileHero";

const base = { name: "HelloWorld", titleId: "t", face: <i />, tagline: <span>#TAG</span>, renewal: <button type="button">갱신</button>, records: null };

describe("ProfileHero", () => {
  it("이름(h1)이 섹션의 이름이고, 띠 안쪽만 어두운 테마다(기록 띠는 쪽의 테마)", () => {
    render(<ProfileHero {...base} records={<ProfileRecord label="트로피" value="36,670" />} />);
    const section = screen.getByRole("region", { name: "HelloWorld" });
    const dark = section.querySelector("[data-theme='dark']")!;
    expect(dark).toContainElement(screen.getByRole("heading", { level: 1 }));
    expect(dark).toContainElement(screen.getByRole("button", { name: "갱신" }));
    expect(dark).not.toContainElement(screen.getByText("36,670"));
  });

  it("아래 줄은 있을 때만, 1024 미만에만 둔다", () => {
    const { container, rerender } = render(<ProfileHero {...base} />);
    expect(container.querySelector(".isg-profile__lines")).toBeNull();
    rerender(<ProfileHero {...base} lines={<p>줄</p>} />);
    expect(container.querySelector(".isg-profile__lines")).toHaveClass("isg-profile__narrow");
  });

  it("기록 칸: 이름(dt) · 값(dd, 꾸밈 그림과 딸린 수) · 작은 줄(dd)", () => {
    const { container } = render(
      <dl>
        <ProfileRecord rank label="경쟁전" value="마스터 II" iconUrl="/r.png" aside="9,250" asideWide>
          <ProfileSub narrow>9,250</ProfileSub>
          <ProfileSub join>
            <span>상위 1.00%</span>
            <span>최고 1</span>
          </ProfileSub>
        </ProfileRecord>
      </dl>,
    );
    const cell = container.querySelector(".isg-profile__record")!;
    expect(cell).toHaveClass("isg-profile__record--rank");
    expect(cell.querySelector("dt")).toHaveTextContent("경쟁전");
    expect(cell.querySelector("img.isg-profile__rank")).toHaveAttribute("alt", "");
    expect(cell.querySelector(".isg-profile__aside")).toHaveClass("isg-profile__wide");
    const subs = cell.querySelectorAll("dd.isg-profile__sub");
    expect(subs[0]).toHaveClass("isg-profile__narrow");
    expect(subs[1]).toHaveClass("isg-profile__sub--join");
  });
});
