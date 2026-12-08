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
import { getEvents, getEventModes, registerEvent, failureMessage } from "@/lib/api";
import { useLoad } from "@/hooks/use-load";
import { LoadFailed } from "@/components/load-failed";
import Link from "next/link";
import { toast } from "sonner";
import { formatKst } from "@/lib/format";

export default function EventListPage() {
  const { data: events, failed, reload: loadEvents } = useLoad(getEvents);
  const { data: eventModes, failed: eventModesFailed, reload: loadEventModes } = useLoad(getEventModes);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ brawlStarsId: "", modeBrawlStarsId: "", mapName: "", ko: "", en: "" });
  const [submitting, setSubmitting] = useState(false);

  const handleRegister = async () => {
    const id = Number(form.brawlStarsId);
    if (!id) {
      toast.error("BrawlStars ID를 입력해주세요.");
      return;
    }
    setSubmitting(true);
    try {
      await registerEvent({
        brawlStarsId: id,
        modeBrawlStarsId: form.modeBrawlStarsId ? Number(form.modeBrawlStarsId) : undefined,
        mapName: form.mapName || undefined,
        mapNames: { KOREAN: form.ko, ENGLISH: form.en },
      });
    } catch (e) {
      toast.error(failureMessage(e, "등록에 실패했습니다."));
      setSubmitting(false);
      return;
    }
    toast.success("이벤트가 등록되었습니다.");
    setSubmitting(false);
    setOpen(false);
    setForm({ brawlStarsId: "", modeBrawlStarsId: "", mapName: "", ko: "", en: "" });
    loadEvents();
  };

  return (
    <>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-2xl font-bold">이벤트 관리</h2>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger render={<Button />}>이벤트 등록</DialogTrigger>
          <DialogContent className="max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>이벤트 등록</DialogTitle>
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
                <Label>모드 (선택)</Label>
                {eventModesFailed && !eventModes && <LoadFailed onRetry={loadEventModes} />}
                <Select value={form.modeBrawlStarsId} onValueChange={(v) => setForm({ ...form, modeBrawlStarsId: v ?? "" })}>
                  <SelectTrigger><SelectValue placeholder="모드 선택" /></SelectTrigger>
                  <SelectContent>
                    {(eventModes ?? []).map((m) => (
                      <SelectItem key={m.brawlStarsId} value={String(m.brawlStarsId)}>
                        {m.brawlStarsName} ({m.brawlStarsId})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>맵 이름 (선택)</Label>
                <Input
                  value={form.mapName}
                  onChange={(e) => setForm({ ...form, mapName: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>맵 이름 (KO)</Label>
                  <Input value={form.ko} onChange={(e) => setForm({ ...form, ko: e.target.value })} />
                </div>
                <div>
                  <Label>맵 이름 (EN)</Label>
                  <Input value={form.en} onChange={(e) => setForm({ ...form, en: e.target.value })} />
                </div>
              </div>
              <Button onClick={handleRegister} className="w-full" disabled={submitting}>
                {submitting ? "등록 중..." : "등록"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {failed && <LoadFailed onRetry={loadEvents} />}
      {!events && !failed && <p className="text-sm text-muted-foreground">로딩 중...</p>}
      {events && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>BrawlStars ID</TableHead>
              <TableHead>모드</TableHead>
              <TableHead>맵 이름</TableHead>
              <TableHead>맵 이름 (KO)</TableHead>
              <TableHead>맵 이름 (EN)</TableHead>
              <TableHead>생성일</TableHead>
              <TableHead></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {events.map((e) => (
              <TableRow key={e.brawlStarsId}>
                <TableCell>{e.brawlStarsId}</TableCell>
                <TableCell>{e.modeBrawlStarsName || "-"}</TableCell>
                <TableCell>{e.mapName || "-"}</TableCell>
                <TableCell>{e.mapNames.KOREAN || "-"}</TableCell>
                <TableCell>{e.mapNames.ENGLISH || "-"}</TableCell>
                <TableCell>{e.createdAt ? formatKst(e.createdAt) : "-"}</TableCell>
                <TableCell>
                  <Link href={`/events/${e.brawlStarsId}/edit`}>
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
