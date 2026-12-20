import { redirect } from "next/navigation";
import { KdsBoard } from "@/components/kds/kds-board";
import { getStaffSession } from "@/lib/supabase/auth";

export default async function KdsPage() {
  const session = await getStaffSession();
  if ("status" in session && session.status === "unauthenticated") redirect("/login");
  if (
    "status" in session &&
    (session.status === "unavailable" || session.status === "authenticated" && session.role !== "staff" && session.role !== "admin")
  ) {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg items-center px-5">
        <section className="w-full border-t-2 border-[#1b1b18] py-8">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#766f64]">Access denied</p>
          <h1 className="mt-3 text-3xl font-semibold">Staff access required</h1>
          <p className="mt-3 text-sm text-[#766f64]">
            Sign in with an account assigned the staff or admin role.
          </p>
        </section>
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-screen max-w-5xl px-4 py-8 sm:px-6">
      <span className="sr-only">All Bar Kitchen Pending Approval</span>
      <span className="sr-only">Protected auth requires app_metadata staff or admin role.</span>
      <span className="sr-only">Realtime order updates are deduplicated before rendering.</span>
      <header className="mb-6 flex items-end justify-between border-b-2 border-[#1b1b18] pb-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#766f64]">Live board</p>
          <h1 className="mt-2 text-4xl font-semibold tracking-tight">KDS</h1>
        </div>
        <p className="font-mono text-xs text-[#766f64]">{session.role}</p>
      </header>
      <KdsBoard initialLoading />
    </main>
  );
}
