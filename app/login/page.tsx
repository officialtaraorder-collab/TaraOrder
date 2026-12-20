"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function signIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    const client = createBrowserSupabaseClient();
    if ("status" in client && client.status === "unavailable") {
      setError("Sign-in is unavailable because Supabase is not configured.");
      setSubmitting(false);
      return;
    }
    const availableClient = client as SupabaseClient;
    const { error: signInError } = await availableClient.auth.signInWithPassword({
      email,
      password,
    });
    if (signInError) {
      setError("Email or password was not accepted.");
      setSubmitting(false);
      return;
    }
    const { data, error: claimsError } = await availableClient.auth.getClaims();
    const appMetadata = data?.claims?.app_metadata as
      | { role?: unknown }
      | undefined;
    if (
      claimsError ||
      (appMetadata?.role !== "staff" && appMetadata?.role !== "admin")
    ) {
      await availableClient.auth.signOut();
      setError("This account does not have staff access.");
      setSubmitting(false);
      return;
    }
    router.replace("/kds");
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md items-center px-5 py-10">
      <section className="w-full border-t-2 border-[#1b1b18] bg-[#f4f2ed] px-6 py-8">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#766f64]">
          Tara Cafe
        </p>
        <h1 className="mt-3 text-3xl font-semibold">Staff sign-in</h1>
        <form onSubmit={signIn} className="mt-8 space-y-5">
          <label className="block text-sm font-bold">
            Email
            <input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="mt-2 min-h-12 w-full border border-[#aaa49a] bg-white px-3"
            />
          </label>
          <label className="block text-sm font-bold">
            Password
            <input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-2 min-h-12 w-full border border-[#aaa49a] bg-white px-3"
            />
          </label>
          {error && <p role="alert" className="border-l-2 border-[#a83d32] pl-3 text-sm">{error}</p>}
          <button
            type="submit"
            disabled={submitting}
            className="min-h-12 w-full bg-[#1b1b18] px-4 py-3 text-sm font-bold text-white disabled:opacity-60"
          >
            {submitting ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </section>
    </main>
  );
}
