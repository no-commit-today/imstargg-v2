import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TagGuideDialog } from "./TagGuideDialog";

describe("TagGuideDialog", () => {
  it("버튼을 누르면 '태그 찾는 법' 대화상자가 열리고 플레이어 태그부터 보인다", async () => {
    const user = userEvent.setup();
    render(<TagGuideDialog />);
    const opener = screen.getByRole("button", { name: "태그 찾는 법" });
    expect(opener).toHaveAttribute("aria-haspopup", "dialog");
    await user.click(opener);

    const dialog = await screen.findByRole("dialog", { name: "태그 찾는 법" });
    expect(within(dialog).getByRole("radio", { name: "플레이어 태그" })).toBeChecked();
    expect(within(dialog).getByText("로비 왼쪽 위 프로필을 눌러요")).toBeInTheDocument();
    expect(within(dialog).getAllByRole("img")).toHaveLength(2);
  });

  it("클럽 태그로 바꾸면 세 단계가 보인다", async () => {
    const user = userEvent.setup();
    render(<TagGuideDialog />);
    await user.click(screen.getByRole("button", { name: "태그 찾는 법" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("radio", { name: "클럽 태그" }));
    expect(within(dialog).getByText("클럽 태그를 확인해요")).toBeInTheDocument();
    expect(within(dialog).getAllByRole("img")).toHaveLength(3);
  });

  it("initialType 가 club 이면 클럽 태그부터 연다", async () => {
    const user = userEvent.setup();
    render(<TagGuideDialog initialType="club" />);
    await user.click(screen.getByRole("button", { name: "태그 찾는 법" }));
    expect(await screen.findByRole("radio", { name: "클럽 태그" })).toBeChecked();
  });

  it("트리거 슬롯을 바꿔 끼울 수 있다", async () => {
    const user = userEvent.setup();
    render(<TagGuideDialog trigger={<button type="button">도움말</button>} />);
    await user.click(screen.getByRole("button", { name: "도움말" }));
    expect(await screen.findByRole("dialog", { name: "태그 찾는 법" })).toBeInTheDocument();
  });
});
