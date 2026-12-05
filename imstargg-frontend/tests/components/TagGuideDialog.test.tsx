import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { TagGuideDialog } from "@/components/shared/TagGuideDialog";

async function openGuide(kind: "player" | "club") {
  render(<TagGuideDialog kind={kind} />);
  await userEvent.click(screen.getByRole("button", { name: "태그 찾는 법" }));
  return screen.getByRole("dialog", { name: "태그 찾는 법" });
}

describe("TagGuideDialog", () => {
  it("플레이어 쪽에서 열면 플레이어 태그 단계부터 보여 준다", async () => {
    await openGuide("player");

    expect(screen.getByRole("tab", { name: "플레이어 태그" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByText("로비 왼쪽 위 프로필을 눌러요")).toBeInTheDocument();
    expect(screen.getByAltText("프로필 화면의 프로필 사진 아래에 있는 플레이어 태그")).toBeInTheDocument();
  });

  it("클럽 쪽에서 열면 클럽 태그 단계부터 보여 준다", async () => {
    await openGuide("club");

    expect(screen.getByRole("tab", { name: "클럽 태그" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByText("로비 오른쪽 클럽을 눌러요")).toBeInTheDocument();
    expect(screen.getByText("오른쪽 위 인원수를 눌러요")).toBeInTheDocument();
    expect(screen.getByAltText("클럽 정보 화면의 클럽 태그")).toBeInTheDocument();
  });

  it("탭을 바꾸면 다른 태그의 단계를 보여 준다", async () => {
    await openGuide("player");

    await userEvent.click(screen.getByRole("tab", { name: "클럽 태그" }));

    expect(screen.getByText("클럽 태그를 확인해요")).toBeInTheDocument();
  });
});
