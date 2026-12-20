import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClientResult, SupabaseUnavailableResult } from "./types";

function unavailableCredentials(): SupabaseUnavailableResult {
  return {
    status: "unavailable",
    available: false,
    reason: "missing_credentials",
    message: "Supabase credentials are unavailable.",
  };
}

export function createBrowserSupabaseClient(): SupabaseClientResult {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !publishableKey) {
    return unavailableCredentials();
  }

  return createBrowserClient(url, publishableKey);
}
