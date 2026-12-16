import { Bone, LoadingLabel } from "@/components/public/skeletons";

export default function Loading() {
  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-4 px-[18px] pt-6 pb-12">
      <LoadingLabel />
      <Bone className="h-4 w-32" />
      <Bone className="h-8 w-3/4" />
      <Bone className="h-36 w-full rounded-lg" />
      {Array.from({ length: 3 }, (_, i) => (
        <Bone key={i} className="h-12 w-full rounded-[12px]" />
      ))}
      <Bone className="h-[52px] w-full" />
    </div>
  );
}
