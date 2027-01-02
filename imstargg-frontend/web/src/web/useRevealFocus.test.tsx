import { useState } from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRevealFocus } from "./useRevealFocus";

function List({ total, page }: { total: number; page: number }) {
  const [visible, setVisible] = useState(page);
  const { linkRef, revealFrom } = useRevealFocus();
  const items = Array.from({ length: Math.min(visible, total) }, (_, i) => i);
  return (
    <>
      <ul>
        {items.map((i) => (
          <li key={i}>
            <a ref={linkRef(i)} href={`#${i}`}>{`행 ${i}`}</a>
          </li>
        ))}
      </ul>
      {visible < total ? (
        <button
          type="button"
          onClick={() => {
            revealFrom(visible);
            setVisible(visible + page);
          }}
        >
          더 보기
        </button>
      ) : null}
    </>
  );
}

describe("useRevealFocus", () => {
  it("더 보기 뒤 새로 보인 첫 행으로 포커스를 옮긴다, 단추가 사라져도", async () => {
    const user = userEvent.setup();
    render(<List total={5} page={2} />);
    await user.click(screen.getByRole("button", { name: "더 보기" }));
    expect(screen.getByRole("link", { name: "행 2" })).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "더 보기" }));
    expect(screen.getByRole("link", { name: "행 4" })).toHaveFocus();
    expect(screen.queryByRole("button", { name: "더 보기" })).toBeNull();
  });
});
