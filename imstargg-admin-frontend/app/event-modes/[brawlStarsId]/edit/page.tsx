"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  getEventModes,
  updateEventModeMessages,
  updateEventModeCollectionType,
  uploadEventModeImage,
  failureMessage,
} from "@/lib/api";
import {
  COLLECTION_EVENT_MODE_TYPE_LABELS,
  type BattleEventMode,
  type CollectionEventModeType,
} from "@/lib/types";
import { toast } from "sonner";
import { ImageUploadField } from "@/components/image-upload-field";
import { LoadFailed } from "@/components/load-failed";
import { useLoad } from "@/hooks/use-load";

// Select 는 null 값을 담지 못하므로 "수집 안 함" 은 이 값으로 표현하고 저장할 때 null 로 바꾼다.
const NONE = "NONE";

const COLLECTION_TYPE_ITEMS: Record<string, string> = {
  [NONE]: "수집 안 함",
  ...COLLECTION_EVENT_MODE_TYPE_LABELS,
};

// 아래 두 카드는 처음 받은 값으로 자기 입력을 든다. 한 카드에서 저장해 다시 불러와도
// 다른 카드에 입력만 하고 저장하지 않은 값이 서버 값으로 돌아가지 않는다.

function MessagesCard({ eventMode, onSaved }: { eventMode: BattleEventMode; onSaved: () => void }) {
  const [ko, setKo] = useState(eventMode.names.KOREAN || "");
  const [en, setEn] = useState(eventMode.names.ENGLISH || "");

  const handleSave = async () => {
    try {
      await updateEventModeMessages(eventMode.brawlStarsId, { KOREAN: ko, ENGLISH: en });
      toast.success("이름이 저장되었습니다.");
      onSaved();
    } catch (e) {
      toast.error(failureMessage(e, "저장에 실패했습니다."));
    }
  };

  return (
    <Card>
      <CardHeader><CardTitle>이름</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <div>
          <Label>이름 (KO)</Label>
          <Input value={ko} onChange={(e) => setKo(e.target.value)} />
        </div>
        <div>
          <Label>이름 (EN)</Label>
          <Input value={en} onChange={(e) => setEn(e.target.value)} />
        </div>
        <Button onClick={handleSave}>이름 저장</Button>
      </CardContent>
    </Card>
  );
}

function CollectionTypeCard({ eventMode, onSaved }: { eventMode: BattleEventMode; onSaved: () => void }) {
  const [collectionType, setCollectionType] = useState<string>(eventMode.collectionType ?? NONE);

  const handleSave = async () => {
    try {
      await updateEventModeCollectionType(
        eventMode.brawlStarsId,
        collectionType === NONE ? null : (collectionType as CollectionEventModeType),
      );
      toast.success(
        "통계 수집 유형이 저장되었습니다. 수집 서버에는 최대 5분 뒤 반영되고, 켠 모드의 통계는 다음 날 배치 뒤부터 보입니다.",
      );
      onSaved();
    } catch (e) {
      toast.error(failureMessage(e, "저장에 실패했습니다."));
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>통계 수집</CardTitle>
        <p className="text-sm text-muted-foreground">
          팀 구성이 다른 모드나, 듀얼처럼 한 명이 브롤러 여러 개를 내는 모드에 유형을 매기면 그 모드는 수집되지 않습니다.
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        <Select
          value={collectionType}
          items={COLLECTION_TYPE_ITEMS}
          onValueChange={(v) => setCollectionType(v ?? NONE)}
        >
          <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>
            {Object.entries(COLLECTION_TYPE_ITEMS).map(([value, label]) => (
              <SelectItem key={value} value={value}>{label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button onClick={handleSave}>저장</Button>
      </CardContent>
    </Card>
  );
}

export default function EventModeEditPage() {
  const params = useParams();
  const brawlStarsId = Number(params.brawlStarsId);
  const { data: eventModes, failed, reload } = useLoad(getEventModes);

  if (failed && !eventModes) return <LoadFailed onRetry={reload} />;
  if (!eventModes) return <p>로딩 중...</p>;
  const eventMode = eventModes.find((m) => m.brawlStarsId === brawlStarsId);
  if (!eventMode) return <p>이벤트 모드 {params.brawlStarsId} 을(를) 찾을 수 없습니다.</p>;

  return (
    <>
      <h2 className="mb-4 text-2xl font-bold">이벤트 모드 편집 - {brawlStarsId}</h2>

      <div className="space-y-6">
        <Card>
          <CardHeader><CardTitle>기본 정보</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>BrawlStars ID: {eventMode.brawlStarsId}</p>
            <p>BrawlStars Name: {eventMode.brawlStarsName}</p>
          </CardContent>
        </Card>

        <MessagesCard key={`messages-${eventMode.brawlStarsId}`} eventMode={eventMode} onSaved={reload} />

        <Card>
          <CardHeader><CardTitle>아이콘</CardTitle></CardHeader>
          <CardContent>
            <ImageUploadField
              currentImageUrl={eventMode.iconImageUrl}
              onUpload={(file) => uploadEventModeImage(brawlStarsId, file)}
              onUploaded={reload}
              emptyText="아이콘 없음"
              successMessage="아이콘이 업로드되었습니다."
            />
          </CardContent>
        </Card>

        <CollectionTypeCard key={`collection-${eventMode.brawlStarsId}`} eventMode={eventMode} onSaved={reload} />
      </div>
    </>
  );
}
