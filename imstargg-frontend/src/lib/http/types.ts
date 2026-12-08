export interface ListResponse<T> {
  content: T[];
}

export interface SliceResponse<T> {
  content: T[];
  hasNext: boolean;
}

