import { ThermalReceipt } from "@/components/customer/thermal-receipt";
import { LiveStatus } from "@/components/customer/live-status";

export default async function OrderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "var(--background)",
        color: "var(--text)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "flex-start",
        padding: "8vh 16px 32px",
      }}
    >
      <ThermalReceipt
        orderNumber={id}
        table="Table"
        nickname=""
        lines={[]}
        total={0}
        status="received"
      />
      <div
        style={{
          width: "min(360px, calc(100vw - 32px))",
          marginTop: 18,
          padding: "16px",
          borderRadius: 16,
          background: "var(--surface)",
          border: "1px solid var(--border)",
        }}
      >
        <LiveStatus
          status="received"
          shopName="TaraOrder"
          orderNumber={id}
          dateTime={new Date()}
          nickname=""
          lines={[]}
          vibe="Good vibes"
        />
      </div>
    </main>
  );
}
