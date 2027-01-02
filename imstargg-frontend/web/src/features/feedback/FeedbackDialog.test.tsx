import { beforeAll, describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../shared/tests/setup/msw";
import { renderWithProviders } from "../../../tests/setup/renderWithProviders";
import { FeedbackProvider } from "./FeedbackProvider";
import { useFeedbackDialog } from "./useFeedbackDialog";

// Radix RadioGroup 이 jsdom 에 없는 ResizeObserver 를 요구한다
beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

function Opener() {
  const { open } = useFeedbackDialog();
  return (
    <button type="button" onClick={open}>
      의견 보내기
    </button>
  );
}

function setup() {
  const user = userEvent.setup();
  renderWithProviders(
    <FeedbackProvider>
      <Opener />
    </FeedbackProvider>,
  );
  return user;
}

async function openDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "의견 보내기" }));
  return screen.findByRole("dialog", { name: "의견 보내기" });
}

describe("FeedbackDialog", () => {
  it("만족도와 본문이 없으면 보내기가 꺼져 있고, 고르고 쓰면 켜진다", async () => {
    const user = setup();
    const dialog = await openDialog(user);
    const send = within(dialog).getByRole("button", { name: "보내기" });
    expect(send).toBeDisabled();
    expect(within(dialog).getAllByRole("radio").map((r) => r.textContent)).toEqual([
      "매우 만족",
      "만족",
      "보통",
      "불만족",
      "매우 불만족",
    ]);

    await user.click(within(dialog).getByRole("radio", { name: "만족" }));
    expect(send).toBeDisabled();
    await user.type(within(dialog).getByRole("textbox", { name: "의견" }), "좋아요");
    expect(send).toBeEnabled();
    expect(within(dialog).getByText("3 / 2,000")).toBeInTheDocument();
    const textbox = within(dialog).getByRole("textbox", { name: "의견" });
    expect(textbox).toBeRequired();
    expect(textbox).toHaveAccessibleDescription("3 / 2,000");
  });

  it("공백뿐인 본문은 보낼 수 없다", async () => {
    const user = setup();
    const dialog = await openDialog(user);
    await user.click(within(dialog).getByRole("radio", { name: "보통" }));
    await user.type(within(dialog).getByRole("textbox", { name: "의견" }), "   ");
    expect(within(dialog).getByRole("button", { name: "보내기" })).toBeDisabled();
  });

  it("201 이면 본문을 담아 보내고 성공 문구를 알린다", async () => {
    let received: unknown = null;
    server.use(
      http.post("*/v1/feedback", async ({ request }) => {
        received = await request.json();
        return HttpResponse.json({ id: 7 }, { status: 201 });
      }),
    );
    const user = setup();
    const dialog = await openDialog(user);
    await user.click(within(dialog).getByRole("radio", { name: "매우 만족" }));
    await user.type(within(dialog).getByRole("textbox", { name: "의견" }), " 좋아요 ");
    await user.click(within(dialog).getByRole("button", { name: "보내기" }));

    const status = await within(dialog).findByText("의견을 보냈어요");
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(received).toEqual({ rating: "VERY_SATISFIED", content: "좋아요" });
    expect(within(dialog).queryByRole("button", { name: "보내기" })).not.toBeInTheDocument();
  });

  it("500 이면 실패 문구를 알리고 쓴 내용을 그대로 둔다", async () => {
    server.use(http.post("*/v1/feedback", () => HttpResponse.json({}, { status: 500 })));
    const user = setup();
    const dialog = await openDialog(user);
    await user.click(within(dialog).getByRole("radio", { name: "불만족" }));
    await user.type(within(dialog).getByRole("textbox", { name: "의견" }), "별로예요");
    await user.click(within(dialog).getByRole("button", { name: "보내기" }));

    const status = await within(dialog).findByText("의견을 보내지 못했어요");
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(within(dialog).getByRole("textbox", { name: "의견" })).toHaveValue("별로예요");
    expect(within(dialog).getByRole("radio", { name: "불만족" })).toBeChecked();
    expect(within(dialog).getByRole("button", { name: "보내기" })).toBeEnabled();
  });

  it("닫았다 다시 열면 비어 있다", async () => {
    const user = setup();
    let dialog = await openDialog(user);
    await user.click(within(dialog).getByRole("radio", { name: "만족" }));
    await user.type(within(dialog).getByRole("textbox", { name: "의견" }), "안녕");
    await user.click(within(dialog).getByRole("button", { name: "닫기" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    dialog = await openDialog(user);
    expect(within(dialog).getByRole("textbox", { name: "의견" })).toHaveValue("");
    expect(within(dialog).getByRole("radio", { name: "만족" })).not.toBeChecked();
  });
});
