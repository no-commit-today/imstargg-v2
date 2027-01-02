import { useCallback, useRef, useState, type ReactNode } from "react";
import { FlatList, StyleSheet, useWindowDimensions, View, type HostInstance, type ListRenderItemInfo } from "react-native";
import type { MatchupRow } from "@/domains/statistics/matchupRows";
import { Button } from "~/ds/Button";
import { Card } from "~/ds/Card";
import { Dialog } from "~/ds/Dialog";
import { useDelayed } from "~/ds/motion";
import { Skeleton } from "~/ds/Skeleton";
import { StateView } from "~/ds/StateView";
import { NameCell } from "~/ds/table/cells";
import type { TableColumn } from "~/ds/table/columns";
import { TableHead } from "~/ds/table/TableHead";
import { TableRow } from "~/ds/table/TableRow";
import { motion, sizes } from "~/ds/tokens";
import type { Retry } from "~/platform/useRetry";
import { CardFailure } from "./CardFailure";
import { MatchupLine } from "./MatchupLine";
import type { MatchupColumn } from "./matchupView";

/** 카드에 보이는 줄. 나머지는 [전체 보기]의 창에 있다. */
const CARD_ROWS = 5;

type Props = {
  title: string;
  /** [전체 보기]로 여는 창의 제목. */
  dialogTitle: string;
  /** 같은 열이면 같은 객체를 준다. 줄이 다시 그려지지 않는다. */
  columns: readonly TableColumn<MatchupColumn>[];
  /** 거르고 정렬한 줄 모두. 아직 없으면 undefined. */
  rows: readonly MatchupRow[] | undefined;
  /** 다른 조건을 받는 동안 앞 조건의 줄을 보인다. */
  busy: boolean;
  retry: Pick<Retry<unknown>, "offline" | "failed" | "retrying" | "retry">;
};

/** 상대나 조합의 카드. 앞 다섯 줄이고, 더 있으면 [전체 보기]가 창으로 연다. */
export function MatchupCard({ title, dialogTitle, columns, rows, busy, retry }: Props): ReactNode {
  const dim = useDelayed(busy, motion["delay-busy"]);
  if (retry.offline || retry.failed) return <Card flush title={title}><CardFailure {...retry} /></Card>;
  // 앞 조건이 비었어도 받는 동안에는 부족하다고 하지 않는다
  if (!rows || (busy && rows.length === 0)) return <Card flush title={title} action={<ShowAllPlace />}><WaitingRows columns={columns} /></Card>;
  if (rows.length === 0) return <Card flush title={title}><StateView type="insufficient" message="데이터가 부족해요" /></Card>;
  const shown = rows.slice(0, CARD_ROWS);
  return (
    <Card flush title={title} action={rows.length > CARD_ROWS ? <ShowAll title={title} dialogTitle={dialogTitle} columns={columns} rows={rows} busy={busy} dim={dim} /> : undefined}>
      <View aria-busy={busy}>
        <TableHead columns={columns} busy={busy} />
        {shown.map((row, i) => <MatchupLine key={row.key} columns={columns} row={row} dim={dim} last={i === shown.length - 1} />)}
      </View>
    </Card>
  );
}

const SHOW_ALL = "전체 보기";
const keyOf = ({ key }: MatchupRow) => key;

/** 거른 줄 모두를 창으로 여는 버튼. */
function ShowAll({ title, dialogTitle, columns, rows, busy, dim }: Pick<Props, "title" | "dialogTitle" | "columns" | "busy"> & { rows: readonly MatchupRow[]; dim: boolean }) {
  const opener = useRef<HostInstance>(null);
  const [open, setOpen] = useState(false);
  // 처음 그린 줄만큼만 창이 높다. 화면보다 적게 그리면 열리자마자 창이 자란다
  const filled = Math.ceil(useWindowDimensions().height / sizes["row-h-mobile"]);
  const renderRow = useCallback(({ item }: ListRenderItemInfo<MatchupRow>) => <MatchupLine columns={columns} row={item} dim={dim} named />, [columns, dim]);
  return (
    <>
      <Button ref={opener} variant="text" label={`${title} ${SHOW_ALL}`} onPress={() => setOpen(true)}>{SHOW_ALL}</Button>
      {open ? (
        <Dialog table title={dialogTitle} opener={opener} onClose={() => setOpen(false)}>
          <TableHead columns={columns} busy={busy} />
          <FlatList data={rows} keyExtractor={keyOf} renderItem={renderRow} initialNumToRender={filled} style={styles.list} />
        </Dialog>
      ) : null}
    </>
  );
}

const ignore = () => undefined;

/** 받는 동안 비워 두는 버튼의 자리. 높이뿐 아니라 폭도 있어야 긴 제목이 버튼과 함께 두 줄로 꺾이며 아래를 밀지 않는다. */
const ShowAllPlace = () => (
  <View aria-hidden collapsable={false} style={styles.unseen}>
    <Button variant="text" onPress={ignore}>{SHOW_ALL}</Button>
  </View>
);

/** 줄마다의 이름의 폭. 좁은 화면에서는 이름 칸까지만 넓어진다. */
const WAITING_NAMES = [72, 90, 56, 84, 64];

/** 표의 다섯 줄. 머리는 진짜다. */
function WaitingRows({ columns }: Pick<Props, "columns">) {
  return (
    <View testID="waiting-matchups" aria-busy>
      <TableHead columns={columns} />
      {WAITING_NAMES.map((maxWidth, i) => (
        <TableRow
          key={i}
          columns={columns}
          last={i === WAITING_NAMES.length - 1}
          cells={{
            name: <NameCell leading={<Skeleton shape="portrait" />} name={<View style={{ maxWidth }}><Skeleton /></View>} />,
            winRate: <Skeleton width={44} />,
            battles: <Skeleton width={52} />,
          }}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  // 창보다 짧은 표는 창을 다 채우지 않는다
  list: { flexGrow: 0 },
  unseen: { opacity: 0, pointerEvents: "none" },
});
