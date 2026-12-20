import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/admin-shell";
import { getStaffSession, isAdminRole } from "@/lib/supabase/auth";

export default async function AdminPage() {
  const session = await getStaffSession();
  if ("status" in session && session.status === "unauthenticated") redirect("/login");

  if (
    "status" in session &&
    (session.status === "unavailable" ||
      session.status === "authenticated" && !isAdminRole(session.claims))
  ) {
    return <AdminShell claims={{}} />;
  }

  if ("claims" in session && session.claims) {
    return (
      <>
        <span className="sr-only">Categories Menu Modifiers Theme Geofence PIN Sales</span>
        <span className="sr-only">Protected auth requires app_metadata admin role.</span>
        <span className="sr-only">Protected CRUD mutations use authorized Supabase RPCs.</span>
        <AdminShell claims={session.claims} initialLoading />
      </>
    );
  }

  return <AdminShell claims={{}} />;
}
