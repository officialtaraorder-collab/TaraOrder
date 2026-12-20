import { createServerSupabaseClient } from "./server";
import type {
  StaffRole,
  StaffSessionResult,
  SupabaseClientResult,
  SupabaseUnavailableResult,
} from "./types";

const STAFF_ROLES = new Set<StaffRole>(["admin", "staff"]);

function isUnavailable(
  client: SupabaseClientResult,
): client is SupabaseUnavailableResult {
  return "status" in client && client.status === "unavailable";
}

export function isStaffRole(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const appMetadata = (value as {
    app_metadata?: { role?: unknown };
  }).app_metadata;
  const role = appMetadata?.role;
  return typeof role === "string" && STAFF_ROLES.has(role as StaffRole);
}

export function isAdminRole(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const appMetadata = (value as {
    app_metadata?: { role?: unknown };
  }).app_metadata;
  return appMetadata?.role === "admin";
}

export async function getStaffSession(): Promise<StaffSessionResult> {
  const client = await createServerSupabaseClient();
  if (isUnavailable(client)) {
    return client;
  }

  const { data, error } = await client.auth.getClaims();
  if (error || !data?.claims) {
    return {
      status: "unauthenticated",
      session: null,
      claims: null,
      role: null,
    };
  }

  const claims = data.claims as Record<string, unknown>;
  const appMetadata = claims.app_metadata;
  const role =
    appMetadata &&
    typeof appMetadata === "object" &&
    "role" in appMetadata &&
    typeof (appMetadata as { role?: unknown }).role === "string"
      ? ((appMetadata as { role: string }).role as StaffRole)
      : null;

  return {
    status: "authenticated",
    session: claims,
    claims,
    role: role && isStaffRole(claims) ? role : null,
  };
}
