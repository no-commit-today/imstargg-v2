"use client";

import { useRouter, useSearchParams } from "next/navigation";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FEEDBACK_RATING_LABELS, FEEDBACK_RATINGS } from "@/lib/types";

const ALL = "ALL";

const RATINGS = [ALL, ...FEEDBACK_RATINGS] as const;
const CHECKED_OPTIONS = [ALL, "false", "true"] as const;

const RATING_LABELS: Record<(typeof RATINGS)[number], string> = {
  [ALL]: "만족도 (전체)",
  ...FEEDBACK_RATING_LABELS,
};

const CHECKED_LABELS: Record<string, string> = {
  [ALL]: "상태 (전체)",
  true: "체크됨",
  false: "미체크",
};

export function FeedbackFilters() {
  const router = useRouter();
  const params = useSearchParams();

  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params?.toString() ?? "");
    if (value === ALL) next.delete(key);
    else next.set(key, value);
    next.delete("page");
    router.replace(`/feedbacks?${next.toString()}`);
  };

  const rating = params?.get("rating") ?? ALL;
  const checked = params?.get("checked") ?? ALL;

  return (
    <div className="flex gap-2">
      <Select value={rating} onValueChange={(v) => update("rating", v ?? ALL)}>
        <SelectTrigger className="w-44">
          <SelectValue placeholder={RATING_LABELS[ALL]} />
        </SelectTrigger>
        <SelectContent>
          {RATINGS.map((r) => (
            <SelectItem key={r} value={r}>
              {RATING_LABELS[r]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={checked} onValueChange={(v) => update("checked", v ?? ALL)}>
        <SelectTrigger className="w-36">
          <SelectValue placeholder={CHECKED_LABELS[ALL]} />
        </SelectTrigger>
        <SelectContent>
          {CHECKED_OPTIONS.map((c) => (
            <SelectItem key={c} value={c}>
              {CHECKED_LABELS[c]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
