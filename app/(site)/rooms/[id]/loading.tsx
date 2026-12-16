import { Bone, LoadingLabel } from "@/components/public/skeletons";

// Room page.
export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-3xl min-[768px]:px-4 min-[768px]:pt-6">
      <LoadingLabel />
      <Bone className="aspect-[4/3] max-h-[420px] w-full rounded-none min-[768px]:rounded-lg" />
      <div className="flex flex-col gap-3 px-[18px] pt-4 min-[768px]:px-0">
        <Bone className="h-6 w-48 rounded-full" />
        <Bone className="h-8 w-4/5" />
        <Bone className="h-10 w-44 rounded-[12px]" />
        <div className="grid grid-cols-3 gap-0 overflow-hidden rounded-[18px] border-2 border-ink/15 bg-white">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="flex flex-col gap-2 p-3">
              <Bone className="h-5 w-5" />
              <Bone className="h-4 w-4/5" />
              <Bone className="h-3 w-3/5" />
            </div>
          ))}
        </div>
        <Bone className="mt-2 h-6 w-40" />
        <div className="grid grid-cols-2 gap-2">
          {Array.from({ length: 4 }, (_, i) => (
            <Bone key={i} className="h-11 rounded-[14px]" />
          ))}
        </div>
        <Bone className="mt-2 h-24 w-full" />
      </div>
    </div>
  );
}
