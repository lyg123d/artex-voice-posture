"use client";

import { InteractiveReportWorkspace } from "@/components/interactive-report-workspace";

export function ReportTab({ taskId }: { taskId: string }) {
  return <InteractiveReportWorkspace key={taskId} fixedTaskId={taskId} />;
}
