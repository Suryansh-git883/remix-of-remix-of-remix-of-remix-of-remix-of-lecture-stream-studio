// @ts-nocheck -- one-click enroll / unenroll toggle
import { Check, Plus } from "lucide-react";
import { toggleEnrolled, useEnrolled } from "@/av/lib/enrolled";

export function EnrollButton({ batch, compact = false, className = "" }) {
  const list = useEnrolled();
  const on = list.some((b) => b.batch_id === batch.batch_id);
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? `Remove ${batch.name} from enrolled` : `Enroll in ${batch.name}`}
      onClick={(e) => { e.stopPropagation(); e.preventDefault(); toggleEnrolled(batch); }}
      className={`inline-flex items-center justify-center gap-2 rounded-full font-bold transition-[background-color,color,transform] duration-300 active:scale-95 ${compact ? "h-9 px-3 text-xs" : "h-12 px-5 text-sm"} ${on ? "bg-bone text-ink" : "bg-signal text-primary-foreground hover:bg-signal-hot"} ${className}`}
    >
      {on ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
      {on ? "Enrolled" : "Enroll"}
    </button>
  );
}
