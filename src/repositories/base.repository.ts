import type { ApiMeta } from "@/types/api.types";

export interface PaginatedResult<T> {
  items: T[];
  meta: ApiMeta;
}

export function buildPaginatedResult<T>(
  items: T[],
  total: number,
  page: number,
  limit: number,
): PaginatedResult<T> {
  return {
    items,
    meta: {
      page,
      limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    },
  };
}

export function getSkip(page: number, limit: number): number {
  return (page - 1) * limit;
}

/** Escapes user input before using it inside a RegExp. */
export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function searchFilter(search?: string): RegExp | undefined {
  return search ? new RegExp(escapeRegExp(search), "i") : undefined;
}
