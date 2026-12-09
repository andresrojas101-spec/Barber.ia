import { CLIENT_SEGMENT_LABEL } from "@/lib/format";
import type { ClientSegment } from "@/types/database";

const STYLE: Record<ClientSegment, string> = {
  frequent: "bg-emerald-50 text-emerald-700",
  occasional: "bg-brand-50 text-brand-700",
  inactive: "bg-amber-50 text-amber-800",
  new: "bg-slate-100 text-slate-600",
};

export function SegmentBadge({ segment }: { segment: ClientSegment }) {
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STYLE[segment]}`}>
      {CLIENT_SEGMENT_LABEL[segment]}
    </span>
  );
}
