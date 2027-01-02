import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Dialog } from "./Dialog";

afterEach(() => {
  vi.restoreAllMocks();
});

function WithTrigger({ wide, flush }: { wide?: boolean; flush?: boolean }) {
  return (
    <div>
      <Dialog
        title="콜트가 상대하기 어려운 브롤러"
        wide={wide}
        flush={flush}
        trigger={<button type="button">전체 보기</button>}
      >
        <p>본문</p>
        <button type="button">본문 버튼</button>
      </Dialog>
      <button type="button">바깥</button>
    </div>
  );
}

const opener = () => screen.getByRole("button", { name: "전체 보기" });

describe("Dialog — 넣는 것", () => {
  it("연 버튼에 aria-haspopup=dialog, 닫힌 동안은 창이 없다", () => {
    render(<WithTrigger />);
    expect(opener()).toHaveAttribute("aria-haspopup", "dialog");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("막 div.isg-scrim 안에 section.isg-dialog.isg-float[role=dialog][aria-modal=true][aria-labelledby]", async () => {
    const user = userEvent.setup();
    render(<WithTrigger />);
    await user.click(opener());
    const dialog = screen.getByRole("dialog", { name: "콜트가 상대하기 어려운 브롤러" });
    expect(dialog.tagName.toLowerCase()).toBe("section");
    expect(dialog).toHaveClass("isg-dialog", "isg-float");
    expect(dialog).not.toHaveClass("isg-dialog--wide");
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).not.toHaveAttribute("aria-describedby");
    expect(dialog.parentElement!.tagName.toLowerCase()).toBe("div");
    expect(dialog.parentElement).toHaveClass("isg-scrim");
  });

  it("머리 header.isg-dialog__head: h2.isg-dialog__title · 닫기 버튼(isg-btn isg-btn--icon, x, '닫기')", async () => {
    const user = userEvent.setup();
    render(<WithTrigger />);
    await user.click(opener());
    const dialog = screen.getByRole("dialog");
    const head = dialog.firstElementChild!;
    expect(head.tagName.toLowerCase()).toBe("header");
    expect(head).toHaveClass("isg-dialog__head");
    const title = within(head as HTMLElement).getByRole("heading", { level: 2 });
    expect(title).toHaveClass("isg-dialog__title");
    expect(title).toHaveTextContent("콜트가 상대하기 어려운 브롤러");
    expect(dialog.getAttribute("aria-labelledby")).toBe(title.id);
    const close = within(head as HTMLElement).getByRole("button", { name: "닫기" });
    expect(close).toHaveClass("isg-btn", "isg-btn--icon");
    expect(close.querySelector("svg")).toHaveClass("isg-icon", "lucide-x");
  });

  it("본문 div.isg-dialog__body, flush 면 isg-dialog__body--flush, wide 면 isg-dialog--wide", async () => {
    const user = userEvent.setup();
    render(<WithTrigger wide flush />);
    await user.click(opener());
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveClass("isg-dialog--wide");
    const body = dialog.children[1];
    expect(body).toHaveClass("isg-dialog__body", "isg-dialog__body--flush");
    expect(body).toHaveTextContent("본문");
  });

  it("본문이 밀리지 않으면 tabindex · region 을 달지 않는다", async () => {
    const user = userEvent.setup();
    render(<WithTrigger />);
    await user.click(opener());
    const body = screen.getByRole("dialog").querySelector(".isg-dialog__body")!;
    expect(body).not.toHaveAttribute("tabindex");
    expect(body).not.toHaveAttribute("role");
  });

  it("본문이 밀리면 tabindex=0 · role=region · aria-labelledby(제목)로 키보드로 민다", async () => {
    vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockImplementation(function (this: HTMLElement) {
      return this.classList.contains("isg-dialog__body") ? 800 : 0;
    });
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(function (this: HTMLElement) {
      return this.classList.contains("isg-dialog__body") ? 400 : 0;
    });
    const user = userEvent.setup();
    render(<WithTrigger />);
    await user.click(opener());
    const region = await screen.findByRole("region", { name: "콜트가 상대하기 어려운 브롤러" });
    expect(region).toHaveClass("isg-dialog__body");
    expect(region).toHaveAttribute("tabindex", "0");
  });
});

describe("Dialog — 동작", () => {
  it("열면 포커스가 창 안으로 들어가고, 창 밖으로 나가지 않는다", async () => {
    const user = userEvent.setup();
    render(<WithTrigger />);
    await user.click(opener());
    const dialog = screen.getByRole("dialog");
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    for (let i = 0; i < 4; i += 1) {
      await user.tab();
      expect(dialog.contains(document.activeElement)).toBe(true);
    }
  });

  it("닫기 버튼으로 닫고 연 버튼으로 포커스가 돌아온다", async () => {
    const user = userEvent.setup();
    render(<WithTrigger />);
    await user.click(opener());
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "닫기" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(opener()).toHaveFocus();
  });

  it("Esc 로 닫힌다", async () => {
    const user = userEvent.setup();
    render(<WithTrigger />);
    await user.click(opener());
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(opener()).toHaveFocus();
  });

  it("막을 누르면 닫힌다", async () => {
    const user = userEvent.setup();
    render(<WithTrigger />);
    await user.click(opener());
    const scrim = screen.getByRole("dialog").parentElement!;
    await user.click(scrim);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("창 안을 눌러도 닫히지 않는다", async () => {
    const user = userEvent.setup();
    render(<WithTrigger />);
    await user.click(opener());
    await user.click(screen.getByText("본문"));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("트리거 없이 제어해도(open · onOpenChange) 닫으면 열 때 포커스가 있던 곳으로 돌아간다", async () => {
    const user = userEvent.setup();
    function Controlled() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)}>
            피드백
          </button>
          <Dialog title="피드백" open={open} onOpenChange={setOpen}>
            <p>내용</p>
          </Dialog>
        </>
      );
    }
    render(<Controlled />);
    const button = screen.getByRole("button", { name: "피드백" });
    await user.click(button);
    expect(screen.getByRole("dialog", { name: "피드백" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(button).toHaveFocus();
  });
});
