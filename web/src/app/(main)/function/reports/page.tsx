"use client";

import { FileTextIcon } from "lucide-react";

import { InteractiveReportWorkspace } from "@/components/interactive-report-workspace";
import { useActiveLocale } from "@/i18n/locale-store";

export default function AnalysisReportsPage() {
  const locale = useActiveLocale();
  const isKo = locale === "ko";

  return (
    <div className="flex flex-1 flex-col gap-4 pb-6">
      <div className="flex items-center gap-2.5">
        <FileTextIcon className="size-5 shrink-0" />
        <div>
          <h1 className="text-lg font-semibold leading-tight">
            {isKo ? "웹사이트 보안 분석 보고서 · 음성 브리핑" : "Security Posture Reports & Voice Briefing"}
          </h1>
          <p className="text-muted-foreground mt-0.5 text-xs">
            {isKo
              ? "취약한 위험 구간과 방어가 잘 구현된 보안 통제를 실측 근거와 함께 음성으로 브리핑하고, 질의응답 및 추가 심층 분석을 수행합니다."
              : "Listen to balanced vulnerability & defense briefings, ask why an issue is dangerous with packet evidence, and trigger follow-up analysis."}
          </p>
        </div>
      </div>

      <InteractiveReportWorkspace />
    </div>
  );
}
