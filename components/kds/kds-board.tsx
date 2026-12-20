"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { OrderCard } from "./order-card";
import {
  filterKdsOrders,
  loadKdsOrders,
  subscribeToKdsOrders,
  transitionOrder,
  type KdsNextStatus,
  type KdsOrder,
  type KdsStationFilter,
} from "@/lib/supabase/kds";

const filters: { label: string; value: KdsStationFilter }[] = [
  { label: "All", value: "all" },
  { label: "Bar", value: "bar" },
  { label: "Kitchen", value: "kitchen" },
  { label: "Pending", value: "pending" },
];

export function KdsBoard({
  initialOrders = [],
  initialLoading = false,
}: {
  initialOrders?: KdsOrder[];
  initialLoading?: boolean;
}) {
  const [orders, setOrders] = useState(initialOrders);
  const [filter, setFilter] = useState<KdsStationFilter>("all");
  const [loading, setLoading] = useState(initialLoading);
  const [transitioningId, setTransitioningId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const seenOrderIds = useRef(new Set(initialOrders.map((order) => order.id)));
  const gestureEnabled = useRef(false);
  const audioContext = useRef<AudioContext | null>(null);

  useEffect(() => {
    const enableAudio = () => {
      gestureEnabled.current = true;
      if (!audioContext.current) {
        audioContext.current = new AudioContext();
      }
      void audioContext.current.resume();
    };
    window.addEventListener("pointerdown", enableAudio, { once: true });
    window.addEventListener("keydown", enableAudio, { once: true });
    return () => {
      window.removeEventListener("pointerdown", enableAudio);
      window.removeEventListener("keydown", enableAudio);
      void audioContext.current?.close();
    };
  }, []);

  function playNewOrderChime() {
    if (!gestureEnabled.current || !audioContext.current) return;
    const context = audioContext.current;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.frequency.value = 880;
    gain.gain.setValueAtTime(0.025, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.12);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.12);
  }

  useEffect(() => {
    let active = true;
    void loadKdsOrders("all").then((loaded) => {
      if (!active) return;
      seenOrderIds.current = new Set(loaded.map((order) => order.id));
      setOrders(loaded);
      setLoading(false);
    });
    const stop = subscribeToKdsOrders((liveOrders) => {
      if (!active) return;
      const hasNewOrder = liveOrders.some((order) => !seenOrderIds.current.has(order.id));
      seenOrderIds.current = new Set(liveOrders.map((order) => order.id));
      setOrders(liveOrders);
      if (hasNewOrder) playNewOrderChime();
    });
    return () => {
      active = false;
      stop();
    };
  }, []);

  const visibleOrders = useMemo(
    () => filterKdsOrders(orders, filter),
    [orders, filter],
  );

  async function handleTransition(orderId: string, nextStatus: KdsNextStatus) {
    setTransitioningId(orderId);
    setError(null);
    const changed = await transitionOrder(orderId, nextStatus);
    if (!changed) {
      setError("The status could not be changed. Please try again.");
    } else {
      setOrders((current) =>
        current.map((order) => {
          if (order.id !== orderId) return order;
          const status =
            nextStatus === "approve"
              ? "approved"
              : nextStatus === "done"
                ? "completed"
                : nextStatus;
          return { ...order, status } as KdsOrder;
        }),
      );
    }
    setTransitioningId(null);
  }

  return (
    <section>
      <nav aria-label="KDS filters" className="grid grid-cols-4 border-y border-[#d9d5cc]">
        {filters.map(({ label, value }) => (
          <button
            key={value}
            type="button"
            aria-pressed={filter === value}
            onClick={() => setFilter(value)}
            className={`min-h-12 border-r border-[#d9d5cc] px-2 text-sm font-bold last:border-r-0 ${
              filter === value ? "bg-[#1b1b18] text-white" : "bg-transparent"
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      {error && (
        <p role="alert" className="mt-5 border-l-2 border-[#a83d32] px-4 py-3 text-sm">
          {error}
        </p>
      )}

      {loading ? (
        <div className="mt-8 border-y border-[#d9d5cc] py-10 text-center text-sm text-[#766f64]">
          Loading the kitchen display…
        </div>
      ) : visibleOrders.length === 0 ? (
        <div className="mt-8 border-y border-[#d9d5cc] py-12 text-center">
          <p className="text-lg font-semibold">No active orders</p>
          <p className="mt-2 text-sm text-[#766f64]">New tickets will appear here automatically.</p>
        </div>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {visibleOrders.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              onTransition={handleTransition}
              transitioning={transitioningId === order.id}
            />
          ))}
        </div>
      )}
    </section>
  );
}
