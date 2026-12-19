const filters = ["All", "Bar", "Kitchen", "Pending Approval"];

export default function KdsPage() {
  return (
    <main className="mx-auto min-h-screen max-w-5xl px-6 py-10">
      <header className="mb-8">
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-amber-700">
          Kitchen Display System
        </p>
        <h1 className="mt-2 text-3xl font-bold">KDS</h1>
      </header>

      <nav aria-label="KDS filters" className="flex flex-wrap gap-2">
        {filters.map((filter) => (
          <button
            key={filter}
            type="button"
            className="rounded-full border border-stone-300 px-4 py-2 text-sm"
          >
            {filter}
          </button>
        ))}
      </nav>

      <section className="mt-8 rounded-2xl border border-dashed border-stone-300 p-6">
        <h2 className="text-lg font-semibold">Protected auth contract</h2>
        <p className="mt-2 text-sm text-stone-600">
          Staff access requires protected auth. This shell does not contain or
          invent Supabase credentials.
        </p>
        <p className="mt-3 text-sm text-stone-600">
          Order cards subscribe through the Supabase realtime subscription
          contract and must render updates for pending, preparing, and ready
          statuses only after server authorization.
        </p>
      </section>
    </main>
  );
}
