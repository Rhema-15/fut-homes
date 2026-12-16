// Admin pages: plain grey bars while loading.
export default function Loading() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true">
      <span role="status" className="sr-only">
        Loading…
      </span>
      <div className="h-7 w-40 rounded bg-neutral-200 motion-safe:animate-pulse" />
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="h-20 w-full rounded-lg bg-neutral-100 motion-safe:animate-pulse" />
      ))}
    </div>
  );
}
