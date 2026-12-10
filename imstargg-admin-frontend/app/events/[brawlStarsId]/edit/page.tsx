"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getEvents, updateEventMessages, failureMessage } from "@/lib/api";
import type { BattleEvent } from "@/lib/types";
import { toast } from "sonner";
import { LoadFailed } from "@/components/load-failed";
import { useLoad } from "@/hooks/use-load";

// 입력은 처음 받은 값으로 이 카드가 든다. 저장 뒤 다시 불러와도 입력을 덮지 않는다.
function MessagesCard({ event, onSaved }: { event: BattleEvent; onSaved: () => void }) {
  const [ko, setKo] = useState(event.mapNames.KOREAN || "");
  const [en, setEn] = useState(event.mapNames.ENGLISH || "");

  const handleSave = async () => {
    try {
      await updateEventMessages(event.brawlStarsId, { KOREAN: ko, ENGLISH: en });
      toast.success("맵 이름이 저장되었습니다.");
      onSaved();
    } catch (e) {
      toast.error(failureMessage(e, "저장에 실패했습니다."));
    }
  };

  return (
    <Card>
      <CardHeader><CardTitle>맵 이름 번역</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <div>
          <Label>맵 이름 (KO)</Label>
          <Input value={ko} onChange={(e) => setKo(e.target.value)} />
        </div>
        <div>
          <Label>맵 이름 (EN)</Label>
          <Input value={en} onChange={(e) => setEn(e.target.value)} />
        </div>
        <Button onClick={handleSave}>저장</Button>
      </CardContent>
    </Card>
  );
}

export default function EventEditPage() {
  const params = useParams();
  const brawlStarsId = Number(params.brawlStarsId);
  const { data: events, failed, reload } = useLoad(getEvents);

  if (failed && !events) return <LoadFailed onRetry={reload} />;
  if (!events) return <p>로딩 중...</p>;
  const event = events.find((e) => e.brawlStarsId === brawlStarsId);
  if (!event) return <p>이벤트 {params.brawlStarsId} 을(를) 찾을 수 없습니다.</p>;

  return (
    <>
      <h2 className="mb-4 text-2xl font-bold">이벤트 편집 - {brawlStarsId}</h2>

      <div className="space-y-6">
        <Card>
          <CardHeader><CardTitle>기본 정보</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>BrawlStars ID: {event.brawlStarsId}</p>
            <p>모드: {event.modeBrawlStarsName || "-"}</p>
            <p>맵 이름: {event.mapName || "-"}</p>
          </CardContent>
        </Card>

        <MessagesCard key={event.brawlStarsId} event={event} onSaved={reload} />
      </div>
    </>
  );
}
