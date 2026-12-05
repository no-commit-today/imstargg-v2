"use client";

import Image from "next/image";
import { CircleQuestionMark } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type TagKind = "player" | "club";

interface GuideStep {
  caption: string;
  src: string;
  width: number;
  height: number;
  alt: string;
}

const STEPS: Record<TagKind, GuideStep[]> = {
  player: [
    {
      caption: "로비 왼쪽 위 프로필을 눌러요",
      src: "/assets/tag-guide/player-1.webp",
      width: 800,
      height: 400,
      alt: "브롤스타즈 로비 왼쪽 위의 프로필 버튼",
    },
    {
      caption: "프로필 사진 아래가 플레이어 태그예요",
      src: "/assets/tag-guide/player-2.webp",
      width: 600,
      height: 300,
      alt: "프로필 화면의 프로필 사진 아래에 있는 플레이어 태그",
    },
  ],
  club: [
    {
      caption: "로비 오른쪽 클럽을 눌러요",
      src: "/assets/tag-guide/club-1.webp",
      width: 760,
      height: 380,
      alt: "브롤스타즈 로비 오른쪽의 클럽 버튼",
    },
    {
      caption: "오른쪽 위 인원수를 눌러요",
      src: "/assets/tag-guide/club-2.webp",
      width: 680,
      height: 340,
      alt: "클럽 채팅 화면 오른쪽 위의 인원수 버튼",
    },
    {
      caption: "클럽 태그를 확인해요",
      src: "/assets/tag-guide/club-3.webp",
      width: 600,
      height: 300,
      alt: "클럽 정보 화면의 클럽 태그",
    },
  ],
};

function GuideSteps({ steps }: { steps: GuideStep[] }) {
  return (
    <ol className="m-0 flex list-none flex-col gap-4 p-0">
      {steps.map((step, i) => (
        <li key={step.src} className="flex flex-col gap-2">
          <p className="m-0 flex items-center gap-2 text-sm font-semibold text-[#14161B]">
            <span className="num inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-[#14161B] text-xs text-white">
              {i + 1}
            </span>
            {step.caption}
          </p>
          <Image
            src={step.src}
            width={step.width}
            height={step.height}
            alt={step.alt}
            unoptimized
            className="h-auto w-full rounded-lg border border-[#D8DCE5]"
          />
        </li>
      ))}
    </ol>
  );
}

export function TagGuideDialog({ kind }: { kind: TagKind }) {
  return (
    <Dialog>
      <DialogTrigger className="group">
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#5C6271] underline-offset-2 group-hover:text-[#14161B] group-hover:underline">
          <CircleQuestionMark className="size-3.5" aria-hidden />
          태그 찾는 법
        </span>
      </DialogTrigger>
      <DialogContent
        aria-describedby={undefined}
        className="max-h-[calc(100dvh-2rem)] gap-3 overflow-y-auto sm:max-w-md"
      >
        <DialogTitle>태그 찾는 법</DialogTitle>
        <Tabs defaultValue={kind}>
          <TabsList
            variant="line"
            className="h-10 w-full justify-start gap-4 border-b border-[#D8DCE5] px-0"
          >
            <TabsTrigger value="player" className="flex-none px-0">
              플레이어 태그
            </TabsTrigger>
            <TabsTrigger value="club" className="flex-none px-0">
              클럽 태그
            </TabsTrigger>
          </TabsList>
          <TabsContent value="player" className="pt-2">
            <GuideSteps steps={STEPS.player} />
          </TabsContent>
          <TabsContent value="club" className="pt-2">
            <GuideSteps steps={STEPS.club} />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
