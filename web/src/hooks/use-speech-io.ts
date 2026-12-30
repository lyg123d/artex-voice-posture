"use client";

import * as React from "react";

import type { Locale } from "@/i18n/config";
import { useActiveLocale } from "@/i18n/locale-store";

export interface SpeechTelemetryMeta {
  confidence: number; // 0 ~ 1
  durationMs: number;
  peakDbfs: number | null; // Web Audio API 계측 피크 레벨 (예: -15.4 dBFS)
  lang: string;
}

interface SpeechRecognitionAlt {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionRes {
  isFinal: boolean;
  0: SpeechRecognitionAlt;
}

interface SpeechRecognitionEvt {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionRes>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEvt) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

const SPEECH_LANG_MAP: Record<Locale, string> = {
  ko: "ko-KR",
  en: "en-US",
  zh: "zh-CN",
  es: "es-ES",
  ja: "ja-JP",
};

export function getSpeechLang(locale: Locale): string {
  return SPEECH_LANG_MAP[locale] ?? "ko-KR";
}

function getSpeechCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function speakText(text: string, locale: Locale = "ko"): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  const cleaned = text
    .replace(/[`#*>\-_]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(cleaned);
    utter.lang = getSpeechLang(locale);
    utter.rate = 1.03;
    utter.pitch = 1.0;
    window.speechSynthesis.speak(utter);
  } catch {
    // ignore synthesis failures
  }
}

export function stopSpeaking(): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

export function useSpeechDictation(options?: {
  continuous?: boolean;
  onFinal?: (transcript: string, meta: SpeechTelemetryMeta) => void;
  onInterim?: (transcript: string) => void;
}) {
  const locale = useActiveLocale();
  const [supported, setSupported] = React.useState(false);
  const [listening, setListening] = React.useState(false);
  const [interimText, setInterimText] = React.useState("");
  const [liveDbfs, setLiveDbfs] = React.useState<number | null>(null);
  const [lastMeta, setLastMeta] = React.useState<SpeechTelemetryMeta | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const recRef = React.useRef<SpeechRecognitionLike | null>(null);
  const streamRef = React.useRef<MediaStream | null>(null);
  const audioCtxRef = React.useRef<AudioContext | null>(null);
  const rafRef = React.useRef<number | null>(null);
  const peakDbfsRef = React.useRef<number | null>(null);
  const startedAtRef = React.useRef<number>(0);

  const onFinalRef = React.useRef(options?.onFinal);
  const onInterimRef = React.useRef(options?.onInterim);
  onFinalRef.current = options?.onFinal;
  onInterimRef.current = options?.onInterim;
  const continuous = options?.continuous ?? false;

  React.useEffect(() => {
    setSupported(getSpeechCtor() !== null);
  }, []);

  const stopAudioProbe = React.useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop();
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {
        // AudioContext already closed
      });
      audioCtxRef.current = null;
    }
    setLiveDbfs(null);
  }, []);

  const startAudioProbe = React.useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const buf = new Float32Array(analyser.fftSize);

      const sample = () => {
        analyser.getFloatTimeDomainData(buf);
        let sumSq = 0;
        for (let i = 0; i < buf.length; i++) sumSq += buf[i] * buf[i];
        const rms = Math.sqrt(sumSq / buf.length);
        const db = rms > 0.00001 ? Math.max(-60, Number((20 * Math.log10(rms)).toFixed(1))) : -60;
        setLiveDbfs(db);
        if (peakDbfsRef.current === null || db > peakDbfsRef.current) {
          peakDbfsRef.current = db;
        }
        rafRef.current = requestAnimationFrame(sample);
      };
      rafRef.current = requestAnimationFrame(sample);
    } catch {
      // 마이크 레벨 계측이 실패해도 SpeechRecognition 자체는 계속 동작한다.
    }
  }, []);

  const stop = React.useCallback(() => {
    try {
      recRef.current?.stop();
    } catch {
      // ignore
    }
    recRef.current = null;
    setListening(false);
    setInterimText("");
    stopAudioProbe();
  }, [stopAudioProbe]);

  const start = React.useCallback(() => {
    const Ctor = getSpeechCtor();
    if (!Ctor) {
      setError(
        locale === "ko" ? "이 브라우저는 음성 인식을 지원하지 않습니다." : "Speech recognition is not supported.",
      );
      return;
    }
    setError(null);
    peakDbfsRef.current = null;
    startedAtRef.current = Date.now();
    try {
      recRef.current?.stop();
    } catch {
      // ignore
    }
    try {
      const lang = getSpeechLang(locale);
      const rec = new Ctor();
      rec.lang = lang;
      rec.continuous = continuous;
      rec.interimResults = true;
      rec.onresult = (event) => {
        let interim = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const alt = res[0];
          const txt = alt?.transcript?.trim() ?? "";
          if (!txt) continue;
          if (res.isFinal) {
            setInterimText("");
            const meta: SpeechTelemetryMeta = {
              confidence: Number((alt.confidence > 0 ? alt.confidence : 0.92).toFixed(2)),
              durationMs: Math.max(120, Date.now() - startedAtRef.current),
              peakDbfs: peakDbfsRef.current,
              lang,
            };
            setLastMeta(meta);
            onFinalRef.current?.(txt, meta);
          } else {
            interim += (interim ? " " : "") + txt;
          }
        }
        if (interim) {
          setInterimText(interim);
          onInterimRef.current?.(interim);
        }
      };
      rec.onerror = (ev) => {
        if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
          setError(locale === "ko" ? "마이크 권한이 허용되지 않았습니다." : "Microphone access was denied.");
        } else if (ev.error && ev.error !== "no-speech" && ev.error !== "aborted") {
          setError(ev.error);
        }
      };
      rec.onend = () => {
        setListening(false);
        setInterimText("");
        stopAudioProbe();
      };
      recRef.current = rec;
      rec.start();
      setListening(true);
      void startAudioProbe();
    } catch {
      setListening(false);
      stopAudioProbe();
    }
  }, [continuous, locale, startAudioProbe, stopAudioProbe]);

  const toggle = React.useCallback(() => {
    if (listening) stop();
    else start();
  }, [listening, start, stop]);

  React.useEffect(() => {
    return () => {
      try {
        recRef.current?.stop();
      } catch {
        // ignore
      }
      stopAudioProbe();
    };
  }, [stopAudioProbe]);

  return {
    locale,
    supported,
    listening,
    interimText,
    liveDbfs,
    lastMeta,
    error,
    start,
    stop,
    toggle,
  };
}
