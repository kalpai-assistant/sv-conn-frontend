/**
 * Admin call-masking hooks (SVC-504/505/506).
 *
 * Owns the `admin-call-masking.*` React Query keys and `useMutation` wrappers
 * that invalidate them. Siblings SVC-505 (records) and SVC-506 (DNC) add
 * their hooks here to keep the key space in one file.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api";
import type {
  AddNumberRequest,
  PoolListResponse,
  PoolRow,
  UpdatePoolStatusRequest,
} from "@/types/call-masking";

// Ops-glanceable pool refresh. Not WebSocket — add/disable are rare, and the
// utilization gauge only needs to lag the truth by ~10s.
const POOL_POLL_INTERVAL = 10_000;

const POOL_QUERY_KEY = ["admin-call-masking", "pool"] as const;

export function useAdminPool() {
  return useQuery<PoolListResponse>({
    queryKey: POOL_QUERY_KEY,
    queryFn: () => apiFetch<PoolListResponse>("/admin/call-masking/pool"),
    refetchInterval: POOL_POLL_INTERVAL,
    // Keep rows on screen while the refetch is in flight so the table doesn't
    // flash every 10 s.
    placeholderData: (prev) => prev,
  });
}

export function useAddPoolNumber() {
  const qc = useQueryClient();
  return useMutation<PoolRow, Error, AddNumberRequest>({
    mutationFn: (body) =>
      apiFetch<PoolRow>("/admin/call-masking/pool", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: POOL_QUERY_KEY }),
  });
}

export function useUpdatePoolStatus() {
  const qc = useQueryClient();
  return useMutation<PoolRow, Error, { id: string; body: UpdatePoolStatusRequest }>({
    mutationFn: ({ id, body }) =>
      apiFetch<PoolRow>(`/admin/call-masking/pool/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: POOL_QUERY_KEY }),
  });
}
