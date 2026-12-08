"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getGears, registerGear, uploadGearImage, failureMessage } from "@/lib/api";
import { ImageThumbnail } from "@/components/image-thumbnail";
import { PendingImageInput } from "@/components/pending-image-input";
import { GEAR_RARITIES, type GearRarity } from "@/lib/types";
import { useLoad } from "@/hooks/use-load";
import { LoadFailed } from "@/components/load-failed";
import Link from "next/link";
import { toast } from "sonner";

export default function GearListPage() {
  const { data: gears, failed, reload: loadGears } = useLoad(getGears);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<{
    brawlStarsId: string;
    rarity: GearRarity | "";
    ko: string;
    en: string;
  }>({ brawlStarsId: "", rarity: "", ko: "", en: "" });
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const resetForm = () => {
    setForm({ brawlStarsId: "", rarity: "", ko: "", en: "" });
    setImageFile(null);
  };

  const handleRegister = async () => {
    const id = Number(form.brawlStarsId);
    if (!id || !form.rarity) {
      toast.error("ID와 rarity를 입력해주세요.");
      return;
    }
    setSubmitting(true);
    try {
      await registerGear({
        brawlStarsId: id,
        rarity: form.rarity,
        messages: { KOREAN: form.ko, ENGLISH: form.en },
      });
    } catch (e) {
      toast.error(failureMessage(e, "등록에 실패했습니다."));
      setSubmitting(false);
      return;
    }
    let imageFailed = false;
    if (imageFile) {
      try {
        await uploadGearImage(id, imageFile);
      } catch (e) {
        imageFailed = true;
        toast.error(failureMessage(e, "등록은 됐지만 이미지 업로드에 실패했습니다. 편집에서 다시 업로드하세요."));
      }
    }
    if (!imageFailed) toast.success("기어가 등록되었습니다.");
    setSubmitting(false);
    setOpen(false);
    resetForm();
    loadGears();
  };

  return (
    <>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-2xl font-bold">기어 관리</h2>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger render={<Button />}>기어 등록</DialogTrigger>
          <DialogContent className="max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>기어 등록</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label>BrawlStars ID</Label>
                <Input
                  type="number"
                  value={form.brawlStarsId}
                  onChange={(e) => setForm({ ...form, brawlStarsId: e.target.value })}
                />
              </div>
              <div>
                <Label>Rarity</Label>
                <Select value={form.rarity} onValueChange={(v) => setForm({ ...form, rarity: v ?? "" })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {GEAR_RARITIES.map((r) => (
                      <SelectItem key={r} value={r}>{r}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>이름 (KO)</Label>
                  <Input value={form.ko} onChange={(e) => setForm({ ...form, ko: e.target.value })} />
                </div>
                <div>
                  <Label>이름 (EN)</Label>
                  <Input value={form.en} onChange={(e) => setForm({ ...form, en: e.target.value })} />
                </div>
              </div>
              <div>
                <Label>이미지 (선택)</Label>
                <PendingImageInput file={imageFile} onChange={setImageFile} />
              </div>
              <Button onClick={handleRegister} className="w-full" disabled={submitting}>
                {submitting ? "등록 중..." : "등록"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {failed && <LoadFailed onRetry={loadGears} />}
      {!gears && !failed && <p className="text-sm text-muted-foreground">로딩 중...</p>}
      {gears && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>BrawlStars ID</TableHead>
              <TableHead>이름 (KO)</TableHead>
              <TableHead>이름 (EN)</TableHead>
              <TableHead>Rarity</TableHead>
              <TableHead>이미지</TableHead>
              <TableHead></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {gears.map((g) => (
              <TableRow key={g.brawlStarsId}>
                <TableCell>{g.brawlStarsId}</TableCell>
                <TableCell>{g.names.KOREAN || "-"}</TableCell>
                <TableCell>{g.names.ENGLISH || "-"}</TableCell>
                <TableCell>{g.rarity}</TableCell>
                <TableCell><ImageThumbnail url={g.imageUrl} alt={g.names.KOREAN || String(g.brawlStarsId)} /></TableCell>
                <TableCell>
                  <Link href={`/gears/${g.brawlStarsId}/edit`}>
                    <Button variant="outline" size="sm">편집</Button>
                  </Link>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </>
  );
}
