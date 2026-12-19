declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (request: Request) => Response | Promise<Response>): void;
};

type CheckoutLine = {
  menuItemId: string;
  quantity: number;
  selectedModifierIds?: string[];
};

type CheckoutRequest = {
  table: string;
  nickname: string;
  paymentMethod: "cash" | "pay-first";
  pin: string;
  deviceId: string;
  lines: CheckoutLine[];
  total: number;
  gpsLat: number;
  gpsLng: number;
  signedTableToken: string;
  turnstileToken: string;
};

type SettingRow = { key: string; value: unknown };
type MenuRow = {
  id: string;
  price_cents: number;
  is_active: boolean;
  station: "kitchen" | "bar" | "both";
};
type ModifierRow = {
  id: string;
  group_id: string;
  price_delta_cents: number;
  is_available: boolean;
};
type ItemModifierRow = { item_id: string; group_id: string };
type ModifierGroupRow = {
  id: string;
  selection_type: "single" | "multiple";
  is_required: boolean;
  min_selections: number;
  max_selections: number;
};

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function settingValue(value: unknown): unknown {
  if (
    typeof value === "object" &&
    value !== null &&
    "value" in value
  ) {
    return (value as { value: unknown }).value;
  }
  return value;
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function base64UrlDecode(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function hmacHex(secret: string, value: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(value),
  );
  return base64UrlEncode(new Uint8Array(signature));
}

async function verifySignedTableToken(
  token: string,
  expectedTable: string,
  secret: string,
): Promise<boolean> {
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payloadPart, signature] = parts;
  const expectedSignature = await hmacHex(secret, payloadPart);
  if (expectedSignature !== signature) return false;

  try {
    const payloadBytes = base64UrlDecode(payloadPart);
    const payloadText = new TextDecoder().decode(payloadBytes);
    const payload = JSON.parse(payloadText) as { table?: string; exp?: number };
    return (
      payload.table === expectedTable &&
      typeof payload.exp === "number" &&
      payload.exp > Math.floor(Date.now() / 1000)
    );
  } catch {
    return false;
  }
}

function haversineMeters(
  latA: number,
  lngA: number,
  latB: number,
  lngB: number,
): number {
  const radians = Math.PI / 180;
  const deltaLat = (latB - latA) * radians;
  const deltaLng = (lngB - lngA) * radians;
  const latARadians = latA * radians;
  const latBRadians = latB * radians;
  const a =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(latARadians) *
      Math.cos(latBRadians) *
      Math.sin(deltaLng / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function supabaseRequest(
  url: string,
  serviceRoleKey: string,
  init: RequestInit = {},
): Promise<Response> {
  return fetch(url, {
    ...init,
    headers: {
      apikey: serviceRoleKey,
      authorization: `Bearer ${serviceRoleKey}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
}

function isCheckoutRequest(value: unknown): value is CheckoutRequest {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const request = value as Partial<CheckoutRequest>;
  const requestKeys = Object.keys(request).sort();
  const expectedRequestKeys = [
    "deviceId",
    "gpsLat",
    "gpsLng",
    "lines",
    "nickname",
    "paymentMethod",
    "pin",
    "signedTableToken",
    "table",
    "total",
    "turnstileToken",
  ];
  if (
    requestKeys.length !== expectedRequestKeys.length ||
    requestKeys.some((key, index) => key !== expectedRequestKeys[index])
  ) return false;
  if (!Array.isArray(request.lines)) return false;
  for (const line of request.lines) {
    if (
      typeof line !== "object" ||
      line === null ||
      Array.isArray(line)
    ) return false;
    const lineRecord = line as Record<string, unknown>;
    const lineKeys = Object.keys(lineRecord).sort();
    const expectedLineKeys = ["menuItemId", "quantity", "selectedModifierIds"];
    if (
      lineKeys.length !== expectedLineKeys.length ||
      lineKeys.some((key, index) => key !== expectedLineKeys[index])
    ) return false;
    if (
      typeof lineRecord.menuItemId !== "string" ||
      typeof lineRecord.quantity !== "number" ||
      !Array.isArray(lineRecord.selectedModifierIds) ||
      !lineRecord.selectedModifierIds.every((modifierId) => typeof modifierId === "string")
    ) return false;
    const modifierIds = lineRecord.selectedModifierIds as string[];
    if (new Set(modifierIds).size !== modifierIds.length) return false;
  }
  return (
    typeof request.table === "string" &&
    typeof request.nickname === "string" &&
    (request.paymentMethod === "cash" || request.paymentMethod === "pay-first") &&
    typeof request.pin === "string" &&
    typeof request.deviceId === "string" &&
    Array.isArray(request.lines) &&
    typeof request.total === "number" &&
    Number.isSafeInteger(request.total) &&
    request.total >= 0 &&
    typeof request.gpsLat === "number" &&
    typeof request.gpsLng === "number" &&
    typeof request.signedTableToken === "string" &&
    typeof request.turnstileToken === "string"
  );
}

async function validateTurnstile(
  token: string,
  secret: string,
): Promise<boolean> {
  const response = await fetch(
    "https://challenges.cloudflare.com/turnstile/v0/siteverify",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secret, response: token }),
    },
  );
  if (!response.ok) return false;
  const result = await response.json() as { success?: boolean };
  return result.success === true;
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  if (!isCheckoutRequest(body)) {
    return json({ error: "Invalid checkout request" }, 400);
  }

  const checkout = body;
  if (
    checkout.nickname.trim().length === 0 ||
    checkout.nickname.length > 15
  ) {
    return json({ error: "Invalid nickname" }, 400);
  }
  if (!/^\d{4,8}$/.test(checkout.pin)) {
    return json({ error: "Invalid daily PIN" }, 400);
  }
  if (checkout.lines.length === 0) {
    return json({ error: "Cart is empty" }, 400);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const tableSigningSecret = Deno.env.get("TABLE_SIGNING_SECRET");
  const turnstileSecret = Deno.env.get("TURNSTILE_SECRET_KEY");
  if (
    !supabaseUrl ||
    !serviceRoleKey ||
    !tableSigningSecret ||
    !turnstileSecret
  ) {
    return json({ error: "Server configuration missing" }, 500);
  }

  const signedTableValid = await verifySignedTableToken(
    checkout.signedTableToken,
    checkout.table,
    tableSigningSecret,
  );
  if (!signedTableValid) {
    return json({ error: "Invalid or expired table code" }, 403);
  }

  const turnstileValid = await validateTurnstile(
    checkout.turnstileToken,
    turnstileSecret,
  );
  if (!turnstileValid) {
    return json({ error: "Turnstile verification failed" }, 403);
  }

  const settingsResponse = await supabaseRequest(
    `${supabaseUrl}/rest/v1/settings?select=key,value`,
    serviceRoleKey,
  );
  if (!settingsResponse.ok) {
    return json({ error: "Unable to load cafe settings" }, 500);
  }
  const settingsRows = await settingsResponse.json() as SettingRow[];
  const settings = new Map(
    settingsRows.map((row) => [row.key, settingValue(row.value)]),
  );

  const storedPinHash = settings.get("daily_pin_hash");
  if (
    typeof storedPinHash !== "string" ||
    !/^[a-f0-9]{64}$/.test(storedPinHash)
  ) {
    return json({ error: "Missing or invalid daily PIN hash" }, 403);
  }
  const submittedPinHash = await sha256Hex(checkout.pin);
  if (submittedPinHash !== storedPinHash) {
    return json({ error: "Invalid daily PIN" }, 403);
  }

  const cafeLat = Number(settings.get("cafe_lat"));
  const cafeLng = Number(settings.get("cafe_lng"));
  const radiusMeters = Number(settings.get("geofence_radius_meters"));
  if (
    !Number.isFinite(cafeLat) ||
    !Number.isFinite(cafeLng) ||
    !Number.isFinite(radiusMeters) ||
    haversineMeters(
      checkout.gpsLat,
      checkout.gpsLng,
      cafeLat,
      cafeLng,
    ) > radiusMeters
  ) {
    return json({ error: "Outside cafe geofence" }, 403);
  }

  const configuredPendingLimit = Number(settings.get("pending_device_limit") ?? 2);
  const pendingLimit =
    Number.isFinite(configuredPendingLimit) && configuredPendingLimit >= 1
      ? configuredPendingLimit
      : 2;
  const pendingResponse = await supabaseRequest(
    `${supabaseUrl}/rest/v1/orders?select=id&device_id=eq.${encodeURIComponent(checkout.deviceId)}&status=in.(pending,approved,preparing,ready)`,
    serviceRoleKey,
  );
  if (!pendingResponse.ok) {
    return json({ error: "Unable to check pending orders" }, 500);
  }
  const pendingRows = await pendingResponse.json() as { id: string }[];
  if (pendingRows.length >= pendingLimit) {
    return json({ error: "Pending order device limit reached" }, 429);
  }

  const menuItemIds = [...new Set(checkout.lines.map((line) => line.menuItemId))];
  const menuResponse = await supabaseRequest(
    `${supabaseUrl}/rest/v1/menu_items?select=id,price_cents,is_active,station&id=in.(${menuItemIds.join(",")})`,
    serviceRoleKey,
  );
  if (!menuResponse.ok) {
    return json({ error: "Unable to validate menu availability" }, 500);
  }
  const menuRows = await menuResponse.json() as MenuRow[];
  const menuById = new Map(menuRows.map((row) => [row.id, row]));

  let serverTotalCents = 0;
  const selectedIds = new Set(
    checkout.lines.flatMap((line) => line.selectedModifierIds ?? []),
  );
  const modifierIds = [...selectedIds];

  for (const line of checkout.lines) {
    if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 99) {
      return json({ error: "Invalid item quantity" }, 400);
    }
    const menuItem = menuById.get(line.menuItemId);
    if (!menuItem || !menuItem.is_active) {
      return json({ error: "Menu item unavailable" }, 409);
    }
    if (
      !Number.isSafeInteger(menuItem.price_cents) ||
      menuItem.price_cents < 0
    ) {
      return json({ error: "Invalid menu item price" }, 500);
    }
  }

  let modifierRows: ModifierRow[] = [];
  if (modifierIds.length > 0) {
    const modifiersResponse = await supabaseRequest(
      `${supabaseUrl}/rest/v1/modifier_options?select=id,group_id,price_delta_cents,is_available&id=in.(${modifierIds.join(",")})`,
      serviceRoleKey,
    );
    if (!modifiersResponse.ok) {
      return json({ error: "Unable to validate modifiers" }, 500);
    }
    modifierRows = await modifiersResponse.json() as ModifierRow[];
  }
  const modifiersById = new Map(modifierRows.map((row) => [row.id, row]));
  for (const modifierId of modifierIds) {
    const modifier = modifiersById.get(modifierId);
    if (!modifier || !modifier.is_available) {
      return json({ error: "Modifier unavailable" }, 409);
    }
    if (
      !Number.isSafeInteger(modifier.price_delta_cents) ||
      modifier.price_delta_cents < 0
    ) {
      return json({ error: "Invalid modifier price" }, 500);
    }
  }

  const itemModifierResponse = await supabaseRequest(
    `${supabaseUrl}/rest/v1/item_modifiers?select=item_id,group_id&item_id=in.(${menuItemIds.join(",")})`,
    serviceRoleKey,
  );
  if (!itemModifierResponse.ok) {
    return json({ error: "Unable to validate modifier membership" }, 500);
  }
  const itemModifiers = await itemModifierResponse.json() as ItemModifierRow[];
  const allowedGroupIds = [...new Set(itemModifiers.map((entry) => entry.group_id))];
  let modifierGroups: ModifierGroupRow[] = [];
  if (allowedGroupIds.length > 0) {
    const modifierGroupsResponse = await supabaseRequest(
      `${supabaseUrl}/rest/v1/modifier_groups?select=id,selection_type,is_required,min_selections,max_selections&id=in.(${allowedGroupIds.join(",")})`,
      serviceRoleKey,
    );
    if (!modifierGroupsResponse.ok) {
      return json({ error: "Unable to validate modifier groups" }, 500);
    }
    modifierGroups = await modifierGroupsResponse.json() as ModifierGroupRow[];
  }
  const modifierGroupsById = new Map(modifierGroups.map((group) => [group.id, group]));

  for (const line of checkout.lines) {
    const lineAllowedGroupIds = new Set(
      itemModifiers
        .filter((entry) => entry.item_id === line.menuItemId)
        .map((entry) => entry.group_id),
    );
    const lineModifierIds = line.selectedModifierIds ?? [];
    if (new Set(lineModifierIds).size !== lineModifierIds.length) {
      return json({ error: "Duplicate modifier selection" }, 400);
    }
    for (const modifierId of line.selectedModifierIds ?? []) {
      const modifier = modifiersById.get(modifierId);
      if (!modifier) continue;
      if (!lineAllowedGroupIds.has(modifier.group_id)) {
        return json({ error: "Invalid modifier for menu item" }, 400);
      }
    }
    for (const groupId of lineAllowedGroupIds) {
      const group = modifierGroupsById.get(groupId);
      if (!group) {
        return json({ error: "Unable to validate modifier group" }, 500);
      }
      const selectedCount = lineModifierIds.filter((modifierId) => {
        const modifier = modifiersById.get(modifierId);
        return modifier?.group_id === groupId;
      }).length;
      const minimum = Math.max(
        Number.isInteger(group.min_selections) ? group.min_selections : 0,
        group.is_required ? 1 : 0,
      );
      const maximum = Math.max(
        0,
        Number.isInteger(group.max_selections) ? group.max_selections : 0,
      );
      if (
        selectedCount < minimum ||
        selectedCount > maximum ||
        (group.selection_type === "single" && selectedCount > 1)
      ) {
        return json({ error: "Invalid modifier selection count" }, 400);
      }
    }
  }

  for (const line of checkout.lines) {
    const lineModifierIds = line.selectedModifierIds ?? [];
    let lineModifiersTotal = 0;
    for (const modifierId of lineModifierIds) {
      const modifier = modifiersById.get(modifierId);
      if (modifier) lineModifiersTotal += modifier.price_delta_cents;
    }
    const menuItem = menuById.get(line.menuItemId)!;
    const unitPriceCents = menuItem.price_cents + lineModifiersTotal;
    const lineTotalCents = unitPriceCents * line.quantity;
    if (
      !Number.isSafeInteger(unitPriceCents) ||
      !Number.isSafeInteger(lineTotalCents) ||
      lineTotalCents !== unitPriceCents * line.quantity
    ) {
      return json({ error: "Invalid order line total" }, 400);
    }
    if (!Number.isSafeInteger(serverTotalCents + lineTotalCents)) {
      return json({ error: "Invalid order total" }, 400);
    }
    serverTotalCents += lineTotalCents;
  }

  if (
    !Number.isSafeInteger(checkout.total) ||
    checkout.total < 0 ||
    checkout.total !== serverTotalCents
  ) {
    return json({ error: "Order total mismatch" }, 400);
  }

  const signedTableTokenHash = await sha256Hex(checkout.signedTableToken);
  const orderResponse = await supabaseRequest(
    `${supabaseUrl}/rest/v1/orders?return=representation`,
    serviceRoleKey,
    {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({
        table_name: checkout.table,
        signed_table_token_hash: signedTableTokenHash,
        nickname: checkout.nickname.trim(),
        payment_method: checkout.paymentMethod,
        daily_pin_hash: submittedPinHash,
        device_id: checkout.deviceId,
        gps_lat: checkout.gpsLat,
        gps_lng: checkout.gpsLng,
        turnstile_verified: true,
        status: "pending",
        total_cents: serverTotalCents,
      }),
    },
  );
  if (!orderResponse.ok) {
    return json({ error: "Unable to create order" }, 500);
  }
  const createdOrders = await orderResponse.json() as { id: string }[];
  const orderId = createdOrders[0]?.id;
  if (!orderId) return json({ error: "Unable to create order" }, 500);

  const orderItems = checkout.lines.map((line) => {
    const menuItem = menuById.get(line.menuItemId)!;
    const modifierIdsForLine = line.selectedModifierIds ?? [];
    const modifiersTotal = modifierIdsForLine.reduce((sum, modifierId) => {
      const modifier = modifiersById.get(modifierId);
      return sum + (modifier?.price_delta_cents ?? 0);
    }, 0);
    if (!Number.isSafeInteger(modifiersTotal) || modifiersTotal < 0) {
      throw new Error("Invalid modifier total");
    }
    const unitPrice = menuItem.price_cents + modifiersTotal;
    const lineTotalCents = unitPrice * line.quantity;
    if (
      !Number.isSafeInteger(unitPrice) ||
      unitPrice < 0 ||
      !Number.isSafeInteger(lineTotalCents) ||
      lineTotalCents !== unitPrice * line.quantity
    ) {
      throw new Error("Invalid order line total");
    }
    return {
      order_id: orderId,
      menu_item_id: line.menuItemId,
      quantity: line.quantity,
      unit_price_cents: unitPrice,
      line_total_cents: lineTotalCents,
      station: menuItem.station,
      selected_modifier_ids: modifierIdsForLine,
    };
  });

  const itemsResponse = await supabaseRequest(
    `${supabaseUrl}/rest/v1/order_items`,
    serviceRoleKey,
    {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify(orderItems),
    },
  );
  if (!itemsResponse.ok) {
    return json({ error: "Unable to create order items" }, 500);
  }

  return json({ id: orderId, status: "pending", totalCents: serverTotalCents });
});
