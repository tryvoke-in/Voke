import { ReactNode } from "react";
import { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** The round icon colours used on the student dashboard. */
export const TONES = {
  blue: "bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300",
  green: "bg-voke-100 text-voke-500 dark:bg-emerald-500/15 dark:text-emerald-300",
  amber: "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300",
  purple: "bg-purple-50 text-purple-600 dark:bg-purple-500/15 dark:text-purple-300",
  rose: "bg-rose-50 text-rose-500 dark:bg-rose-500/15 dark:text-rose-300",
};

interface AdminStatProps {
  label: string;
  value: ReactNode;
  note?: ReactNode;
  icon: LucideIcon;
  tone: keyof typeof TONES;
  onClick?: () => void;
}

export const AdminStat = ({ label, value, note, icon: Icon, tone, onClick }: AdminStatProps) => {
  const body = (
    <>
      <span className="flex items-center gap-3">
        <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-full", TONES[tone])}>
          <Icon className="h-[18px] w-[18px]" />
        </span>
        <span className="text-sm font-medium leading-tight text-muted-foreground">{label}</span>
      </span>
      <span className="mt-4 block text-[28px] font-bold leading-none tracking-tight tabular-nums">{value}</span>
      {note && <span className="mt-2 block text-xs text-muted-foreground">{note}</span>}
    </>
  );
  if (!onClick) return <div className="admin-card p-5">{body}</div>;
  return (
    <button type="button" onClick={onClick} className="admin-card p-5 text-left transition-colors hover:border-voke-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      {body}
    </button>
  );
};
