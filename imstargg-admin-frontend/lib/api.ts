import type {
  DashboardSummary,
  BrawlerListItem,
  BrawlerDetail,
  BuffyType,
  Gear,
  BattleEvent,
  BattleEventMode,
  Maintenance,
  CollectionEventModeType,
  BrawlerRarity,
  BrawlerRole,
  GearRarity,
  Language,
} from "./types";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";

export async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      ...(options?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...options?.headers,
    },
  });
  if (!res.ok) {
    throw new ApiError(res.status, await readProblemDetail(res));
  }
  const text = await res.text();
  if (!text) return undefined as T;
  return JSON.parse(text);
}

/** core-admin 이 problem details 의 `detail` 로 보낸 실패 이유를 담는다. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly detail: string | null,
  ) {
    super(detail ?? `API error: ${status}`);
    this.name = "ApiError";
  }
}

async function readProblemDetail(res: Response): Promise<string | null> {
  try {
    const body: unknown = JSON.parse(await res.text());
    if (typeof body === "object" && body !== null && "detail" in body && typeof body.detail === "string") {
      return body.detail;
    }
  } catch {
    // 본문이 비었거나 JSON 이 아니면 이유 없이 상태 코드만 남긴다
  }
  return null;
}

/** 화면 문구 뒤에 서버가 알려 준 실패 이유를 붙인다. */
export function failureMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError && error.detail ? `${fallback} ${error.detail}` : fallback;
}

// Dashboard
export const getDashboardSummary = () => request<DashboardSummary>("/dashboard/summary");

// Brawler
export const getBrawlers = () => request<BrawlerListItem[]>("/brawlers");

export const getBrawlerDetail = (brawlStarsId: number) =>
  request<BrawlerDetail>(`/brawlers/${brawlStarsId}`);

export const registerBrawler = (data: {
  brawlStarsId: number;
  rarity: BrawlerRarity;
  role: BrawlerRole;
  messages: Record<Language, string>;
  gearBrawlStarsIds: number[];
}) => request<void>("/brawlers", { method: "POST", body: JSON.stringify(data) });

export const updateBrawlerMessages = (brawlStarsId: number, messages: Record<Language, string>) =>
  request<void>(`/brawlers/${brawlStarsId}/messages`, {
    method: "PUT",
    body: JSON.stringify({ messages }),
  });

export const uploadBrawlerImage = (brawlStarsId: number, file: File) => {
  const formData = new FormData();
  formData.append("file", file);
  return request<void>(`/brawlers/${brawlStarsId}/image`, { method: "PUT", body: formData });
};

export const registerBrawlerBuffy = (brawlStarsId: number, type: BuffyType) =>
  request<void>(`/brawlers/${brawlStarsId}/buffies`, {
    method: "POST",
    body: JSON.stringify({ type }),
  });

export const uploadBrawlerBuffyImage = (brawlStarsId: number, type: BuffyType, file: File) => {
  const formData = new FormData();
  formData.append("file", file);
  return request<void>(`/brawlers/${brawlStarsId}/buffies/${type}/image`, {
    method: "PUT",
    body: formData,
  });
};

export const deleteBrawlerBuffy = (brawlStarsId: number, type: BuffyType) =>
  request<void>(`/brawlers/${brawlStarsId}/buffies/${type}`, { method: "DELETE" });

export const updateBrawlerGears = (brawlStarsId: number, gearBrawlStarsIds: number[]) =>
  request<void>(`/brawlers/${brawlStarsId}/gears`, {
    method: "PUT",
    body: JSON.stringify({ gearBrawlStarsIds }),
  });

export const registerStarPower = (
  brawlerBrawlStarsId: number,
  brawlStarsId: number,
  messages: Record<Language, string>,
) =>
  request<void>(`/brawlers/${brawlerBrawlStarsId}/star-powers`, {
    method: "POST",
    body: JSON.stringify({ brawlStarsId, messages }),
  });

export const updateStarPowerMessages = (
  brawlerBrawlStarsId: number,
  starPowerBrawlStarsId: number,
  messages: Record<Language, string>,
) =>
  request<void>(`/brawlers/${brawlerBrawlStarsId}/star-powers/${starPowerBrawlStarsId}/messages`, {
    method: "PUT",
    body: JSON.stringify({ messages }),
  });

export const uploadStarPowerImage = (
  brawlerBrawlStarsId: number,
  starPowerBrawlStarsId: number,
  file: File,
) => {
  const formData = new FormData();
  formData.append("file", file);
  return request<void>(
    `/brawlers/${brawlerBrawlStarsId}/star-powers/${starPowerBrawlStarsId}/image`,
    { method: "PUT", body: formData },
  );
};

export const registerGadget = (
  brawlerBrawlStarsId: number,
  brawlStarsId: number,
  messages: Record<Language, string>,
) =>
  request<void>(`/brawlers/${brawlerBrawlStarsId}/gadgets`, {
    method: "POST",
    body: JSON.stringify({ brawlStarsId, messages }),
  });

export const updateGadgetMessages = (
  brawlerBrawlStarsId: number,
  gadgetBrawlStarsId: number,
  messages: Record<Language, string>,
) =>
  request<void>(`/brawlers/${brawlerBrawlStarsId}/gadgets/${gadgetBrawlStarsId}/messages`, {
    method: "PUT",
    body: JSON.stringify({ messages }),
  });

export const uploadGadgetImage = (
  brawlerBrawlStarsId: number,
  gadgetBrawlStarsId: number,
  file: File,
) => {
  const formData = new FormData();
  formData.append("file", file);
  return request<void>(
    `/brawlers/${brawlerBrawlStarsId}/gadgets/${gadgetBrawlStarsId}/image`,
    { method: "PUT", body: formData },
  );
};

export const registerHyperCharge = (
  brawlerBrawlStarsId: number,
  brawlStarsId: number,
  messages: Record<Language, string>,
) =>
  request<void>(`/brawlers/${brawlerBrawlStarsId}/hyper-charges`, {
    method: "POST",
    body: JSON.stringify({ brawlStarsId, messages }),
  });

export const updateHyperChargeMessages = (
  brawlerBrawlStarsId: number,
  hyperChargeBrawlStarsId: number,
  messages: Record<Language, string>,
) =>
  request<void>(
    `/brawlers/${brawlerBrawlStarsId}/hyper-charges/${hyperChargeBrawlStarsId}/messages`,
    { method: "PUT", body: JSON.stringify({ messages }) },
  );

export const uploadHyperChargeImage = (
  brawlerBrawlStarsId: number,
  hyperChargeBrawlStarsId: number,
  file: File,
) => {
  const formData = new FormData();
  formData.append("file", file);
  return request<void>(
    `/brawlers/${brawlerBrawlStarsId}/hyper-charges/${hyperChargeBrawlStarsId}/image`,
    { method: "PUT", body: formData },
  );
};

// Gear
export const getGears = () => request<Gear[]>("/gears");

export const registerGear = (data: {
  brawlStarsId: number;
  rarity: GearRarity;
  messages: Record<Language, string>;
}) => request<void>("/gears", { method: "POST", body: JSON.stringify(data) });

export const updateGearMessages = (brawlStarsId: number, messages: Record<Language, string>) =>
  request<void>(`/gears/${brawlStarsId}/messages`, {
    method: "PUT",
    body: JSON.stringify({ messages }),
  });

export const uploadGearImage = (brawlStarsId: number, file: File) => {
  const formData = new FormData();
  formData.append("file", file);
  return request<void>(`/gears/${brawlStarsId}/image`, { method: "PUT", body: formData });
};

// Event
export const getEvents = () => request<BattleEvent[]>("/events");

export const registerEvent = (data: {
  brawlStarsId: number;
  modeBrawlStarsId?: number;
  mapName?: string;
  mapNames: Record<Language, string>;
}) => request<void>("/events", { method: "POST", body: JSON.stringify(data) });

export const updateEventMessages = (brawlStarsId: number, messages: Record<Language, string>) =>
  request<void>(`/events/${brawlStarsId}/messages`, {
    method: "PUT",
    body: JSON.stringify({ messages }),
  });

// Event Mode
export const getEventModes = () => request<BattleEventMode[]>("/event-modes");

export const registerEventMode = (data: {
  brawlStarsId: number;
  brawlStarsName: string;
  messages: Record<Language, string>;
}) => request<void>("/event-modes", { method: "POST", body: JSON.stringify(data) });

export const updateEventModeMessages = (brawlStarsId: number, messages: Record<Language, string>) =>
  request<void>(`/event-modes/${brawlStarsId}/messages`, {
    method: "PUT",
    body: JSON.stringify({ messages }),
  });

export const updateEventModeCollectionType = (brawlStarsId: number, type: CollectionEventModeType | null) =>
  request<void>(`/event-modes/${brawlStarsId}/collection-type`, {
    method: "PUT",
    body: JSON.stringify({ type }),
  });

export const uploadEventModeImage = (brawlStarsId: number, file: File) => {
  const formData = new FormData();
  formData.append("file", file);
  return request<void>(`/event-modes/${brawlStarsId}/image`, { method: "PUT", body: formData });
};

// Maintenance
export const getMaintenances = () => request<Maintenance[]>("/maintenances");

export const registerMaintenance = (data: { startTime: string; endTime: string }) =>
  request<void>("/maintenances", { method: "POST", body: JSON.stringify(data) });

export const deleteMaintenance = (id: number) =>
  request<void>(`/maintenances/${id}`, { method: "DELETE" });
