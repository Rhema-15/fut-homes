import { Bone, CardSkeleton, LoadingLabel } from "@/components/public/skeletons";

// Home page (and any public page without its own loading screen).
export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-5xl px-[18px] pt-5 pb-10">
      <LoadingLabel />
      <Bone className="h-9 w-4/5 max-w-md" />
      <Bone className="mt-2 h-5 w-3/5 max-w-sm" />
      <div className="mt-4 flex flex-col gap-3 rounded-[22px] border-2 border-ink/15 bg-white p-3.5 min-[820px]:max-w-[400px]">
        <Bone className="h-12 w-full" />
        <div className="grid grid-cols-2 gap-3">
          <Bone className="h-12" />
          <Bone className="h-12" />
        </div>
        <Bone className="h-12 w-full" />
      </div>
      <div className="mt-6 flex gap-3.5 overflow-hidden">
        {Array.from({ length: 6 }, (_, i) => (
          <Bone key={i} className="h-16 w-16 flex-none rounded-full" />
        ))}
      </div>
      <Bone className="mt-6 h-6 w-40" />
      <div className="mt-3 grid gap-3 min-[700px]:grid-cols-2">
        {Array.from({ length: 4 }, (_, i) => (
          <CardSkeleton key={i} />
        ))}
      </div>
    </div>
  );
}
