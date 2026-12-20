import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { SupabaseClientResult, SupabaseUnavailableResult } from "./types";

function unavailableCredentials(): SupabaseUnavailableResult {
  return {
    status: "unavailable",
    available: false,
    reason: "missing_credentials",
    message: "Supabase credentials are unavailable.",
  };
}

export async function createServerSupabaseClient(): Promise<SupabaseClientResult> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !publishableKey) {
    return unavailableCredentials();
  }

  const cookieStore = await cookies();

  return createServerClient(url, publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Server Components cannot write response cookies.
        }
      },
    },
  });
}
