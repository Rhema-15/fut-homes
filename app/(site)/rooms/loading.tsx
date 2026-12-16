import { Bone, LargeCardSkeleton, LoadingLabel } from "@/components/public/skeletons";

// Search results.
export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-3xl px-[18px] pt-4 pb-10">
      <LoadingLabel />
      <Bone className="h-12 w-full rounded-[14px]" />
      <div className="mt-4 flex items-center justify-between">
        <Bone className="h-5 w-24" />
        <Bone className="h-8 w-40 rounded-full" />
      </div>
      <div className="mt-4 flex flex-col gap-4">
        {Array.from({ length: 3 }, (_, i) => (
          <LargeCardSkeleton key={i} />
        ))}
      </div>
    </div>
  );
}
