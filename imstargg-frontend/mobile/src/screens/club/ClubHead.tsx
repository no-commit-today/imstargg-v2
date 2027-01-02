import type { ReactNode } from "react";
import { View } from "react-native";
import { clubTypeLabel } from "@/domains/club/labels";
import type { Club } from "@/domains/club/model";
import { BrawlerAvatar } from "~/ds/BrawlerAvatar";
import { Chip } from "~/ds/Chip";
import { Skeleton } from "~/ds/Skeleton";
import { Text } from "~/ds/Text";
import { ProfileHero, ProfileRecord, WaitingRecord } from "~/features/profile-hero/ProfileHero";
import { RenewalButton, RenewalStatus } from "~/features/renewal/RenewalButton";
import type { RenewalView } from "~/features/renewal/useRenewalView";
import { TagCopyButton } from "~/features/tag-copy/TagCopyButton";
import { clubRecords } from "./clubView";

type Props = {
  tag: string;
  /** 받는 중이면 undefined. */
  club: Club | undefined;
  renewal: RenewalView;
};

/** 클럽 화면의 머리. */
export function ClubHead({ tag, club, renewal }: Props): ReactNode {
  const shared = {
    tag,
    button: <RenewalButton type="club" view={renewal} />,
    status: (align: "left" | "right") => <RenewalStatus type="club" view={renewal} align={align} />,
  };
  const type = club ? clubTypeLabel(club.type) : null;
  return (
    <View aria-busy={!club}>
      {club ? (
        <ProfileHero
          {...shared}
          face={<BrawlerAvatar decorative type="club" size={64} name={club.name} imageUrl={club.badgeImageUrl} />}
          name={club.name}
          copy={<TagCopyButton tag={tag} />}
          chip={type ? <Chip>{type}</Chip> : null}
          records={recordsOf(club)}
        />
      ) : (
        <ProfileHero
          {...shared}
          face={<Skeleton shape="avatar" width={64} height={64} />}
          name={null}
          chip={<Skeleton width={84} height={20} />}
          records={[
            <WaitingRecord key="trophies" label="총 트로피" lines={[]} />,
            <WaitingRecord key="members" label="멤버" lines={[48]} />,
            <WaitingRecord key="average" label="평균 트로피" lines={[]} />,
            <WaitingRecord key="required" label="필요 트로피" lines={[]} />,
          ]}
        />
      )}
    </View>
  );
}

function recordsOf(club: Club): ReactNode[] {
  const { trophies, members, vacancies, average, required } = clubRecords(club);
  return [
    <ProfileRecord key="trophies" label="총 트로피" value={trophies} image="/assets/icon_trophy.webp" />,
    <ProfileRecord key="members" label="멤버" value={members}><Text type="caption" color="ink-2">{vacancies}</Text></ProfileRecord>,
    ...(average === null ? [] : [<ProfileRecord key="average" label="평균 트로피" value={average} />]),
    <ProfileRecord key="required" label="필요 트로피" value={required} />,
  ];
}
