"use client";

import { useState, useCallback } from "react";
import { useParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ImageThumbnail } from "@/components/image-thumbnail";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  getBrawlerDetail,
  getGears,
  updateBrawlerMessages,
  uploadBrawlerImage,
  registerBrawlerBuffy,
  uploadBrawlerBuffyImage,
  deleteBrawlerBuffy,
  updateBrawlerGears,
  registerStarPower,
  updateStarPowerMessages,
  uploadStarPowerImage,
  registerGadget,
  updateGadgetMessages,
  uploadGadgetImage,
  registerHyperCharge,
  updateHyperChargeMessages,
  uploadHyperChargeImage,
  failureMessage,
} from "@/lib/api";
import type { BrawlerDetail, BuffyType, Gear, StarPower, Gadget, HyperCharge, Language } from "@/lib/types";
import { toast } from "sonner";
import { ImageUploadField } from "@/components/image-upload-field";
import { PendingImageInput } from "@/components/pending-image-input";
import { LoadFailed } from "@/components/load-failed";
import { useLoad } from "@/hooks/use-load";

const BUFFY_TYPES: BuffyType[] = ["GADGET", "STAR_POWER", "HYPER_CHARGE"];
const BUFFY_LABELS: Record<BuffyType, string> = {
  GADGET: "가젯 버피",
  STAR_POWER: "스타파워 버피",
  HYPER_CHARGE: "하이퍼차지 버피",
};

function SubItemRow({
  item,
  onSaveMessages,
  onUploadImage,
  onReload,
}: {
  item: StarPower | Gadget | HyperCharge;
  onSaveMessages: (messages: Record<Language, string>) => Promise<void>;
  onUploadImage: (file: File) => Promise<void>;
  onReload: () => void;
}) {
  const [ko, setKo] = useState(item.names.KOREAN || "");
  const [en, setEn] = useState(item.names.ENGLISH || "");

  const handleSave = async () => {
    try {
      await onSaveMessages({ KOREAN: ko, ENGLISH: en });
      toast.success("이름이 저장되었습니다.");
      onReload();
    } catch (e) {
      toast.error(failureMessage(e, "저장에 실패했습니다."));
    }
  };

  return (
    <div className="space-y-3 rounded-md border p-3">
      <p className="text-xs text-muted-foreground">ID {item.brawlStarsId}</p>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <Label>이름 (KO)</Label>
          <Input value={ko} onChange={(e) => setKo(e.target.value)} />
        </div>
        <div>
          <Label>이름 (EN)</Label>
          <Input value={en} onChange={(e) => setEn(e.target.value)} />
        </div>
      </div>
      <Button size="sm" onClick={handleSave}>이름 저장</Button>
      <div>
        <Label>이미지</Label>
        <ImageUploadField
          currentImageUrl={item.imageUrl}
          onUpload={onUploadImage}
          onUploaded={onReload}
          previewClassName="max-h-24"
        />
      </div>
    </div>
  );
}

function SubItemSection({
  title,
  items,
  onAdd,
  onSaveMessages,
  onUploadImage,
  onReload,
}: {
  title: string;
  items: (StarPower | Gadget | HyperCharge)[];
  onAdd: (brawlStarsId: number, messages: Record<Language, string>) => Promise<void>;
  onSaveMessages: (itemBrawlStarsId: number, messages: Record<Language, string>) => Promise<void>;
  onUploadImage: (itemBrawlStarsId: number, file: File) => Promise<void>;
  onReload: () => void;
}) {
  const [addOpen, setAddOpen] = useState(false);
  const [addId, setAddId] = useState("");
  const [addKo, setAddKo] = useState("");
  const [addEn, setAddEn] = useState("");
  const [addFile, setAddFile] = useState<File | null>(null);
  const [adding, setAdding] = useState(false);

  const resetAddForm = () => {
    setAddId("");
    setAddKo("");
    setAddEn("");
    setAddFile(null);
  };

  const handleAdd = async () => {
    const id = Number(addId);
    if (!id) {
      toast.error("BrawlStars ID를 입력해주세요.");
      return;
    }
    setAdding(true);
    try {
      await onAdd(id, { KOREAN: addKo, ENGLISH: addEn });
    } catch (e) {
      toast.error(failureMessage(e, "등록에 실패했습니다."));
      setAdding(false);
      return;
    }
    let imageFailed = false;
    if (addFile) {
      try {
        await onUploadImage(id, addFile);
      } catch (e) {
        imageFailed = true;
        toast.error(failureMessage(e, "등록됐지만 이미지 업로드에 실패했습니다. 아래 목록에서 다시 업로드하세요."));
      }
    }
    if (!imageFailed) toast.success("등록되었습니다.");
    setAdding(false);
    setAddOpen(false);
    resetAddForm();
    onReload();
  };

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle>
          {title} <span className="text-sm font-normal text-muted-foreground">· {items.length}</span>
        </CardTitle>
        <Dialog open={addOpen} onOpenChange={setAddOpen}>
          <DialogTrigger render={<Button size="sm" />}>{title} 추가</DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{title} 등록</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label>BrawlStars ID</Label>
                <Input type="number" value={addId} onChange={(e) => setAddId(e.target.value)} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label>이름 (KO)</Label>
                  <Input value={addKo} onChange={(e) => setAddKo(e.target.value)} />
                </div>
                <div>
                  <Label>이름 (EN)</Label>
                  <Input value={addEn} onChange={(e) => setAddEn(e.target.value)} />
                </div>
              </div>
              <div>
                <Label>이미지 (선택)</Label>
                <PendingImageInput file={addFile} onChange={setAddFile} />
              </div>
              <Button onClick={handleAdd} disabled={adding} className="w-full">
                {adding ? "등록 중..." : "등록"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent className="space-y-3">
        {items.length === 0 && (
          <p className="text-sm text-muted-foreground">등록된 항목이 없습니다.</p>
        )}
        {items.map((item) => (
          <SubItemRow
            key={item.brawlStarsId}
            item={item}
            onSaveMessages={(messages) => onSaveMessages(item.brawlStarsId, messages)}
            onUploadImage={(file) => onUploadImage(item.brawlStarsId, file)}
            onReload={onReload}
          />
        ))}
      </CardContent>
    </Card>
  );
}

// 아래 두 카드는 처음 받은 값으로 자기 입력을 든다(SubItemRow 와 같은 방식). 다른 카드에서 저장하거나
// 이미지를 올려 다시 불러와도, 입력만 하고 저장하지 않은 이름·기어 선택이 서버 값으로 돌아가지 않는다.

function BasicInfoCard({ detail, onReload }: { detail: BrawlerDetail; onReload: () => void }) {
  const [ko, setKo] = useState(detail.names.KOREAN || "");
  const [en, setEn] = useState(detail.names.ENGLISH || "");

  const handleSaveMessages = async () => {
    try {
      await updateBrawlerMessages(detail.brawlStarsId, { KOREAN: ko, ENGLISH: en });
      toast.success("이름이 저장되었습니다.");
      onReload();
    } catch (e) {
      toast.error(failureMessage(e, "저장에 실패했습니다."));
    }
  };

  return (
    <Card>
      <CardHeader><CardTitle>이름 · 기본정보</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          ID {detail.brawlStarsId} · {detail.rarity} · {detail.role}
        </p>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>이름 (KO)</Label>
            <Input value={ko} onChange={(e) => setKo(e.target.value)} />
          </div>
          <div>
            <Label>이름 (EN)</Label>
            <Input value={en} onChange={(e) => setEn(e.target.value)} />
          </div>
        </div>
        <Button onClick={handleSaveMessages}>이름 저장</Button>
        <div>
          <Label>메인 이미지</Label>
          <ImageUploadField
            currentImageUrl={detail.imageUrl}
            onUpload={(file) => uploadBrawlerImage(detail.brawlStarsId, file)}
            onUploaded={onReload}
          />
        </div>
      </CardContent>
    </Card>
  );
}

function GearLinkCard({
  detail,
  gears,
  gearsFailed,
  onRetryGears,
  onReload,
}: {
  detail: BrawlerDetail;
  gears: Gear[] | null;
  gearsFailed: boolean;
  onRetryGears: () => void;
  onReload: () => void;
}) {
  const [selectedGearIds, setSelectedGearIds] = useState<Set<number>>(
    () => new Set(detail.linkedGearBrawlStarsIds),
  );

  const handleSave = async () => {
    try {
      await updateBrawlerGears(detail.brawlStarsId, Array.from(selectedGearIds));
      toast.success("기어 연결이 저장되었습니다.");
      onReload();
    } catch (e) {
      toast.error(failureMessage(e, "저장에 실패했습니다."));
    }
  };

  const toggleGear = (gearId: number) => {
    setSelectedGearIds((prev) => {
      const next = new Set(prev);
      if (next.has(gearId)) next.delete(gearId);
      else next.add(gearId);
      return next;
    });
  };

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle>기어</CardTitle>
        <Button size="sm" onClick={handleSave} disabled={!gears}>기어 연결 저장</Button>
      </CardHeader>
      <CardContent>
        {gearsFailed && !gears && <LoadFailed onRetry={onRetryGears} />}
        <div className="flex flex-wrap gap-3">
          {(gears ?? []).map((gear) => {
            const selected = selectedGearIds.has(gear.brawlStarsId);
            return (
              <button
                key={gear.brawlStarsId}
                type="button"
                onClick={() => toggleGear(gear.brawlStarsId)}
                className={`flex w-20 flex-col items-center gap-1 rounded-md border p-2 ${
                  selected ? "border-primary ring-2 ring-primary" : "border-border"
                }`}
              >
                <ImageThumbnail url={gear.imageUrl} alt={gear.names.KOREAN || String(gear.brawlStarsId)} />
                <span className="w-full truncate text-center text-xs">
                  {gear.names.KOREAN || gear.brawlStarsId}
                </span>
                <span className="text-[10px] text-muted-foreground">{gear.rarity}</span>
              </button>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

export default function BrawlerDetailPage() {
  const params = useParams();
  const brawlStarsId = Number(params.brawlStarsId);
  const { data: detail, failed, reload: loadDetail } = useLoad(
    useCallback(() => getBrawlerDetail(brawlStarsId), [brawlStarsId]),
  );
  const { data: gears, failed: gearsFailed, reload: loadGears } = useLoad(getGears);
  const [buffyFiles, setBuffyFiles] = useState<Record<BuffyType, File | null>>({
    GADGET: null,
    STAR_POWER: null,
    HYPER_CHARGE: null,
  });

  if (failed && !detail) return <LoadFailed onRetry={loadDetail} />;
  if (!detail) return <p>로딩 중...</p>;

  const handleRegisterBuffy = async (type: BuffyType) => {
    try {
      await registerBrawlerBuffy(brawlStarsId, type);
    } catch (e) {
      toast.error(failureMessage(e, "등록에 실패했습니다."));
      return;
    }
    const file = buffyFiles[type];
    let imageFailed = false;
    if (file) {
      try {
        await uploadBrawlerBuffyImage(brawlStarsId, type, file);
      } catch {
        imageFailed = true;
        toast.error("등록됐지만 이미지 업로드에 실패했습니다. 이미지를 다시 업로드하세요.");
      }
    }
    if (!imageFailed) toast.success("버피가 등록되었습니다.");
    setBuffyFiles((prev) => ({ ...prev, [type]: null }));
    loadDetail();
  };

  const handleDeleteBuffy = async (type: BuffyType) => {
    if (!confirm(`${BUFFY_LABELS[type]}를 삭제할까요? 이미지도 함께 삭제됩니다.`)) return;
    try {
      await deleteBrawlerBuffy(brawlStarsId, type);
      toast.success("버피가 삭제되었습니다.");
      loadDetail();
    } catch (e) {
      toast.error(failureMessage(e, "삭제에 실패했습니다."));
    }
  };

  return (
    <>
      <h2 className="mb-4 text-2xl font-bold">브롤러 상세 - {brawlStarsId}</h2>

      <div className="max-w-3xl space-y-6">
        <BasicInfoCard key={`basic-${detail.brawlStarsId}`} detail={detail} onReload={loadDetail} />

        <GearLinkCard
          key={`gears-${detail.brawlStarsId}`}
          detail={detail}
          gears={gears}
          gearsFailed={gearsFailed}
          onRetryGears={loadGears}
          onReload={loadDetail}
        />

        <SubItemSection
          title="가젯"
          items={detail.gadgets}
          onAdd={async (id, messages) => {
            await registerGadget(brawlStarsId, id, messages);
          }}
          onSaveMessages={(itemId, messages) => updateGadgetMessages(brawlStarsId, itemId, messages)}
          onUploadImage={(itemId, file) => uploadGadgetImage(brawlStarsId, itemId, file)}
          onReload={loadDetail}
        />

        <SubItemSection
          title="스타파워"
          items={detail.starPowers}
          onAdd={async (id, messages) => {
            await registerStarPower(brawlStarsId, id, messages);
          }}
          onSaveMessages={(itemId, messages) => updateStarPowerMessages(brawlStarsId, itemId, messages)}
          onUploadImage={(itemId, file) => uploadStarPowerImage(brawlStarsId, itemId, file)}
          onReload={loadDetail}
        />

        <SubItemSection
          title="하이퍼차지"
          items={detail.hyperCharges}
          onAdd={async (id, messages) => {
            await registerHyperCharge(brawlStarsId, id, messages);
          }}
          onSaveMessages={(itemId, messages) => updateHyperChargeMessages(brawlStarsId, itemId, messages)}
          onUploadImage={(itemId, file) => uploadHyperChargeImage(brawlStarsId, itemId, file)}
          onReload={loadDetail}
        />

        <Card>
          <CardHeader><CardTitle>버피</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            {BUFFY_TYPES.map((type) => {
              const buffy = detail.buffies.find((b) => b.type === type);
              return (
                <div
                  key={type}
                  className="flex items-start gap-4 border-b pb-4 last:border-b-0 last:pb-0"
                >
                  <div className="flex-1 space-y-2">
                    <p className="text-sm font-medium">{BUFFY_LABELS[type]}</p>
                    {buffy ? (
                      <ImageUploadField
                        currentImageUrl={buffy.imageUrl}
                        onUpload={(file) => uploadBrawlerBuffyImage(brawlStarsId, type, file)}
                        onUploaded={loadDetail}
                        previewClassName="max-h-24"
                      />
                    ) : (
                      <PendingImageInput
                        file={buffyFiles[type]}
                        onChange={(f) => setBuffyFiles((prev) => ({ ...prev, [type]: f }))}
                      />
                    )}
                  </div>
                  <div className="pt-5">
                    {buffy ? (
                      <Button variant="outline" size="sm" onClick={() => handleDeleteBuffy(type)}>
                        삭제
                      </Button>
                    ) : (
                      <Button size="sm" onClick={() => handleRegisterBuffy(type)}>
                        등록
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
