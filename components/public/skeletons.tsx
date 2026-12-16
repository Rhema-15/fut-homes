// Grey placeholder shapes shown while a page loads (app/**/loading.tsx),
// so a tap gives instant feedback on slow data instead of a frozen screen.

export function Bone({ className = "" }: { className?: string }) {
  return <div aria-hidden="true" className={"rounded-md bg-ink/10 motion-safe:animate-pulse " + className} />;
}

export function LoadingLabel() {
  return (
    <span role="status" className="sr-only">
      Loading…
    </span>
  );
}

// Compact horizontal room card, as on the home page.
export function CardSkeleton() {
  return (
    <div className="flex gap-3 rounded-[22px] border-2 border-ink/15 bg-white p-2.5">
      <Bone className="h-[96px] w-[96px] flex-none rounded-[16px]" />
      <div className="flex flex-1 flex-col gap-2 py-1">
        <Bone className="h-5 w-2/3" />
        <Bone className="h-4 w-1/2" />
        <Bone className="h-4 w-1/3" />
        <Bone className="mt-auto h-6 w-28 rounded-[10px]" />
      </div>
    </div>
  );
}

// Wide card, as on the search results page.
export function LargeCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-[22px] border-2 border-ink/15 bg-white">
      <Bone className="h-[190px] w-full rounded-none" />
      <div className="flex flex-col gap-2 p-3.5">
        <Bone className="h-5 w-1/2" />
        <Bone className="h-4 w-2/3" />
        <Bone className="h-7 w-32 rounded-[10px]" />
      </div>
    </div>
  );
}
