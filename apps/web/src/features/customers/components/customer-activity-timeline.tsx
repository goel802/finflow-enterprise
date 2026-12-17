import {
  Activity,
  FileEdit,
  MessageSquarePlus,
  RefreshCw,
  UserPlus,
} from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { formatDate } from "@/lib/utils";
import type {
  CustomerActivity,
  CustomerActivityType,
} from "../types/customer.types";

const ACTIVITY_META: Record<
  CustomerActivityType,
  { icon: typeof UserPlus; accent: string }
> = {
  created: {
    icon: UserPlus,
    accent: "bg-blue-50 text-blue-600 ring-blue-600/15",
  },
  updated: {
    icon: FileEdit,
    accent: "bg-slate-100 text-slate-700 ring-slate-600/15",
  },
  note_added: {
    icon: MessageSquarePlus,
    accent: "bg-emerald-50 text-emerald-600 ring-emerald-600/15",
  },
  status_changed: {
    icon: RefreshCw,
    accent: "bg-amber-50 text-amber-600 ring-amber-600/20",
  },
};

interface CustomerActivityTimelineProps {
  activities: CustomerActivity[];
}

export function CustomerActivityTimeline({
  activities,
}: CustomerActivityTimelineProps) {
  if (activities.length === 0) {
    return (
      <EmptyState
        icon={Activity}
        title="No activity recorded"
        description="Account updates, status transitions, and notes will appear here."
      />
    );
  }

  return (
    <ol className="relative space-y-6 before:absolute before:top-2 before:bottom-2 before:left-4 before:w-px before:bg-slate-200">
      {activities.map((activity) => {
        const meta = ACTIVITY_META[activity.type];
        const Icon = meta.icon;

        return (
          <li key={activity.id} className="relative flex gap-4 pl-1">
            <div
              className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ring-1 ${meta.accent}`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1 pb-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-slate-900">
                  {activity.title}
                </p>
                <span className="text-xs text-slate-400">
                  {formatDate(activity.timestamp)}
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-600">
                {activity.description}
              </p>
              <p className="mt-1 text-xs font-medium text-slate-400">
                By {activity.actor}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
