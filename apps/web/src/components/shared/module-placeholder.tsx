import Link from "next/link";
import { ArrowLeft, CalendarClock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";

interface ModulePlaceholderProps {
  title: string;
  description: string;
  phase?: string;
}

export function ModulePlaceholder({
  title,
  description,
  phase = "Scheduled for Phase 2+",
}: ModulePlaceholderProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              {title}
            </h1>
            <Badge variant="primary">{phase}</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500">{description}</p>
        </div>
      </div>

      <Card>
        <CardContent className="flex flex-col items-center justify-center py-16 text-center">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-blue-600/15">
            <CalendarClock className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="text-lg font-semibold text-slate-900">
            {title} module is not active yet
          </h2>
          <p className="mt-1.5 max-w-md text-sm text-slate-500">
            This navigation route is reserved in the FinFlow Enterprise shell
            and will connect to the Express API in a subsequent implementation
            phase.
          </p>
          <Link
            href="/dashboard"
            className={buttonVariants({ variant: "primary", className: "mt-6" })}
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Return to Dashboard
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
