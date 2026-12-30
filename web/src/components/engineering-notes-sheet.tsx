"use client";

import * as React from "react";

import { useRouter } from "next/navigation";

import {
  ArrowUpRightIcon,
  BookOpenCheckIcon,
  FileTextIcon,
  LayersIcon,
  ShieldCheckIcon,
  SparklesIcon,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useActiveLocale } from "@/i18n/locale-store";
import { runSttBenchmark } from "@/lib/stt-normalizer";

export function EngineeringNotesSheet() {
  const router = useRouter();
  const locale = useActiveLocale();
  const isKo = locale === "ko";
  const [open, setOpen] = React.useState(false);

  const bench = React.useMemo(() => runSttBenchmark(), []);

  function jump(href: string) {
    setOpen(false);
    router.push(href);
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="outline" size="sm" className="hidden h-8 gap-1.5 text-xs sm:inline-flex">
          <BookOpenCheckIcon className="size-3.5" />
          {isKo ? "엔지니어링 노트" : "Engineering Notes"}
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-lg">
        <SheetHeader className="border-b px-6 py-4">
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="font-mono text-[10px]">
              Architecture &amp; Diff
            </Badge>
            <span className="text-muted-foreground font-mono text-[11px]">ARTEX v2.2 Interactive Posture Edition</span>
          </div>
          <SheetTitle className="mt-1 text-base">
            {isKo
              ? "양면 보안 분석 보고서 음성 브리핑 & 근거 기반 심층 분석 아키텍처"
              : "Interactive Voice Security Reports & Evidence-Driven Deep Analysis"}
          </SheetTitle>
          <SheetDescription className="text-xs leading-relaxed">
            {isKo
              ? "원본 ARTEX 자율 점검 엔진 위에 ① 위험·방어 양면 보고서 음성 브리핑, ② 실측 패킷 근거 질의응답 및 실시간 추가 분석 코파일럿, ③ 한국어 자모 STT 가드(30건 벤치마크), ④ 실전 에이전트 스킬 6종을 설계·구현했습니다."
              : "Summary of balanced voice security reports, evidence Q&A, live follow-up analysis, Korean Jamo STT guard, and 6 added agent skills."}
          </SheetDescription>
        </SheetHeader>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5 text-xs leading-relaxed">
          {/* 1. 바로가기 */}
          <section className="space-y-2">
            <h4 className="text-muted-foreground text-[11px] font-semibold tracking-wider uppercase">
              핵심 구현 화면 바로 검증하기
            </h4>
            <div className="grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => jump("/function/reports")}
                className="hover:bg-accent flex items-start justify-between rounded-lg border border-primary/40 bg-primary/5 p-3 text-left transition"
              >
                <div>
                  <p className="font-semibold">양면 분석 보고서 &amp; 음성 Q&amp;A</p>
                  <p className="text-muted-foreground mt-0.5 text-[11px]">위험·방어 음성 브리핑 · 근거 · 추가 분석</p>
                </div>
                <ArrowUpRightIcon className="text-primary size-4 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => jump("/system/intercept?tab=stt")}
                className="hover:bg-accent flex items-start justify-between rounded-lg border p-3 text-left transition"
              >
                <div>
                  <p className="font-semibold">4단계 자모 STT 가드 &amp; 벤치마크</p>
                  <p className="text-muted-foreground mt-0.5 text-[11px]">연음 유사도 Trace · 30건 정량 비교</p>
                </div>
                <ArrowUpRightIcon className="text-muted-foreground size-4 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => jump("/system/skills")}
                className="hover:bg-accent flex items-start justify-between rounded-lg border p-3 text-left transition"
              >
                <div>
                  <p className="font-semibold">확장 에이전트 보안 스킬 9종</p>
                  <p className="text-muted-foreground mt-0.5 text-[11px]">보고서 내레이터 · RAG · STT · JWT · Sigma</p>
                </div>
                <ArrowUpRightIcon className="text-muted-foreground size-4 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => jump("/system/intercept/approvals")}
                className="hover:bg-accent flex items-start justify-between rounded-lg border p-3 text-left transition"
              >
                <div>
                  <p className="font-semibold">고위험 명령 구두 승인 큐</p>
                  <p className="text-muted-foreground mt-0.5 text-[11px]">요청 요약 TTS 청취 및 음성 허용/차단</p>
                </div>
                <ArrowUpRightIcon className="text-muted-foreground size-4 shrink-0" />
              </button>
            </div>
          </section>

          <Separator />

          {/* 2. 메인 기획: 양면 보고서 음성 브리핑 & 추가 분석 */}
          <section className="space-y-2">
            <div className="flex items-center gap-1.5">
              <FileTextIcon className="size-4" />
              <h4 className="text-sm font-semibold">1. 정적 보고서를 넘어선 양방향 음성 진단 · 추가 분석 루프</h4>
            </div>
            <p className="text-muted-foreground">
              기존 침투 테스트 보고서는 취약점만 딱딱한 문서로 나열해 비보안 직군이나 개발자가 우선순위와 방어 현황을
              파악하기 어려웠습니다.
            </p>
            <ul className="list-disc space-y-1 pl-4">
              <li>
                <strong>위험 구간 + 방어 우수 통제 양면 리포트:</strong> 어디가 왜 위험한지뿐만 아니라 에이전트의 검증
                요청을 성공적으로 막아낸 보안 통제(CSRF, TLS/쿠키 플래그, 포트 격리 등)를 차단 로그 근거와 함께 제시하고
                섹션 하이라이트 연동 음성으로 읽어줍니다.
              </li>
              <li>
                <strong>근거 패킷 기반 음성/대화 Q&amp;A:</strong> &quot;왜 위험해? 근거 알려줘&quot;라고 질문하면 실제
                캡처된 HTTP 요청·응답 증거 스냅샷을 답변에 첨부해 설명합니다.
              </li>
              <li>
                <strong>실시간 후속 심층 분석(Follow-up Probe):</strong> &quot;이 취약점 추가 분석해 줘&quot;라고
                지시하면 에이전트가 연관 파라미터를 비파괴 점검해 보고서에 결과를 즉시 병합하고{" "}
                <code className="font-mono">/function/traffic</code> 원장에 패킷을 기록합니다.
              </li>
            </ul>
          </section>

          <Separator />

          {/* 3. 한국어 자모 알고리즘 & 벤치마크 */}
          <section className="space-y-2">
            <div className="flex items-center gap-1.5">
              <ShieldCheckIcon className="size-4" />
              <h4 className="text-sm font-semibold">2. 한국어 초·중·종성 자모 STT 가드 &amp; 30건 정량 실험</h4>
            </div>
            <p className="text-muted-foreground">
              음성 인터페이스 도입에 따른 STT 우회 입력 위험까지 함께 해결했습니다. 한글 자모 분해 편집 거리와 문의형
              오탐 억제 가드를 통해 30건 벤치마크에서 Baseline(Recall <strong>{bench.baseline.recallPct}%</strong> · FPR{" "}
              <strong>{bench.baseline.fprPct}%</strong>) 대비 Recall <strong>{bench.proposed.recallPct}%</strong> · FPR{" "}
              <strong>{bench.proposed.fprPct}%</strong>를 달성했습니다.
            </p>
          </section>

          <Separator />

          {/* 4. 에이전트 스킬 확장 */}
          <section className="space-y-1.5">
            <div className="flex items-center gap-1.5">
              <SparklesIcon className="size-4" />
              <h4 className="text-sm font-semibold">3. 신규 탑재한 실전 에이전트 스킬 6종 (/system/skills)</h4>
            </div>
            <p className="text-muted-foreground">
              <code className="font-mono">posture-report-narrator</code>,{" "}
              <code className="font-mono">llm-rag-guardrail-check</code>,{" "}
              <code className="font-mono">voice-stt-boundary-audit</code>,{" "}
              <code className="font-mono">jwt-oauth-session-audit</code>,{" "}
              <code className="font-mono">sigma-evidence-synthesizer</code>,{" "}
              <code className="font-mono">graphql-schema-introspect</code>의 스킬 명세와 검증 스크립트를 탑재했습니다.
            </p>
          </section>

          <Separator />

          <section className="space-y-1">
            <div className="flex items-center gap-1.5">
              <LayersIcon className="size-4" />
              <h4 className="text-sm font-semibold">4. 작업 상세 보고서 탭 완벽 호환</h4>
            </div>
            <p className="text-muted-foreground">
              독립 메뉴(<code className="font-mono">/function/reports</code>)뿐 아니라 기존 ARTEX의{" "}
              <code className="font-mono">작업 &gt; 상세 &gt; 보고서</code> 탭에도 동일한 인터랙티브 음성 보고서 엔진이
              연결되어 있습니다.
            </p>
          </section>
        </div>
      </SheetContent>
    </Sheet>
  );
}
