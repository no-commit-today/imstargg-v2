import { createContext, use, useLayoutEffect, useState, type ComponentProps, type ReactNode } from "react";
import { ScreenList } from "~/features/screen/ScreenList";

type RowsProps<Item> = Omit<ComponentProps<typeof ScreenList<Item>>, "menu" | "onRefresh">;

const EMPTY: RowsProps<unknown> = { data: [], keyExtractor: String, renderItem: () => null };
const PublishContext = createContext<(rows: RowsProps<unknown>) => void>(() => undefined);

type Props = {
  /** 탭의 머리 위에 늘 있는 것. */
  head: ReactNode;
  onRefresh: () => Promise<unknown>;
  /** 지금 탭. 그 안에서 TabRows 를 그린다. */
  children: ReactNode;
};

/**
 * 탭이 있는 화면. 목록은 화면에 하나이고 탭은 그 안의 줄만 준다.
 * 탭마다 목록을 두면 옮길 때 머리까지 새로 붙어, 내린 자리가 맨 위로 튀고 누른 탭의 읽기 초점과 그림이 사라진다.
 */
export function TabScreen({ head, onRefresh, children }: Props): ReactNode {
  const [rows, setRows] = useState(EMPTY);
  return (
    <>
      <PublishContext value={setRows}>{children}</PublishContext>
      <ScreenList menu={null} {...rows} head={<>{head}{rows.head}</>} onRefresh={onRefresh} />
    </>
  );
}

/** 탭의 줄. 스스로 그리지 않고 화면의 목록에 넘긴다. */
export function TabRows<Item>(rows: RowsProps<Item>): null {
  const publish = use(PublishContext);
  // 그리기 전에 넘긴다. 뒤에 넘기면 앞 탭의 줄이 한 번 비친다
  useLayoutEffect(() => publish(rows as unknown as RowsProps<unknown>));
  return null;
}
