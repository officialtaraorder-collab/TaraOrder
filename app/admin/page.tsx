const placeholders = [
  "Categories",
  "Menu",
  "Modifiers",
  "Theme",
  "Geofence",
  "PIN",
  "Sales",
];

export default function AdminPage() {
  return (
    <main className="mx-auto min-h-screen max-w-5xl px-6 py-10">
      <header className="mb-8">
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-amber-700">
          Cafe Administration
        </p>
        <h1 className="mt-2 text-3xl font-bold">Admin</h1>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {placeholders.map((placeholder) => (
          <article
            key={placeholder}
            className="rounded-2xl border border-stone-300 p-5"
          >
            <h2 className="font-semibold">{placeholder}</h2>
            <p className="mt-2 text-sm text-stone-600">Placeholder CRUD surface</p>
          </article>
        ))}
      </section>

      <section className="mt-8 rounded-2xl border border-dashed border-stone-300 p-6">
        <h2 className="text-lg font-semibold">Protected auth contract</h2>
        <p className="mt-2 text-sm text-stone-600">
          Administration requires protected auth and authorized staff roles.
          Category, menu, modifier, theme, geofence, PIN, and sales operations
          use CRUD contracts on the server; this shell contains no fake
          credentials or live mutations.
        </p>
      </section>
    </main>
  );
}
