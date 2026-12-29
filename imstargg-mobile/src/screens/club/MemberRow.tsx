import { memo, type ReactNode, type Ref } from "react";
import { View, type HostInstance } from "react-native";
import { clubMemberRoleLabel } from "@/domains/club/labels";
import type { ClubMember } from "@/domains/club/model";
import { formatNumber } from "@/lib/format";
import { BrawlerAvatar } from "~/ds/BrawlerAvatar";
import { useFontScale } from "~/ds/fontScale";
import { Skeleton } from "~/ds/Skeleton";
import { NameCell, NoValue, NumberCell } from "~/ds/table/cells";
import { TableRow } from "~/ds/table/TableRow";
import { Text } from "~/ds/Text";
import { space } from "~/ds/tokens";
import { MEMBER_COLUMNS, memberLabel } from "./clubView";

type Props = {
  member: ClubMember;
  /** 표의 끝 줄. 더 보기가 이어지면 아니다. */
  last: boolean;
  onPress: (tag: string) => void;
  /** 읽기 초점이 갈 줄. */
  ref?: Ref<HostInstance>;
};

/** 멤버 한 줄. 누르면 플레이어로 간다. */
export const MemberRow = memo(function MemberRow({ member, last, onPress, ref }: Props): ReactNode {
  const { tag, name, role, trophies, iconImageUrl } = member;
  const roleName = clubMemberRoleLabel(role);
  return (
    <TableRow
      ref={ref}
      columns={MEMBER_COLUMNS}
      label={memberLabel(member)}
      onPress={() => onPress(tag)}
      last={last}
      cells={{
        name: <NameCell leading={<BrawlerAvatar decorative type="player" name={name} imageUrl={iconImageUrl} />} name={name} sub={tag} />,
        role: roleName ? <Text type="body-compact" color="ink-2" lines={1}>{roleName}</Text> : <NoValue />,
        trophies: <NumberCell>{formatNumber(trophies)}</NumberCell>,
      }}
    />
  );
});

/** 멤버가 올 자리. `width` 는 이름의 폭이다. */
export function WaitingRow({ width, last }: { width: number; last: boolean }): ReactNode {
  const gap = space[6] * useFontScale();
  return (
    <TableRow
      columns={MEMBER_COLUMNS}
      last={last}
      cells={{
        name: (
          <NameCell
            leading={<Skeleton shape="avatar" />}
            name={
              <View style={{ gap }}>
                <Skeleton width={width} height={14} />
                <Skeleton width={72} height={12} />
              </View>
            }
          />
        ),
        role: <Skeleton width={40} />,
        trophies: <Skeleton width={48} />,
      }}
    />
  );
}
