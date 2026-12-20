export {};

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (request: Request) => Response | Promise<Response>): void;
};

type OrderRow = {
  id: string;
  table_name: string;
  nickname: string;
  status: string;
  total_cents: number;
  created_at: string;
};

type OrderItemRow = {
  id: string;
  menu_item_id: string;
  quantity: number;
  unit_price_cents: number;
  station: string;
  selected_modifier_ids: string[] | null;
  menu_items: { name: string } | null;
};

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function isOpaqueOrderId(value: unknown): value is string {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function publicStatus(status: string): string {
  if (status === "pending" || status === "approved") return "received";
  return status;
}

async function serviceRequest(
  url: string,
  serviceRoleKey: string,
): Promise<Response> {
  return fetch(url, {
    headers: {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
      Accept: "application/json",
    },
  });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid request" }, 400);
  }
  if (
    typeof body !== "object" ||
    body === null ||
    Array.isArray(body) ||
    Object.keys(body).sort().join(",") !== "orderId"
  ) {
    return json({ error: "Invalid request" }, 400);
  }
  const orderId = (body as { orderId?: unknown }).orderId;
  if (!isOpaqueOrderId(orderId)) return json({ error: "Invalid request" }, 400);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return json({ error: "Order lookup unavailable" }, 500);
  }

  const baseUrl = `${supabaseUrl.replace(/\/$/, "")}/rest/v1`;
  const orderUrl = new URL(`${baseUrl}/orders`);
  orderUrl.searchParams.set("id", `eq.${orderId}`);
  orderUrl.searchParams.set("select", "id,table_name,nickname,status,total_cents,created_at");
  orderUrl.searchParams.set("limit", "1");

  let orderResponse: Response;
  try {
    orderResponse = await serviceRequest(orderUrl.toString(), serviceRoleKey);
  } catch {
    return json({ error: "Order lookup unavailable" }, 502);
  }
  if (!orderResponse.ok) return json({ error: "Order lookup unavailable" }, 502);

  let order: OrderRow | undefined;
  try {
    const orders = await orderResponse.json() as OrderRow[];
    order = orders[0];
  } catch {
    return json({ error: "Order lookup unavailable" }, 502);
  }
  if (!order) return json({ error: "Order not found" }, 404);

  const itemsUrl = new URL(`${baseUrl}/order_items`);
  itemsUrl.searchParams.set("order_id", `eq.${orderId}`);
  itemsUrl.searchParams.set(
    "select",
    "id,menu_item_id,quantity,unit_price_cents,station,selected_modifier_ids,menu_items(name)",
  );

  let itemsResponse: Response;
  try {
    itemsResponse = await serviceRequest(itemsUrl.toString(), serviceRoleKey);
  } catch {
    return json({ error: "Order lookup unavailable" }, 502);
  }
  if (!itemsResponse.ok) return json({ error: "Order lookup unavailable" }, 502);

  let items: OrderItemRow[];
  try {
    items = await itemsResponse.json() as OrderItemRow[];
  } catch {
    return json({ error: "Order lookup unavailable" }, 502);
  }

  const receipt = {
    shopName: "TaraOrder",
    orderNumber: order.id,
    dateTime: order.created_at,
    nickname: order.nickname,
    table: order.table_name,
    lines: items.map((item) => ({
      id: item.id,
      menuItemId: item.menu_item_id,
      name: item.menu_items?.name ?? "Order item",
      quantity: item.quantity,
      unitPrice: item.unit_price_cents,
      selectedModifierIds: item.selected_modifier_ids ?? [],
      station: item.station === "kitchen" || item.station === "both"
        ? item.station
        : "bar",
    })),
    total: order.total_cents,
    vibe: "Good vibes",
  };
  return json({ receipt, status: publicStatus(order.status) });
});
