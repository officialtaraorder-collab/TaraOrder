import { createBrowserSupabaseClient } from "./client";
import { validateDailyPin, validateGeofence, validateIntegerCents, hashDailyPin } from "./admin";
import type { SupabaseUnavailableResult } from "./types";

export type AdminSettingsInput = {
  cafeName?: string;
  accent?: string;
  geofenceEnabled: boolean;
  cafeLat: number | null;
  cafeLng: number | null;
  geofenceRadiusMeters: number | null;
  dailyPin?: string;
};

function isUnavailable(client: unknown): client is SupabaseUnavailableResult {
  return !!client && typeof client === "object" && "status" in client &&
    (client as { status?: unknown }).status === "unavailable";
}

export { hashDailyPin };

export function validateAdminSettings(input: AdminSettingsInput): string | null {
  if (typeof input.geofenceEnabled !== "boolean") return "Geofence enabled must be true or false.";
  if (input.geofenceEnabled) {
    if (input.cafeLat === null || input.cafeLng === null || input.geofenceRadiusMeters === null) {
      return "Geofence coordinates and radius are required.";
    }
    if (!validateGeofence(input.cafeLat, input.cafeLng, input.geofenceRadiusMeters)) {
      return "Enter valid geofence coordinates and a positive radius.";
    }
  }
  if (input.geofenceRadiusMeters !== null &&
      (!validateIntegerCents(input.geofenceRadiusMeters) || input.geofenceRadiusMeters <= 0)) {
    return "Geofence radius must be a positive integer.";
  }
  if (input.dailyPin !== undefined && !validateDailyPin(input.dailyPin)) {
    return "Daily PIN must contain exactly four digits.";
  }
  if (input.accent !== undefined && !/^#[0-9a-f]{6}$/i.test(input.accent)) {
    return "Accent must be a six-digit hex color.";
  }
  return null;
}

export async function saveAdminSettings(input: AdminSettingsInput): Promise<{ ok: true } | { ok: false; error: string }> {
  const validationError = validateAdminSettings(input);
  if (validationError) return { ok: false, error: validationError };
  const settings: Record<string, unknown> = {
    cafe_name: input.cafeName?.trim() ?? null,
    theme: input.accent ? { accent: input.accent } : null,
    geofence_enabled: input.geofenceEnabled,
    cafe_lat: input.cafeLat,
    cafe_lng: input.cafeLng,
    geofence_radius_meters: input.geofenceRadiusMeters,
  };
  if (input.dailyPin !== undefined) {
    try {
      settings.daily_pin_hash = await hashDailyPin(input.dailyPin);
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Could not hash daily PIN." };
    }
  }
  const client = createBrowserSupabaseClient();
  if (isUnavailable(client)) return { ok: false, error: "Supabase credentials are unavailable." };
  const { error } = await client.rpc("admin_save_settings", { p_settings: settings });
  if (error) return { ok: false, error: error.message || "Could not save settings." };
  return { ok: true };
}
