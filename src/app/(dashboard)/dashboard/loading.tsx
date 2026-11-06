/** Affiché instantanément pendant le chargement d'une page du tableau de bord (la navigation reste fluide). */
export default function DashboardLoading() {
  return (
    <div className="animate-pulse space-y-6" aria-busy="true" aria-live="polite">
      <div className="space-y-2">
        <div className="h-8 w-64 rounded-lg bg-muted" />
        <div className="h-4 w-96 max-w-full rounded bg-muted/70" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-24 rounded-2xl border border-border/60 bg-card" />
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="h-72 rounded-2xl border border-border/60 bg-card xl:col-span-2" />
        <div className="h-72 rounded-2xl border border-border/60 bg-card" />
      </div>
    </div>
  );
}
