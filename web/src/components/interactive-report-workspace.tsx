"use client";

import * as React from "react";

import Link from "next/link";

import {
  ArrowUpIcon,
  ArrowUpRightIcon,
  CheckCircle2Icon,
  CheckIcon,
  CopyIcon,
  FileTextIcon,
  Loader2Icon,
  MessageSquareTextIcon,
  MicIcon,
  MicOffIcon,
  PlusIcon,
  SearchCheckIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  SquareIcon,
  Volume2Icon,
  VolumeXIcon,
} from "lucide-react";
import { toast } from "sonner";

import { StatusBadge } from "@/components/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { speakText, stopSpeaking, useSpeechDictation, useSupertonicTts } from "@/hooks/use-speech-io";
import { useActiveLocale } from "@/i18n/locale-store";
import { api } from "@/lib/api";
import {
  answerReportQuestion,
  buildCustomSiteReport,
  type FollowUpAnalysisRecord,
  INITIAL_POSTURE_REPORTS,
  type ReportRiskItem,
  type WebsitePostureReport,
} from "@/lib/posture-report-engine";
import { SUPERTONIC_VOICES, type SupertonicVoiceId, supertonicTts } from "@/lib/supertonic-tts";
import { cn, copyText } from "@/lib/utils";

interface CopilotTurn {
  id: string;
  role: "user" | "assistant";
  text: string;
  time: string;
  citedTitle?: string;
  evidenceSnippet?: string;
  followUpState?: {
    title: string;
    stepIndex: number; // 0, 1, 2, 3(done)
    steps: string[];
    trafficId?: string;
  };
}

interface NarrationSegment {
  sectionId: string;
  label: string;
  text: string;
}

function nowTime() {
  return new Date().toLocaleTimeString("ko-KR", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function reportToMarkdown(report: WebsitePostureReport, followUps: FollowUpAnalysisRecord[]): string {
  const lines: string[] = [
    `# ${report.targetName} (${report.targetDomain}) 보안 분석 보고서`,
    ``,
    `- 점검 시각: ${report.inspectedAt}`,
    `- 보안 성숙도: ${report.postureScore}/100 (${report.postureGrade})`,
    ``,
    `## 1. 종합 진단 요약`,
    report.executiveSummary,
    ``,
    `## 2. 위험 구간 및 판정 근거 (${report.risks.length}건)`,
    ...report.risks.flatMap((r, i) => [
      `### 2.${i + 1} [${r.severity.toUpperCase()}] ${r.title}`,
      `- 대상: \`${r.endpoint}\``,
      `- 왜 위험한가: ${r.whyDangerous}`,
      `- 판정 근거: ${r.evidenceSummary}`,
      "```http",
      r.evidencePacket,
      "```",
      `- 권장 조치: ${r.remediation}`,
      ``,
    ]),
    `## 3. 방어가 잘된 보안 통제 (${report.strengths.length}건)`,
    ...report.strengths.flatMap((s, i) => [
      `### 3.${i + 1} [양호] ${s.title}`,
      `- 범위: \`${s.scope}\``,
      `- 우수 구현 내용: ${s.whatWasGood}`,
      `- 차단 검증 근거: ${s.verificationBasis}`,
      "```text",
      s.verificationLog,
      "```",
      ``,
    ]),
  ];
  if (followUps.length > 0) {
    lines.push(`## 4. 추가 심층 분석 결과 (${followUps.length}건)`, ``);
    followUps.forEach((f, i) => {
      lines.push(`### 4.${i + 1} ${f.title} (${f.createdAt})`, f.conclusion, "```text", f.evidenceSnippet, "```", ``);
    });
  }
  return lines.join("\n");
}

export function InteractiveReportWorkspace({ fixedTaskId }: { fixedTaskId?: string }) {
  const locale = useActiveLocale();
  const isKo = locale === "ko";

  const [reportsMap, setReportsMap] = React.useState<Record<string, WebsitePostureReport>>(() => ({
    ...INITIAL_POSTURE_REPORTS,
  }));
  const [selectedTaskId, setSelectedTaskId] = React.useState<string>(() =>
    fixedTaskId && INITIAL_POSTURE_REPORTS[fixedTaskId] ? fixedTaskId : "t-acme-web",
  );

  React.useEffect(() => {
    if (fixedTaskId && reportsMap[fixedTaskId]) {
      setSelectedTaskId(fixedTaskId);
    }
  }, [fixedTaskId, reportsMap]);

  const report = reportsMap[selectedTaskId] ?? reportsMap["t-acme-web"];

  // 섹션 필터 & 포커스 하이라이트
  const [docFilter, setDocFilter] = React.useState<"all" | "risks" | "strengths" | "followups">("all");
  const [focusedId, setFocusedId] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);

  // 음성 낭독 상태 (Supertonic-3 ONNX 기본 + 브라우저 음성 폴백)
  const ttsState = useSupertonicTts();
  const [narrating, setNarrating] = React.useState(false);
  const [narrationLabel, setNarrationLabel] = React.useState("");
  const [speechRate, setSpeechRate] = React.useState<1 | 1.2>(1);
  const cancelNarrationRef = React.useRef(false);

  // 추가 심층 분석 결과 (taskId별 누적)
  const [followUpsByTask, setFollowUpsByTask] = React.useState<Record<string, FollowUpAnalysisRecord[]>>({});
  const [runningRiskId, setRunningRiskId] = React.useState<string | null>(null);
  const followUps = followUpsByTask[report.taskId] ?? [];

  // 우측 코파일럿 대화 상태
  const [voiceReplyOn, setVoiceReplyOn] = React.useState(true);
  const [questionInput, setQuestionInput] = React.useState("");
  const [turnsByTask, setTurnsByTask] = React.useState<Record<string, CopilotTurn[]>>({});
  const chatEndRef = React.useRef<HTMLDivElement | null>(null);

  // 새 사이트 진단 다이얼로그
  const [newSiteOpen, setNewSiteOpen] = React.useState(false);
  const [newSiteUrl, setNewSiteUrl] = React.useState("");
  const [scanningNewSite, setScanningNewSite] = React.useState(false);

  const defaultWelcomeTurn: CopilotTurn = React.useMemo(
    () => ({
      id: `welcome-${report.taskId}`,
      role: "assistant",
      time: report.inspectedAt.slice(11) || "10:45:00",
      text: `${report.targetName} (${report.targetDomain}) 분석 보고서가 준비되었습니다. 위험 구간 ${report.risks.length}건과 방어가 잘된 보안 통제 ${report.strengths.length}건이 정리되어 있습니다.\n\n상단 [전체 브리핑]으로 음성 설명을 듣거나, 특정 항목이 왜 위험한지 근거를 물어보시고 추가 심층 분석도 지시해 보세요.`,
    }),
    [report],
  );

  const turns = turnsByTask[report.taskId] ?? [defaultWelcomeTurn];

  const appendTurn = React.useCallback((taskId: string, turn: CopilotTurn, baseWelcome: CopilotTurn) => {
    setTurnsByTask((prev) => {
      const cur = prev[taskId] ?? [baseWelcome];
      return { ...prev, [taskId]: [...cur, turn] };
    });
  }, []);

  const updateTurn = React.useCallback((taskId: string, turnId: string, updater: (t: CopilotTurn) => CopilotTurn) => {
    setTurnsByTask((prev) => {
      const cur = prev[taskId] ?? [];
      return { ...prev, [taskId]: cur.map((item) => (item.id === turnId ? updater(item) : item)) };
    });
  }, []);

  React.useEffect(() => {
    if (turns.length > 0) {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [turns.length]);

  const stopNarration = React.useCallback(() => {
    cancelNarrationRef.current = true;
    stopSpeaking();
    setNarrating(false);
    setNarrationLabel("");
  }, []);

  React.useEffect(() => {
    return () => {
      cancelNarrationRef.current = true;
      stopSpeaking();
    };
  }, []);

  const focusSection = React.useCallback((id?: string) => {
    if (!id) return;
    setFocusedId(id);
    if (typeof document !== "undefined") {
      const el = document.getElementById(`report-card-${id}`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, []);

  // 여러 섹션을 순차적으로 읽어주며 화면 하이라이트를 이동시키는 큐 플레이어 (Supertonic-3 ONNX / 브라우저 폴백)
  const playSegments = React.useCallback(
    (segments: NarrationSegment[]) => {
      if (segments.length === 0) return;
      stopNarration();
      cancelNarrationRef.current = false;

      if (typeof window === "undefined") return;

      setNarrating(true);
      let idx = 0;

      const next = () => {
        if (cancelNarrationRef.current || idx >= segments.length) {
          setNarrating(false);
          setNarrationLabel("");
          return;
        }
        const seg = segments[idx++];
        setNarrationLabel(seg.label);
        focusSection(seg.sectionId);

        speakText(seg.text, locale, {
          rate: speechRate,
          onEnd: () => {
            if (!cancelNarrationRef.current) next();
          },
          onError: () => {
            setNarrating(false);
            setNarrationLabel("");
          },
        });
      };

      stopSpeaking();
      next();
    },
    [focusSection, locale, speechRate, stopNarration],
  );

  function playFullBriefing() {
    setDocFilter("all");
    const segs: NarrationSegment[] = [
      { sectionId: "exec", label: "종합 진단 요약", text: report.executiveVoiceScript },
      ...report.risks.map((r, i) => ({
        sectionId: r.id,
        label: `위험 ${i + 1}. ${r.title}`,
        text: r.voiceScript,
      })),
      ...report.strengths.map((s, i) => ({
        sectionId: s.id,
        label: `양호 방어 ${i + 1}. ${s.title}`,
        text: s.voiceScript,
      })),
    ];
    playSegments(segs);
  }

  function playRisksOnly() {
    setDocFilter("all");
    playSegments(
      report.risks.map((r, i) => ({
        sectionId: r.id,
        label: `위험 ${i + 1}. ${r.title}`,
        text: r.voiceScript,
      })),
    );
  }

  function playStrengthsOnly() {
    setDocFilter("all");
    playSegments(
      report.strengths.map((s, i) => ({
        sectionId: s.id,
        label: `양호 방어 ${i + 1}. ${s.title}`,
        text: s.voiceScript,
      })),
    );
  }

  // 실시간 추가 심층 분석 실행기 (보고서 + 코파일럿 + 전역 트래픽 원장 동시 반영!)
  const executeFollowUpAnalysis = React.useCallback(
    async (risk: ReportRiskItem, fromChat = false) => {
      if (runningRiskId) return;
      const taskId = report.taskId;
      setRunningRiskId(risk.id);
      focusSection(risk.id);

      const steps = [
        `연관 엔드포인트 및 파라미터 스코프 수집 (${risk.followUpResult.probeEndpoint})`,
        `비파괴 심층 검증 명령 실행 (${risk.followUpResult.probeCommand})`,
        `응답 헤더·본문 대조 및 보고서 섹션 병합`,
      ];

      const turnId = `followup-${Date.now()}`;
      if (!fromChat) {
        appendTurn(
          taskId,
          {
            id: `user-req-${Date.now()}`,
            role: "user",
            time: nowTime(),
            text: `'${risk.title}' 항목에 대해 ${risk.followUpActionTitle} 진행해 줘.`,
          },
          defaultWelcomeTurn,
        );
      }

      appendTurn(
        taskId,
        {
          id: turnId,
          role: "assistant",
          time: nowTime(),
          text: `추가 심층 분석 에이전트가 \`${risk.followUpResult.probeEndpoint}\` 구간을 점검하고 있습니다…`,
          followUpState: {
            title: risk.followUpActionTitle,
            stepIndex: 0,
            steps,
          },
        },
        defaultWelcomeTurn,
      );

      await new Promise((r) => setTimeout(r, 420));
      updateTurn(taskId, turnId, (t) => ({
        ...t,
        followUpState: t.followUpState ? { ...t.followUpState, stepIndex: 1 } : undefined,
      }));

      await new Promise((r) => setTimeout(r, 480));
      updateTurn(taskId, turnId, (t) => ({
        ...t,
        followUpState: t.followUpState ? { ...t.followUpState, stepIndex: 2 } : undefined,
      }));

      let trafficId: string | undefined;
      try {
        const res = await api.recordFollowUpProbe({
          taskId,
          endpoint: risk.followUpResult.probeEndpoint,
          command: risk.followUpResult.probeCommand,
          summary: risk.followUpResult.findingSummary,
          evidence: risk.followUpResult.evidenceSnippet,
        });
        trafficId = res.traffic_id;
      } catch {
        // ignore mock sync errors
      }

      const newRecord: FollowUpAnalysisRecord = {
        id: `fu-${Date.now()}`,
        targetRiskId: risk.id,
        title: risk.followUpActionTitle,
        createdAt: nowTime(),
        probeEndpoint: risk.followUpResult.probeEndpoint,
        steps,
        conclusion: risk.followUpResult.findingSummary,
        evidenceSnippet: risk.followUpResult.evidenceSnippet,
        trafficId,
      };

      setFollowUpsByTask((prev) => ({
        ...prev,
        [taskId]: [newRecord, ...(prev[taskId] ?? [])],
      }));

      updateTurn(taskId, turnId, (t) => ({
        ...t,
        text: risk.followUpResult.findingSummary,
        citedTitle: `추가 분석 실측 증거${trafficId ? ` · 트래픽 ${trafficId}` : ""}`,
        evidenceSnippet: risk.followUpResult.evidenceSnippet,
        followUpState: t.followUpState ? { ...t.followUpState, stepIndex: 3, trafficId } : undefined,
      }));

      setRunningRiskId(null);
      toast.success(isKo ? "추가 심층 분석 결과가 보고서에 반영되었습니다." : "Follow-up analysis added to report.");

      if (voiceReplyOn) {
        playSegments([
          {
            sectionId: newRecord.id,
            label: `추가 분석 완료 · ${risk.followUpActionTitle}`,
            text: risk.followUpResult.voiceReport,
          },
        ]);
      }
    },
    [
      appendTurn,
      defaultWelcomeTurn,
      focusSection,
      isKo,
      playSegments,
      report.taskId,
      runningRiskId,
      updateTurn,
      voiceReplyOn,
    ],
  );

  // 질문 제출 처리 (마이크 음성 질문 & 키보드 질문 공용)
  const submitQuestion = React.useCallback(
    (rawQuestion: string) => {
      const q = rawQuestion.trim();
      if (!q) return;
      const taskId = report.taskId;
      setQuestionInput("");

      appendTurn(
        taskId,
        {
          id: `u-${Date.now()}`,
          role: "user",
          time: nowTime(),
          text: q,
        },
        defaultWelcomeTurn,
      );

      const reply = answerReportQuestion(report, q);

      if (reply.triggerFollowUpRisk) {
        void executeFollowUpAnalysis(reply.triggerFollowUpRisk, true);
        return;
      }

      appendTurn(
        taskId,
        {
          id: `a-${Date.now() + 1}`,
          role: "assistant",
          time: nowTime(),
          text: reply.answer,
          citedTitle: reply.citedTitle,
          evidenceSnippet: reply.evidenceSnippet,
        },
        defaultWelcomeTurn,
      );

      if (reply.focusSectionId) {
        focusSection(reply.focusSectionId);
      }
      if (voiceReplyOn) {
        playSegments([
          {
            sectionId: reply.focusSectionId ?? "exec",
            label: "질의응답 음성 답변",
            text: reply.voiceText,
          },
        ]);
      }
    },
    [appendTurn, defaultWelcomeTurn, executeFollowUpAnalysis, focusSection, playSegments, report, voiceReplyOn],
  );

  const dictation = useSpeechDictation({
    continuous: false,
    onInterim: (txt) => setQuestionInput(txt),
    onFinal: (txt) => {
      setQuestionInput(txt);
      submitQuestion(txt);
    },
  });

  async function handleCopyMarkdown() {
    const ok = await copyText(reportToMarkdown(report, followUps));
    if (ok) {
      setCopied(true);
      toast.success(isKo ? "보고서 전문(Markdown)을 복사했습니다." : "Copied report Markdown.");
      setTimeout(() => setCopied(false), 1500);
    }
  }

  async function handleCreateCustomSiteReport(e: React.FormEvent) {
    e.preventDefault();
    const target = newSiteUrl.trim();
    if (!target || scanningNewSite) return;
    setScanningNewSite(true);
    await new Promise((r) => setTimeout(r, 750));
    const built = buildCustomSiteReport(target);
    setReportsMap((prev) => ({ ...prev, [built.taskId]: built }));
    setSelectedTaskId(built.taskId);
    setScanningNewSite(false);
    setNewSiteOpen(false);
    setNewSiteUrl("");
    toast.success(`${built.targetDomain} 보안 진단 보고서가 생성되었습니다.`);
  }

  const quickPrompts = [
    "어디가 위험하고 어디를 잘했는지 요약해 줘",
    "가장 위험한 항목이 왜 위험한지 패킷 근거 알려줘",
    "방어가 잘 되어 있는 보안 통제 근거 알려줘",
    "첫 번째 위험 구간 추가 심층 분석 진행해 줘",
  ];

  return (
    <div className="flex flex-col gap-4">
      {/* ── 상단 컨트롤 & 음성 브리핑 바 ── */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {!fixedTaskId ? (
            <>
              <Select
                value={selectedTaskId}
                onValueChange={(val) => {
                  stopNarration();
                  setSelectedTaskId(val);
                  setFocusedId(null);
                }}
              >
                <SelectTrigger className="h-8 w-[290px] text-xs font-medium">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.values(reportsMap).map((r) => (
                    <SelectItem key={r.taskId} value={r.taskId} className="text-xs">
                      {r.targetName} ({r.targetDomain})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Dialog open={newSiteOpen} onOpenChange={setNewSiteOpen}>
                <DialogTrigger asChild>
                  <Button variant="outline" size="sm" className="h-8 text-xs">
                    <PlusIcon className="size-3.5" />
                    {isKo ? "새 웹사이트 진단" : "Inspect Site"}
                  </Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-md">
                  <DialogHeader>
                    <DialogTitle className="text-base">
                      {isKo ? "새 웹사이트 양면 보안 진단 보고서 생성" : "Generate Website Posture Report"}
                    </DialogTitle>
                    <DialogDescription className="text-xs">
                      {isKo
                        ? "본인이 소유하거나 허가받은 점검 대상 도메인을 입력하면 위험 구간과 잘 구현된 방어 통제를 분석해 음성 브리핑 보고서를 생성합니다."
                        : "Enter an authorized target domain to generate a balanced vulnerability and defense report."}
                    </DialogDescription>
                  </DialogHeader>
                  <form onSubmit={handleCreateCustomSiteReport} className="space-y-4">
                    <Input
                      value={newSiteUrl}
                      onChange={(e) => setNewSiteUrl(e.target.value)}
                      placeholder="예: staging.myservice.local 또는 portal.acme.com"
                      className="text-xs"
                    />
                    <DialogFooter>
                      <Button type="button" variant="outline" size="sm" onClick={() => setNewSiteOpen(false)}>
                        취소
                      </Button>
                      <Button type="submit" size="sm" disabled={scanningNewSite || !newSiteUrl.trim()}>
                        {scanningNewSite && <Loader2Icon className="size-3.5 animate-spin" />}
                        {scanningNewSite ? "점검 및 보고서 합성 중…" : "진단 보고서 생성"}
                      </Button>
                    </DialogFooter>
                  </form>
                </DialogContent>
              </Dialog>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <FileTextIcon className="text-muted-foreground size-4" />
              <span className="text-sm font-semibold">{report.targetName}</span>
              <code className="bg-muted text-muted-foreground rounded px-1.5 py-0.5 font-mono text-xs">
                {report.targetDomain}
              </code>
            </div>
          )}
        </div>

        {/* 음성 브리핑 컨트롤러 */}
        <div className="flex flex-wrap items-center gap-1.5">
          {narrating ? (
            <Button size="sm" variant="destructive" className="h-8 text-xs" onClick={stopNarration}>
              <SquareIcon className="size-3 fill-current" />
              {narrationLabel ? `낭독 중지 (${narrationLabel.slice(0, 14)}…)` : "낭독 중지"}
            </Button>
          ) : (
            <>
              <Button size="sm" className="h-8 text-xs" onClick={playFullBriefing}>
                <Volume2Icon className="size-3.5" />
                {isKo ? "전체 음성 브리핑" : "Read Full Report"}
              </Button>
              <Button size="sm" variant="outline" className="h-8 text-xs" onClick={playRisksOnly}>
                {isKo ? "위험 구간만 듣기" : "Risks Only"}
              </Button>
              <Button size="sm" variant="outline" className="h-8 text-xs" onClick={playStrengthsOnly}>
                {isKo ? "잘된 방어 듣기" : "Defenses Only"}
              </Button>
            </>
          )}

          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-8 px-2 font-mono text-xs tabular-nums"
            onClick={() => setSpeechRate((r) => (r === 1 ? 1.2 : 1))}
            title="음성 낭독 속도"
          >
            {speechRate}x
          </Button>

          <Select
            value={ttsState.voiceStyle}
            onValueChange={(v) => supertonicTts.setVoiceStyle(v as SupertonicVoiceId)}
          >
            <SelectTrigger className="h-8 w-[124px] text-xs" title="Supertonic-3 음성 스타일">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SUPERTONIC_VOICES.map((v) => (
                <SelectItem key={v.id} value={v.id} className="text-xs">
                  {isKo ? v.labelKo : v.labelEn}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            type="button"
            size="sm"
            variant={ttsState.status === "ready" ? "secondary" : "outline"}
            className="h-8 gap-1.5 text-xs"
            disabled={ttsState.status === "loading"}
            onClick={() => {
              if (ttsState.engine === "browser") {
                supertonicTts.setEngine("supertonic");
                if (ttsState.status === "idle" || ttsState.status === "error") {
                  void supertonicTts.ensureLoaded();
                }
              } else if (ttsState.status === "idle" || ttsState.status === "error") {
                void supertonicTts.ensureLoaded();
              } else if (ttsState.status === "ready") {
                supertonicTts.setEngine("browser");
              }
            }}
            title={
              ttsState.error
                ? `Supertonic 오류: ${ttsState.error}`
                : isKo
                  ? "Supertonic-3 온디바이스 TTS 모델 로드 / 브라우저 음성 전환"
                  : "Load Supertonic-3 ONNX TTS or switch to browser voice"
            }
          >
            {ttsState.status === "loading" ? (
              <>
                <Loader2Icon className="size-3 animate-spin" />
                {`Supertonic ${ttsState.progress}%`}
              </>
            ) : ttsState.synthesizing ? (
              <>
                <Loader2Icon className="size-3 animate-spin" />
                {isKo ? "합성 중…" : "Synthesizing…"}
              </>
            ) : ttsState.engine === "supertonic" && ttsState.status === "ready" ? (
              isKo ? (
                `Supertonic · ${ttsState.provider?.toUpperCase() ?? "ONNX"}`
              ) : (
                `Supertonic · ${ttsState.provider?.toUpperCase() ?? "ONNX"}`
              )
            ) : ttsState.engine === "browser" ? (
              isKo ? (
                "브라우저 음성"
              ) : (
                "Browser TTS"
              )
            ) : ttsState.status === "error" ? (
              isKo ? (
                "Supertonic 재시도"
              ) : (
                "Retry Supertonic"
              )
            ) : isKo ? (
              "Supertonic 로드"
            ) : (
              "Load Supertonic"
            )}
          </Button>

          <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => void handleCopyMarkdown()}>
            {copied ? <CheckIcon className="size-3.5" /> : <CopyIcon className="size-3.5" />}
            {isKo ? "복사" : "Copy"}
          </Button>
        </div>
      </div>

      {/* ── 메인 2단 워크스페이스: 좌측 보고서(7) + 우측 음성 Q&A·추가분석 코파일럿(5) ── */}
      <div className="grid items-start gap-4 lg:grid-cols-12">
        {/* 좌측: 양면 보안 진단 보고서 본문 */}
        <div className="space-y-4 lg:col-span-7">
          {/* 종합 보안 성숙도 & 총평 */}
          <Card
            id="report-card-exec"
            className={cn("transition-shadow", focusedId === "exec" && "ring-2 ring-primary/40")}
          >
            <CardContent className="space-y-4 p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-semibold">{report.targetName}</h2>
                    <Badge
                      variant={report.postureGrade === "위험 높음" ? "destructive" : "secondary"}
                      className="text-[11px]"
                    >
                      {report.postureGrade}
                    </Badge>
                  </div>
                  <p className="text-muted-foreground mt-0.5 text-xs">
                    대상 도메인 <code className="font-mono">{report.targetDomain}</code> · 최근 점검{" "}
                    {report.inspectedAt}
                  </p>
                </div>

                <div className="min-w-[150px] text-right">
                  <div className="flex items-baseline justify-end gap-1">
                    <span className="text-muted-foreground text-xs">보안 성숙도</span>
                    <span className="text-xl font-semibold tabular-nums">{report.postureScore}</span>
                    <span className="text-muted-foreground text-xs">/ 100</span>
                  </div>
                  <Progress value={report.postureScore} className="mt-1.5 h-1.5" />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-lg border bg-muted/20 px-3 py-2">
                  <span className="text-muted-foreground text-[11px]">위험 구간 (조치 필요)</span>
                  <p className="mt-0.5 text-lg font-semibold tabular-nums text-red-500">{report.risks.length}건</p>
                </div>
                <div className="rounded-lg border bg-muted/20 px-3 py-2">
                  <span className="text-muted-foreground text-[11px]">방어 우수 (검증 통과)</span>
                  <p className="mt-0.5 text-lg font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {report.strengths.length}건
                  </p>
                </div>
                <div className="rounded-lg border bg-muted/20 px-3 py-2">
                  <span className="text-muted-foreground text-[11px]">추가 심층 분석 완료</span>
                  <p className="mt-0.5 text-lg font-semibold tabular-nums">{followUps.length}건</p>
                </div>
              </div>

              <p className="text-sm leading-relaxed">{report.executiveSummary}</p>

              <div className="rounded-lg border bg-muted/30 p-3">
                <p className="text-xs font-semibold">권장 패치 우선순위</p>
                <ul className="text-muted-foreground mt-1.5 space-y-1 text-xs">
                  {report.priorities.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              </div>
            </CardContent>
          </Card>

          {/* 섹션 필터 탭 */}
          <Tabs value={docFilter} onValueChange={(v) => setDocFilter(v as typeof docFilter)}>
            <TabsList>
              <TabsTrigger value="all" className="text-xs">
                전체 보기
              </TabsTrigger>
              <TabsTrigger value="risks" className="text-xs">
                위험 구간 ({report.risks.length})
              </TabsTrigger>
              <TabsTrigger value="strengths" className="text-xs">
                잘된 방어 ({report.strengths.length})
              </TabsTrigger>
              <TabsTrigger value="followups" className="text-xs">
                추가 분석 결과 ({followUps.length})
              </TabsTrigger>
            </TabsList>

            <TabsContent value={docFilter} className="mt-3 space-y-4">
              {/* 1. 위험 구간 섹션 */}
              {(docFilter === "all" || docFilter === "risks") && (
                <section className="space-y-3">
                  <div className="flex items-center gap-1.5 px-0.5">
                    <ShieldAlertIcon className="size-4 text-red-500" />
                    <h3 className="text-sm font-semibold">어디가 왜 위험한가 — 확인된 취약 구간 및 실측 근거</h3>
                  </div>

                  {report.risks.map((risk) => {
                    const relatedFollowUps = followUps.filter((f) => f.targetRiskId === risk.id);
                    const isRunningThis = runningRiskId === risk.id;
                    return (
                      <Card
                        key={risk.id}
                        id={`report-card-${risk.id}`}
                        className={cn("transition-shadow", focusedId === risk.id && "ring-2 ring-primary/45")}
                      >
                        <CardContent className="space-y-3.5 p-4">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <StatusBadge domain="severity" value={risk.severity} dot />
                                <Badge variant="outline" className="text-[10px] font-normal">
                                  {risk.category}
                                </Badge>
                                <h4 className="text-sm font-semibold">{risk.title}</h4>
                              </div>
                              <code className="text-muted-foreground block font-mono text-xs">{risk.endpoint}</code>
                            </div>
                          </div>

                          <div className="space-y-2 text-xs leading-relaxed">
                            <div>
                              <span className="font-semibold">왜 위험한가: </span>
                              <span className="text-muted-foreground">{risk.whyDangerous}</span>
                            </div>
                            <div>
                              <span className="font-semibold">판정 근거: </span>
                              <span className="text-muted-foreground">{risk.evidenceSummary}</span>
                            </div>
                          </div>

                          {/* 실측 패킷 근거 박스 */}
                          <div className="rounded-lg border bg-muted/40 p-2.5">
                            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                              <span className="text-muted-foreground font-medium">실측 요청·응답 증거 스냅샷</span>
                              <div className="flex items-center gap-2.5">
                                {risk.findingRef && (
                                  <Link
                                    href={`/function/findings/detail?id=${risk.findingRef}`}
                                    className="text-primary inline-flex items-center gap-0.5 font-mono hover:underline"
                                  >
                                    취약점 #{risk.findingRef}
                                    <ArrowUpRightIcon className="size-3" />
                                  </Link>
                                )}
                                {risk.trafficRef && (
                                  <Link
                                    href="/function/traffic"
                                    className="text-muted-foreground hover:text-foreground inline-flex items-center gap-0.5 font-mono"
                                  >
                                    패킷 {risk.trafficRef}
                                    <ArrowUpRightIcon className="size-3" />
                                  </Link>
                                )}
                              </div>
                            </div>
                            <pre className="overflow-x-auto whitespace-pre-wrap font-mono text-[11px] leading-5">
                              {risk.evidencePacket}
                            </pre>
                          </div>

                          <div className="rounded-md bg-muted/25 px-3 py-2 text-xs leading-relaxed">
                            <span className="font-semibold">권장 패치: </span>
                            <span className="text-muted-foreground">{risk.remediation}</span>
                          </div>

                          {/* 해당 항목에 수행된 추가 심층 분석 결과가 있으면 바로 아래 인라인 표시 */}
                          {relatedFollowUps.map((fu) => (
                            <div
                              key={fu.id}
                              id={`report-card-${fu.id}`}
                              className="space-y-1.5 rounded-lg border border-primary/30 bg-primary/5 p-3 text-xs"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold">[추가 심층 분석 반영됨] {fu.title}</span>
                                <span className="text-muted-foreground font-mono text-[10px]">{fu.createdAt}</span>
                              </div>
                              <p className="leading-relaxed">{fu.conclusion}</p>
                              <pre className="overflow-x-auto rounded bg-background/80 px-2.5 py-1.5 font-mono text-[11px]">
                                {fu.evidenceSnippet}
                              </pre>
                            </div>
                          ))}

                          <Separator />

                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs"
                              onClick={() =>
                                playSegments([{ sectionId: risk.id, label: risk.title, text: risk.voiceScript }])
                              }
                            >
                              <Volume2Icon className="size-3.5" />
                              음성 설명 듣기
                            </Button>

                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-7 text-xs"
                              onClick={() => submitQuestion(`${risk.title} 항목이 왜 위험한지 근거 알려줘`)}
                            >
                              <MessageSquareTextIcon className="size-3.5" />
                              근거 질문하기
                            </Button>

                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              className="ml-auto h-7 text-xs"
                              disabled={Boolean(runningRiskId)}
                              onClick={() => void executeFollowUpAnalysis(risk)}
                            >
                              {isRunningThis ? (
                                <Loader2Icon className="size-3.5 animate-spin" />
                              ) : (
                                <SearchCheckIcon className="size-3.5" />
                              )}
                              {isRunningThis ? "추가 분석 실행 중…" : risk.followUpActionTitle}
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </section>
              )}

              {/* 2. 잘된 방어 통제 섹션 */}
              {(docFilter === "all" || docFilter === "strengths") && (
                <section className="space-y-3 pt-1">
                  <div className="flex items-center gap-1.5 px-0.5">
                    <ShieldCheckIcon className="size-4 text-emerald-600 dark:text-emerald-400" />
                    <h3 className="text-sm font-semibold">어디가 잘 되어 있는가 — 검증 통과한 양호 보안 통제</h3>
                  </div>

                  {report.strengths.map((good) => (
                    <Card
                      key={good.id}
                      id={`report-card-${good.id}`}
                      className={cn("transition-shadow", focusedId === good.id && "ring-2 ring-primary/45")}
                    >
                      <CardContent className="space-y-3 p-4">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge
                                variant="outline"
                                className="border-emerald-500/40 text-[11px] text-emerald-600 dark:text-emerald-400"
                              >
                                <CheckCircle2Icon className="mr-1 size-3" />
                                방어 양호
                              </Badge>
                              <Badge variant="outline" className="text-[10px] font-normal">
                                {good.category}
                              </Badge>
                              <h4 className="text-sm font-semibold">{good.title}</h4>
                            </div>
                            <code className="text-muted-foreground block font-mono text-xs">{good.scope}</code>
                          </div>

                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-7 shrink-0 text-xs"
                            onClick={() =>
                              playSegments([{ sectionId: good.id, label: good.title, text: good.voiceScript }])
                            }
                          >
                            <Volume2Icon className="size-3.5" />
                            음성으로 듣기
                          </Button>
                        </div>

                        <div className="space-y-1.5 text-xs leading-relaxed">
                          <div>
                            <span className="font-semibold">우수 구현 사항: </span>
                            <span className="text-muted-foreground">{good.whatWasGood}</span>
                          </div>
                          <div>
                            <span className="font-semibold">차단 검증 근거: </span>
                            <span className="text-muted-foreground">{good.verificationBasis}</span>
                          </div>
                        </div>

                        <pre className="overflow-x-auto whitespace-pre-wrap rounded-md border bg-muted/30 px-3 py-2 font-mono text-[11px] leading-5">
                          {good.verificationLog}
                        </pre>
                      </CardContent>
                    </Card>
                  ))}
                </section>
              )}

              {/* 3. 추가 분석 전용 탭 선택 시 */}
              {docFilter === "followups" && (
                <section className="space-y-3">
                  {followUps.length === 0 ? (
                    <Card>
                      <CardContent className="text-muted-foreground py-12 text-center text-xs">
                        아직 실행된 추가 심층 분석이 없습니다. 각 위험 항목의 [추가 분석] 버튼을 누르거나 우측 창에서
                        음성으로 &quot;첫 번째 취약점 추가 분석해 줘&quot;라고 말씀해 보세요.
                      </CardContent>
                    </Card>
                  ) : (
                    followUps.map((fu) => (
                      <Card key={fu.id}>
                        <CardContent className="space-y-2.5 p-4 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-semibold">{fu.title}</span>
                            <span className="text-muted-foreground font-mono">{fu.createdAt}</span>
                          </div>
                          <code className="text-muted-foreground block font-mono">{fu.probeEndpoint}</code>
                          <p className="leading-relaxed">{fu.conclusion}</p>
                          <pre className="overflow-x-auto rounded-md border bg-muted/40 p-2.5 font-mono text-[11px]">
                            {fu.evidenceSnippet}
                          </pre>
                        </CardContent>
                      </Card>
                    ))
                  )}
                </section>
              )}
            </TabsContent>
          </Tabs>
        </div>

        {/* 우측: 보고서 음성 질의응답 & 추가 분석 코파일럿 */}
        <Card className="flex flex-col lg:sticky lg:top-16 lg:col-span-5 lg:max-h-[calc(100svh-5.5rem)]">
          <CardHeader className="flex-row items-center justify-between border-b px-4 py-3">
            <div>
              <CardTitle className="text-sm">보고서 질의응답 · 추가 분석 에이전트</CardTitle>
              <p className="text-muted-foreground mt-0.5 text-[11px]">
                음성·텍스트로 위험 근거를 묻거나 후속 심층 분석을 지시하세요
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant={voiceReplyOn ? "secondary" : "ghost"}
              className="h-7 gap-1 px-2 text-xs"
              onClick={() => {
                const next = !voiceReplyOn;
                setVoiceReplyOn(next);
                if (!next) stopNarration();
              }}
              title="답변 자동 음성 낭독"
            >
              {voiceReplyOn ? <Volume2Icon className="size-3.5" /> : <VolumeXIcon className="size-3.5" />}
              음성 답변
            </Button>
          </CardHeader>

          {/* 대화 로그 */}
          <CardContent className="min-h-[320px] flex-1 space-y-3 overflow-y-auto p-4">
            <div className="flex flex-wrap gap-1.5">
              {quickPrompts.map((qp) => (
                <button
                  key={qp}
                  type="button"
                  onClick={() => submitQuestion(qp)}
                  className="hover:bg-accent text-muted-foreground hover:text-foreground rounded-md border px-2 py-1 text-left text-[11px] transition"
                >
                  {qp}
                </button>
              ))}
            </div>

            <div className="space-y-3 pt-1">
              {turns.map((turn) => (
                <div
                  key={turn.id}
                  className={cn(
                    "flex flex-col gap-1.5 rounded-lg p-3 text-xs leading-relaxed",
                    turn.role === "user" ? "bg-primary text-primary-foreground ml-8" : "bg-muted/50 mr-2 border",
                  )}
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] opacity-75">
                    <span className="font-medium">{turn.role === "user" ? "질문 · 지시" : "ARTEX 분석 에이전트"}</span>
                    <span className="font-mono tabular-nums">{turn.time}</span>
                  </div>

                  <p className="whitespace-pre-wrap">{turn.text}</p>

                  {/* 실시간 추가 분석 스텝 진행률 표시 */}
                  {turn.followUpState && (
                    <div className="mt-1.5 space-y-1.5 rounded-md border bg-background p-2.5">
                      <div className="flex items-center justify-between text-[11px] font-medium">
                        <span>{turn.followUpState.title}</span>
                        <span className="text-muted-foreground font-mono text-[10px]">
                          {turn.followUpState.stepIndex >= 3 ? "완료" : `${turn.followUpState.stepIndex + 1} / 3`}
                        </span>
                      </div>
                      {turn.followUpState.steps.map((st, sIdx) => {
                        const done = turn.followUpState!.stepIndex > sIdx;
                        const active = turn.followUpState!.stepIndex === sIdx;
                        return (
                          <div key={st} className="flex items-center gap-1.5 text-[11px]">
                            {done ? (
                              <CheckCircle2Icon className="size-3.5 shrink-0 text-emerald-500" />
                            ) : active ? (
                              <Loader2Icon className="size-3.5 shrink-0 animate-spin text-primary" />
                            ) : (
                              <span className="size-3.5 shrink-0 rounded-full border" />
                            )}
                            <span className={cn("truncate", !done && !active && "text-muted-foreground")}>{st}</span>
                          </div>
                        );
                      })}
                      {turn.followUpState.trafficId && (
                        <div className="pt-1 text-right">
                          <Link
                            href="/function/traffic"
                            className="text-primary inline-flex items-center gap-0.5 font-mono text-[11px] hover:underline"
                          >
                            캡처된 검증 패킷 ({turn.followUpState.trafficId}) 열기
                            <ArrowUpRightIcon className="size-3" />
                          </Link>
                        </div>
                      )}
                    </div>
                  )}

                  {/* 첨부된 실측 근거 패킷/로그 */}
                  {turn.evidenceSnippet && (
                    <div className="mt-1.5 rounded-md border bg-background p-2.5">
                      {turn.citedTitle && (
                        <p className="text-muted-foreground mb-1 text-[10px] font-medium">{turn.citedTitle}</p>
                      )}
                      <pre className="overflow-x-auto whitespace-pre-wrap font-mono text-[11px] leading-5">
                        {turn.evidenceSnippet}
                      </pre>
                    </div>
                  )}
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>
          </CardContent>

          {/* 하단 음성 + 텍스트 질문 컴포저 */}
          <div className="border-t p-3">
            {dictation.listening && (
              <div className="mb-2 flex items-center justify-between rounded-md bg-muted/60 px-2.5 py-1.5 text-xs">
                <span className="flex items-center gap-1.5">
                  <span className="size-1.5 animate-pulse rounded-full bg-red-500" />
                  음성 질문 듣는 중… {dictation.liveDbfs !== null ? `(${dictation.liveDbfs} dBFS)` : ""}
                </span>
                <span className="text-muted-foreground text-[11px]">말씀이 끝나면 자동 질문됩니다</span>
              </div>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitQuestion(questionInput);
              }}
              className="flex items-end gap-2"
            >
              <Textarea
                rows={2}
                value={questionInput}
                onChange={(e) => setQuestionInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    submitQuestion(questionInput);
                  }
                }}
                placeholder="예: 검색창은 왜 위험해? 근거 알려줘 / 잘 막은 건 뭐야? / 추가 분석 진행해 줘"
                className="min-h-10 flex-1 resize-none text-xs"
              />
              <Button
                type="button"
                size="icon"
                variant={dictation.listening ? "destructive" : "outline"}
                onClick={dictation.toggle}
                title={dictation.listening ? "음성 인식 중지" : "음성으로 질문·지시하기"}
                aria-label="음성으로 질문하기"
              >
                {dictation.listening ? <MicOffIcon className="size-4" /> : <MicIcon className="size-4" />}
              </Button>
              <Button
                type="submit"
                size="icon"
                disabled={!questionInput.trim()}
                title="질문 전송"
                aria-label="질문 전송"
              >
                <ArrowUpIcon className="size-4" />
              </Button>
            </form>
          </div>
        </Card>
      </div>
    </div>
  );
}
