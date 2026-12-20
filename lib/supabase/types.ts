import type { SupabaseClient } from "@supabase/supabase-js";

export type SupabaseClientResult =
  | SupabaseClient
  | SupabaseUnavailableResult;

export type SupabaseUnavailableResult = {
  status: "unavailable";
  available: false;
  reason: "missing_credentials";
  message: "Supabase credentials are unavailable.";
};

export type StaffRole =
  | "admin"
  | "staff"
  | "kds"
  | "bar"
  | "kitchen"
  | "manager"
  | "owner"
  | "cashier";

export type StaffSessionResult =
  | SupabaseUnavailableResult
  | {
      status: "unauthenticated";
      session: null;
      claims: null;
      role: null;
    }
  | {
      status: "authenticated";
      session: Record<string, unknown>;
      claims: Record<string, unknown>;
      role: StaffRole | null;
    };
