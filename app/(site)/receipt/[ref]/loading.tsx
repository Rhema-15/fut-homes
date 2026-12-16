import { Bone, LoadingLabel } from "@/components/public/skeletons";

export default function Loading() {
  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-4 px-[18px] pt-6 pb-12">
      <LoadingLabel />
      <Bone className="h-7 w-36 rounded-full" />
      <Bone className="h-8 w-2/3" />
      <Bone className="h-80 w-full rounded-lg" />
      <Bone className="h-[52px] w-full" />
    </div>
  );
}
