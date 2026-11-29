import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it } from "vitest";
import InfoPopover from "@/components/primitives/InfoPopover";

// Radix Popover 가 jsdom 에 없는 ResizeObserver 와 Pointer Capture API 를 요구한다
beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Object.assign(window.HTMLElement.prototype, {
    hasPointerCapture: () => false,
    setPointerCapture: () => {},
    releasePointerCapture: () => {},
    scrollIntoView: () => {},
  });
});

const HEALTH = "체력 6600";
const SPEED = "이동 속도 보통";

function renderPopovers() {
  render(
    <div>
      <InfoPopover label="체력" trigger={<span>HP</span>}>
        {HEALTH}
      </InfoPopover>
      <InfoPopover label="이동 속도" trigger={<span>SPD</span>}>
        {SPEED}
      </InfoPopover>
      <p>바깥</p>
    </div>,
  );
  return {
    health: screen.getByRole("button", { name: "체력" }),
    speed: screen.getByRole("button", { name: "이동 속도" }),
    outside: screen.getByText("바깥"),
  };
}

// 닫힘은 조금 늦게 온다. "닫히지 않는다"는 그보다 넉넉히 기다린 뒤에 본다.
function pause() {
  return new Promise((resolve) => setTimeout(resolve, 300));
}

async function expectGone(text: string) {
  await waitFor(() => expect(screen.queryByText(text)).not.toBeInTheDocument());
  await pause();
  expect(screen.queryByText(text)).not.toBeInTheDocument();
}

describe("InfoPopover", () => {
  it("버튼의 이름은 label 이다", () => {
    renderPopovers();
    expect(screen.getByRole("button", { name: "체력" })).toBeInTheDocument();
    expect(screen.queryByText(HEALTH)).not.toBeInTheDocument();
  });

  it("얹으면 내용이 보이고 나가면 사라진다", async () => {
    const user = userEvent.setup();
    const { health } = renderPopovers();

    await user.hover(health);
    expect(screen.getByText(HEALTH)).toBeInTheDocument();

    await user.unhover(health);
    await expectGone(HEALTH);
  });

  it("버튼에서 창으로 옮겨 가도 닫히지 않는다", async () => {
    const user = userEvent.setup();
    const { health } = renderPopovers();

    await user.hover(health);
    await user.unhover(health);
    await user.hover(screen.getByText(HEALTH));
    await pause();
    expect(screen.getByText(HEALTH)).toBeInTheDocument();

    await user.unhover(screen.getByText(HEALTH));
    await expectGone(HEALTH);
  });

  it("마우스로 눌러도 닫히지 않는다", async () => {
    const user = userEvent.setup();
    const { health } = renderPopovers();

    await user.click(health);
    await pause();
    expect(screen.getByText(HEALTH)).toBeInTheDocument();

    await user.click(health);
    await pause();
    expect(screen.getByText(HEALTH)).toBeInTheDocument();
  });

  it("터치로 누르면 열리고 다시 누르면 닫힌다", async () => {
    const user = userEvent.setup();
    const { health } = renderPopovers();

    await user.pointer([{ keys: "[TouchA]", target: health }]);
    await pause();
    expect(screen.getByText(HEALTH)).toBeInTheDocument();

    await user.pointer([{ keys: "[TouchA]", target: health }]);
    await expectGone(HEALTH);
  });

  it("바깥을 누르면 닫힌다", async () => {
    const user = userEvent.setup();
    const { health, outside } = renderPopovers();

    await user.pointer([{ keys: "[TouchA]", target: health }]);
    expect(screen.getByText(HEALTH)).toBeInTheDocument();

    await user.pointer([{ keys: "[TouchA]", target: outside }]);
    await expectGone(HEALTH);
  });

  it("다른 창을 열면 앞의 창이 닫힌다", async () => {
    const user = userEvent.setup();
    const { health, speed } = renderPopovers();

    await user.pointer([{ keys: "[TouchA]", target: health }]);
    expect(screen.getByText(HEALTH)).toBeInTheDocument();

    await user.pointer([{ keys: "[TouchA]", target: speed }]);
    await expectGone(HEALTH);
    expect(screen.getByText(SPEED)).toBeInTheDocument();
  });

  it("탭으로 포커스가 오면 열리고 Escape 로 닫힌다", async () => {
    const user = userEvent.setup();
    renderPopovers();

    await user.tab();
    expect(screen.getByText(HEALTH)).toBeInTheDocument();

    await user.keyboard("{Escape}");
    await expectGone(HEALTH);
  });

  it("포커스가 떠나면 닫힌다", async () => {
    const user = userEvent.setup();
    renderPopovers();

    await user.tab();
    expect(screen.getByText(HEALTH)).toBeInTheDocument();

    await user.tab();
    await expectGone(HEALTH);
    expect(screen.getByText(SPEED)).toBeInTheDocument();
  });

  it("열린 창의 이름은 label 이다", async () => {
    const user = userEvent.setup();
    const { health } = renderPopovers();

    await user.hover(health);
    expect(screen.getByRole("dialog", { name: "체력" })).toHaveTextContent(HEALTH);
  });

  it("열려도 포커스는 버튼에 남는다", async () => {
    const user = userEvent.setup();
    const { health } = renderPopovers();

    await user.tab();
    expect(screen.getByText(HEALTH)).toBeInTheDocument();
    await pause();
    expect(health).toHaveFocus();
  });
});
