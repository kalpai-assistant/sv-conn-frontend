/**
 * Admin call-masking API types (SVC-504/505/506).
 *
 * Defined here rather than regenerated into `api.ts` because `npm run
 * generate:api-types` requires a live backend at /openapi.json; pinning the
 * shape here keeps the admin UI typed without that dependency. Mirror of
 * `app/schemas/admin_call_masking.py`.
 */

export type VirtualNumberStatus = "active" | "disabled" | "retired";

export interface PoolCurrentMapping {
  booking_id: string;
  allocated_at: string;
  expires_at: string;
}

export interface PoolRow {
  id: string;
  e164: string;
  status: VirtualNumberStatus;
  added_at: string;
  notes: string | null;
  current_mapping: PoolCurrentMapping | null;
  calls_24h: number;
}

export interface PoolListResponse {
  numbers: PoolRow[];
  in_use: number;
  total: number;
  cap: number;
}

export interface AddNumberRequest {
  e164: string;
  notes?: string | null;
}

export interface UpdatePoolStatusRequest {
  status: VirtualNumberStatus;
  notes?: string | null;
}
