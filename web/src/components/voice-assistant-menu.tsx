"use client";

import * as React from "react";

import { useRouter } from "next/navigation";

import { CornerDownLeftIcon, Loader2Icon, MicIcon, MicOffIcon, Volume2Icon, VolumeXIcon } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { speakText, stopSpeaking, useSpeechDictation, useSupertonicTts } from "@/hooks/use-speech-io";
import { useActiveLocale } from "@/i18n/locale-store";
import { api } from "@/lib/api";
import { SUPERTONIC_VOICES, type SupertonicVoiceId, supertonicTts } from "@/lib/supertonic-tts";

const TTS_PREF_KEY = "artex.voice.tts";

export function VoiceAssistantMenu() {
  const router = useRouter();
  const locale = useActiveLocale();
  const isKo = locale === "ko";

  const [open, setOpen] = React.useState(false);
  const [ttsOn, setTtsOn] = React.useState(true);
  const [commandText, setCommandText] = React.useState("");
  const [lastReply, setLastReply] = React.useState("");
  const ttsState = useSupertonicTts();

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = window.localStorage.getItem(TTS_PREF_KEY);
    if (saved === "0") setTtsOn(false);
  }, []);

  const announce = React.useCallback(
    (msg: string) => {
      setLastReply(msg);
      if (ttsOn) speakText(msg, locale);
    },
    [locale, ttsOn],
  );

  const runVoiceCommand = React.useCallback(
    async (raw: string) => {
      const text = raw.trim();
      if (!text) return;
      const norm = text.toLowerCase();
      const compact = norm.replace(/\s+/g, "");

      // 1) 승인 처리 명령 (예: "102번 허용", "승인 허용", "승인 거부")
      if (
        compact.includes("승인허용") ||
        compact.includes("대기승인") ||
        (compact.includes("허용") &&
          (compact.includes("번") || compact.includes("승인") || compact.includes("대기"))) ||
        norm.includes("approve pending")
      ) {
        const pending = await api.interceptPending();
        if (pending.length === 0) {
          announce(isKo ? "현재 대기 중인 승인 요청이 없습니다." : "There are no pending approval requests.");
          return;
        }
        const numMatch = norm.match(/\d+/);
        const target = (numMatch ? pending.find((p) => p.id === Number(numMatch[0])) : undefined) ?? pending[0];
        await api.interceptDecide(target.id, "allowed");
        window.dispatchEvent(new CustomEvent("artex:approval-updated"));
        const msg = isKo
          ? `승인 요청 #${target.id} (${target.tool_name}) 실행을 허용했습니다.`
          : `Allowed approval request #${target.id}.`;
        toast.success(msg);
        announce(msg);
        return;
      }

      if (
        compact.includes("승인거부") ||
        (compact.includes("거부") &&
          (compact.includes("번") || compact.includes("승인") || compact.includes("대기"))) ||
        norm.includes("deny pending")
      ) {
        const pending = await api.interceptPending();
        if (pending.length === 0) {
          announce(isKo ? "현재 대기 중인 승인 요청이 없습니다." : "There are no pending approval requests.");
          return;
        }
        const numMatch = norm.match(/\d+/);
        const target = (numMatch ? pending.find((p) => p.id === Number(numMatch[0])) : undefined) ?? pending[0];
        await api.interceptDecide(target.id, "denied");
        window.dispatchEvent(new CustomEvent("artex:approval-updated"));
        const msg = isKo
          ? `승인 요청 #${target.id} (${target.tool_name}) 실행을 거부했습니다.`
          : `Denied approval request #${target.id}.`;
        toast.success(msg);
        announce(msg);
        return;
      }

      // 2) 대기 중인 승인 읽기
      if (
        compact.includes("승인읽") ||
        compact.includes("승인대기") ||
        compact.includes("대기중") ||
        norm.includes("read approval")
      ) {
        const pending = await api.interceptPending();
        if (pending.length === 0) {
          announce(isKo ? "대기 중인 승인 요청이 없습니다." : "No pending approvals.");
          return;
        }
        const first = pending[0];
        const msg = isKo
          ? `승인 대기 총 ${pending.length}건 중 #${first.id}, 작업 ${first.task_id ?? "세션"}, 도구 ${first.tool_name}. 사유: ${first.reason ?? "수동 확인 필요"}`
          : `${pending.length} pending. First is #${first.id} on ${first.tool_name}.`;
        announce(msg);
        router.push("/system/intercept/approvals");
        return;
      }

      // 3) 시스템 점검 현황 브리핑
      if (
        compact.includes("브리핑") ||
        compact.includes("현황") ||
        compact.includes("상태요약") ||
        compact.includes("요약해") ||
        norm.includes("brief") ||
        norm.includes("status")
      ) {
        const [taskRes, pending, findings] = await Promise.all([api.tasks(), api.interceptPending(), api.findings()]);
        const runningCount = taskRes.tasks.filter((t) => t.status === "running" && !t.paused).length;
        const highCount = findings.filter((f) => f.severity === "critical" || f.severity === "high").length;
        const msg = isKo
          ? `현재 실행 중인 작업 ${runningCount}건, 고위험 이상 취약점 ${highCount}건, 수동 승인 대기 ${pending.length}건입니다.`
          : `${runningCount} active tasks, ${highCount} high or critical findings, and ${pending.length} pending approvals.`;
        toast.message(msg);
        announce(msg);
        return;
      }

      // 4) 네비게이션 라우팅
      const routes: Array<{ keys: string[]; url: string; ko: string; en: string }> = [
        {
          keys: ["대시보드", "개요", "dashboard", "overview"],
          url: "/dashboard",
          ko: "전체 개요로 이동합니다.",
          en: "Opening Dashboard.",
        },
        {
          keys: ["분석보고서", "보고서", "리포트", "진단보고서", "report"],
          url: "/function/reports",
          ko: "웹사이트 분석 보고서 및 음성 브리핑 화면으로 이동합니다.",
          en: "Opening Analysis Reports.",
        },
        {
          keys: ["대화", "채팅", "메인에이전트", "chat"],
          url: "/chat",
          ko: "에이전트 대화 화면으로 이동합니다.",
          en: "Opening Chat.",
        },
        {
          keys: ["작업목록", "작업", "태스크", "tasks"],
          url: "/function/tasks",
          ko: "작업 목록으로 이동합니다.",
          en: "Opening Tasks.",
        },
        {
          keys: ["취약점", "발견", "findings"],
          url: "/function/findings",
          ko: "발견된 취약점 목록으로 이동합니다.",
          en: "Opening Findings.",
        },
        {
          keys: ["트래픽", "패킷", "traffic"],
          url: "/function/traffic",
          ko: "트래픽 화면으로 이동합니다.",
          en: "Opening Traffic.",
        },
        {
          keys: ["도구실행", "명령기록", "commands"],
          url: "/function/commands",
          ko: "도구 실행 기록으로 이동합니다.",
          en: "Opening Tool runs.",
        },
        { keys: ["자산", "assets"], url: "/function/assets", ko: "자산 목록으로 이동합니다.", en: "Opening Assets." },
        {
          keys: ["승인", "approvals"],
          url: "/system/intercept/approvals",
          ko: "승인 기록으로 이동합니다.",
          en: "Opening Approvals.",
        },
        {
          keys: ["차단규칙", "가로채기", "stt", "인터셉트", "intercept"],
          url: "/system/intercept",
          ko: "차단 규칙 화면으로 이동합니다.",
          en: "Opening Intercept rules.",
        },
        { keys: ["로그", "logs"], url: "/system/logs", ko: "시스템 로그로 이동합니다.", en: "Opening Logs." },
        {
          keys: ["설정", "settings"],
          url: "/system/settings",
          ko: "시스템 설정으로 이동합니다.",
          en: "Opening Settings.",
        },
      ];

      for (const route of routes) {
        if (route.keys.some((k) => compact.includes(k.replace(/\s+/g, "")))) {
          router.push(route.url);
          announce(isKo ? route.ko : route.en);
          return;
        }
      }

      // 5) 그 외 자연어 발화는 에이전트 대화창으로 전달
      router.push(`/chat?voice=${encodeURIComponent(text)}`);
      announce(isKo ? "대화 창으로 이동해 요청을 입력했습니다." : "Opened Chat with your spoken prompt.");
    },
    [announce, isKo, router],
  );

  const speech = useSpeechDictation({
    continuous: false,
    onFinal: (txt) => {
      setCommandText(txt);
      void runVoiceCommand(txt);
    },
  });

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && (e.key === "v" || e.key === "V" || e.code === "KeyV")) {
        e.preventDefault();
        setOpen(true);
        speech.toggle();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [speech]);

  function toggleTts() {
    const next = !ttsOn;
    setTtsOn(next);
    if (!next) stopSpeaking();
    if (typeof window !== "undefined") {
      window.localStorage.setItem(TTS_PREF_KEY, next ? "1" : "0");
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!commandText.trim()) return;
    void runVoiceCommand(commandText);
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          size="icon"
          variant={speech.listening ? "secondary" : "default"}
          className="relative"
          aria-label={isKo ? "음성 제어 (⌥V)" : "Voice control (⌥V)"}
          title={isKo ? "음성 제어 (⌥V)" : "Voice control (⌥V)"}
        >
          <MicIcon className={speech.listening ? "text-red-500" : undefined} />
          {speech.listening && (
            <span className="absolute top-1.5 right-1.5 size-1.5 animate-pulse rounded-full bg-red-500" />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80">
        <div className="flex flex-col gap-3.5">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1">
              <h4 className="font-medium text-sm leading-none">{isKo ? "음성 명령" : "Voice Control"}</h4>
              <p className="text-muted-foreground text-xs">
                {isKo
                  ? "화면 이동, 현황 브리핑, 승인 요청 처리 (⌥V)"
                  : "Navigate, brief status, or decide approvals (⌥V)"}
              </p>
            </div>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="size-7 shrink-0"
              onClick={toggleTts}
              title={isKo ? "음성 응답 읽기 전환" : "Toggle spoken replies"}
            >
              {ttsOn ? (
                <Volume2Icon className="size-3.5" />
              ) : (
                <VolumeXIcon className="size-3.5 text-muted-foreground" />
              )}
            </Button>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={speech.listening ? "destructive" : "outline"}
              className="w-full text-xs"
              onClick={speech.toggle}
            >
              {speech.listening ? <MicOffIcon className="size-3.5" /> : <MicIcon className="size-3.5" />}
              {speech.listening
                ? isKo
                  ? "듣는 중… (클릭하여 중지)"
                  : "Listening… (click to stop)"
                : isKo
                  ? "마이크 듣기 시작"
                  : "Start listening"}
            </Button>
          </div>

          <div className="flex items-center justify-between gap-2 rounded-md border bg-muted/30 px-2.5 py-1.5 text-[11px]">
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="font-medium text-foreground">
                {ttsState.engine === "supertonic"
                  ? isKo
                    ? "TTS: Supertonic-3"
                    : "TTS: Supertonic-3"
                  : isKo
                    ? "TTS: 브라우저 기본 음성"
                    : "TTS: Browser Speech"}
              </span>
              <span className="truncate text-muted-foreground">
                {ttsState.status === "loading"
                  ? `${ttsState.stage} (${ttsState.progress}%)`
                  : ttsState.status === "ready"
                    ? `${ttsState.voiceStyle} · ${ttsState.provider?.toUpperCase() ?? "ONNX"} 준비됨`
                    : ttsState.status === "error"
                      ? isKo
                        ? "모델 오류 · 브라우저 폴백"
                        : "Error · browser fallback"
                      : isKo
                        ? "첫 실행 시 모델 다운로드·캐시"
                        : "Downloads & caches on first use"}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {ttsState.engine === "supertonic" && ttsState.status !== "ready" && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-6 px-2 text-[10px]"
                  disabled={ttsState.status === "loading"}
                  onClick={() => void supertonicTts.ensureLoaded()}
                >
                  {ttsState.status === "loading" ? (
                    <Loader2Icon className="size-3 animate-spin" />
                  ) : isKo ? (
                    "로드"
                  ) : (
                    "Load"
                  )}
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-6 px-1.5 text-[10px]"
                onClick={() => supertonicTts.setEngine(ttsState.engine === "supertonic" ? "browser" : "supertonic")}
              >
                {ttsState.engine === "supertonic" ? (isKo ? "기본" : "Web") : "ST"}
              </Button>
            </div>
          </div>

          {ttsState.engine === "supertonic" && (
            <select
              value={ttsState.voiceStyle}
              onChange={(e) => supertonicTts.setVoiceStyle(e.target.value as SupertonicVoiceId)}
              className="border-input bg-background h-7 w-full rounded-md border px-2 text-xs"
              aria-label="Supertonic voice style"
            >
              {SUPERTONIC_VOICES.map((v) => (
                <option key={v.id} value={v.id}>
                  {isKo ? v.labelKo : v.labelEn}
                </option>
              ))}
            </select>
          )}

          {speech.interimText && <p className="rounded-md bg-muted/60 px-2.5 py-1.5 text-xs">{speech.interimText}</p>}
          {speech.error && <p className="text-destructive text-xs">{speech.error}</p>}

          <form onSubmit={handleSubmit} className="relative">
            <Input
              value={commandText}
              onChange={(e) => setCommandText(e.target.value)}
              placeholder={isKo ? "예: 현재 현황 브리핑, 승인 대기 읽기" : "e.g. brief status, read approval"}
              className="h-8 pr-7 text-xs"
            />
            <button
              type="submit"
              className="text-muted-foreground hover:text-foreground absolute top-1/2 right-2 -translate-y-1/2"
              aria-label={isKo ? "실행" : "Run"}
            >
              <CornerDownLeftIcon className="size-3.5" />
            </button>
          </form>

          {lastReply && (
            <>
              <Separator />
              <p className="text-muted-foreground text-xs leading-relaxed">{lastReply}</p>
            </>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
