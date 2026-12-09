"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getGears, updateGearMessages, uploadGearImage, failureMessage } from "@/lib/api";
import type { Gear } from "@/lib/types";
import { toast } from "sonner";
import { ImageUploadField } from "@/components/image-upload-field";
import { LoadFailed } from "@/components/load-failed";
import { useLoad } from "@/hooks/use-load";

// 입력은 처음 받은 값으로 이 카드가 든다. 다른 카드가 다시 불러와도 저장하지 않은 입력이 남는다.
function MessagesCard({ gear, onSaved }: { gear: Gear; onSaved: () => void }) {
  const [ko, setKo] = useState(gear.names.KOREAN || "");
  const [en, setEn] = useState(gear.names.ENGLISH || "");

  const handleSave = async () => {
    try {
      await updateGearMessages(gear.brawlStarsId, { KOREAN: ko, ENGLISH: en });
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

export default function GearEditPage() {
  const params = useParams();
  const brawlStarsId = Number(params.brawlStarsId);
  const { data: gears, failed, reload } = useLoad(getGears);

  if (failed && !gears) return <LoadFailed onRetry={reload} />;
  if (!gears) return <p>로딩 중...</p>;
  const gear = gears.find((g) => g.brawlStarsId === brawlStarsId);
  if (!gear) return <p>기어 {params.brawlStarsId} 을(를) 찾을 수 없습니다.</p>;

  return (
    <>
      <h2 className="mb-4 text-2xl font-bold">기어 편집 - {brawlStarsId}</h2>

      <div className="space-y-6">
        <Card>
          <CardHeader><CardTitle>기본 정보</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>BrawlStars ID: {gear.brawlStarsId}</p>
            <p>Rarity: {gear.rarity}</p>
          </CardContent>
        </Card>

        <MessagesCard key={gear.brawlStarsId} gear={gear} onSaved={reload} />

        <Card>
          <CardHeader><CardTitle>이미지</CardTitle></CardHeader>
          <CardContent>
            <ImageUploadField
              currentImageUrl={gear.imageUrl}
              onUpload={(file) => uploadGearImage(brawlStarsId, file)}
              onUploaded={reload}
            />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
