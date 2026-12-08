// Keeps prefetch TTL short so the play page never shows a stale YouTube link —
// same reason as src/app/songs/[id]/loading.tsx.
export default function Loading() {
  return (
    <div className="min-h-screen bg-zinc-950 animate-pulse">
      <div className="h-[73px] border-b border-zinc-800" />
      <div className="max-w-6xl mx-auto px-4 py-6 lg:grid lg:grid-cols-[400px_minmax(0,1fr)] lg:gap-6 space-y-6 lg:space-y-0">
        <div className="space-y-3">
          <div className="aspect-video w-full rounded-xl bg-zinc-900" />
          <div className="h-9 rounded-lg bg-zinc-900" />
          <div className="h-9 w-2/3 rounded-lg bg-zinc-900" />
        </div>
        <div className="h-96 rounded-2xl bg-zinc-900" />
      </div>
    </div>
  );
}
