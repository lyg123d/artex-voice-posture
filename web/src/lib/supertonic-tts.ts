"use client";

import type { Locale } from "@/i18n/config";

export type TtsEngine = "supertonic" | "browser";

export type SupertonicVoiceId = "F1" | "F2" | "F3" | "F4" | "F5" | "M1" | "M2" | "M3" | "M4" | "M5";

export const SUPERTONIC_VOICES: ReadonlyArray<{ id: SupertonicVoiceId; labelKo: string; labelEn: string }> = [
  { id: "F1", labelKo: "F1 · 차분한 여성", labelEn: "F1 · Female Calm" },
  { id: "F2", labelKo: "F2 · 밝은 여성", labelEn: "F2 · Female Bright" },
  { id: "F3", labelKo: "F3 · 선명한 여성", labelEn: "F3 · Female Clear" },
  { id: "F4", labelKo: "F4 · 부드러운 여성", labelEn: "F4 · Female Soft" },
  { id: "F5", labelKo: "F5 · 뉴스톤 여성", labelEn: "F5 · Female Anchor" },
  { id: "M1", labelKo: "M1 · 차분한 남성", labelEn: "M1 · Male Calm" },
  { id: "M2", labelKo: "M2 · 중저음 남성", labelEn: "M2 · Male Deep" },
  { id: "M3", labelKo: "M3 · 밝은 남성", labelEn: "M3 · Male Bright" },
  { id: "M4", labelKo: "M4 · 부드러운 남성", labelEn: "M4 · Male Soft" },
  { id: "M5", labelKo: "M5 · 뉴스톤 남성", labelEn: "M5 · Male Anchor" },
];

export type SupertonicStatus = "idle" | "loading" | "ready" | "error";

export interface SupertonicSnapshot {
  engine: TtsEngine;
  voiceStyle: SupertonicVoiceId;
  status: SupertonicStatus;
  progress: number;
  stage: string;
  provider: "webgpu" | "wasm" | null;
  error: string | null;
  synthesizing: boolean;
}

const HF_BASE_URL = "https://huggingface.co/Supertone/supertonic-3/resolve/main";
const ONNX_BASE_URL = `${HF_BASE_URL}/onnx`;
const VOICE_BASE_URL = `${HF_BASE_URL}/voice_styles`;
const ORT_WASM_CDN = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/";
const CACHE_NAME = "artex-supertonic-v3";

const ENGINE_PREF_KEY = "artex.tts.engine";
const VOICE_PREF_KEY = "artex.tts.supertonic.voice";

// Supertonic-3 supports ko/en/ja/es directly; zh falls back to browser speechSynthesis
const SUPERTONIC_SUPPORTED_LOCALES = new Set<Locale>(["ko", "en", "ja", "es"]);

type OrtModule = typeof import("onnxruntime-web");
type OrtSession = import("onnxruntime-web").InferenceSession;
type OrtTensor = import("onnxruntime-web").Tensor;

interface SupertonicConfig {
  ae: { sample_rate: number; base_chunk_size: number };
  ttl: { chunk_compress_factor: number; latent_dim: number };
}

interface VoiceStyleJson {
  style_ttl: { dims: number[]; data: number[][][] };
  style_dp: { dims: number[]; data: number[][][] };
}

interface LoadedVoiceStyle {
  ttl: OrtTensor;
  dp: OrtTensor;
}

class UnicodeProcessor {
  constructor(private readonly indexer: number[]) {}

  call(textList: string[], langList: string[]) {
    const processedTexts = textList.map((text, i) => this.preprocessText(text, langList[i]));
    const textIdsLengths = processedTexts.map((t) => t.length);
    const maxLen = Math.max(...textIdsLengths);

    const textIds = processedTexts.map((text) => {
      const row = new Array<number>(maxLen).fill(0);
      for (let j = 0; j < text.length; j++) {
        const codePoint = text.codePointAt(j) ?? 0;
        row[j] = codePoint < this.indexer.length ? this.indexer[codePoint] : -1;
      }
      return row;
    });

    const textMask = lengthToMask(textIdsLengths, maxLen);
    return { textIds, textMask };
  }

  private preprocessText(rawText: string, lang: string): string {
    let text = rawText.normalize("NFKD");
    text = text.replace(
      /[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F700}-\u{1F77F}\u{1F780}-\u{1F7FF}\u{1F800}-\u{1F8FF}\u{1F900}-\u{1F9FF}\u{1FA00}-\u{1FA6F}\u{1FA70}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F1E6}-\u{1F1FF}]+/gu,
      "",
    );

    const replacements: Record<string, string> = {
      "–": "-",
      "‑": "-",
      "—": "-",
      _: " ",
      "\u201C": '"',
      "\u201D": '"',
      "\u2018": "'",
      "\u2019": "'",
      "´": "'",
      "`": "'",
      "[": " ",
      "]": " ",
      "|": " ",
      "/": " ",
      "#": " ",
      "→": " ",
      "←": " ",
      "@": " at ",
      "e.g.,": "for example, ",
      "i.e.,": "that is, ",
    };
    for (const [k, v] of Object.entries(replacements)) {
      text = text.replaceAll(k, v);
    }

    text = text.replace(/[♥☆♡©\\]/g, "");
    text = text
      .replace(/ ,/g, ",")
      .replace(/ \./g, ".")
      .replace(/ !/g, "!")
      .replace(/ \?/g, "?")
      .replace(/ ;/g, ";")
      .replace(/ :/g, ":")
      .replace(/ '/g, "'");

    while (text.includes('""')) text = text.replace('""', '"');
    while (text.includes("''")) text = text.replace("''", "'");
    while (text.includes("``")) text = text.replace("``", "`");

    text = text.replace(/\s+/g, " ").trim();
    if (!text) text = " ";
    if (!/[.!?;:,'"’)\]}…。」』】〉》›»]$/.test(text)) {
      text += ".";
    }

    return `<${lang}>${text}</${lang}>`;
  }
}

function lengthToMask(lengths: number[], maxLen?: number): number[][][] {
  const actualMaxLen = maxLen ?? Math.max(...lengths);
  return lengths.map((len) => {
    const row = new Array<number>(actualMaxLen).fill(0);
    for (let j = 0; j < Math.min(len, actualMaxLen); j++) {
      row[j] = 1;
    }
    return [row];
  });
}

function chunkText(text: string, maxLen: number): string[] {
  const paragraphs = text
    .trim()
    .split(/\n\s*\n+/)
    .filter((p) => p.trim());
  const chunks: string[] = [];

  for (const rawParagraph of paragraphs) {
    const paragraph = rawParagraph.trim();
    if (!paragraph) continue;
    const sentences = paragraph.split(/(?<=[.!?。！？])\s+/);
    let current = "";
    for (const sentence of sentences) {
      if (current.length + sentence.length + 1 <= maxLen) {
        current += (current ? " " : "") + sentence;
      } else {
        if (current) chunks.push(current.trim());
        if (sentence.length > maxLen) {
          for (let i = 0; i < sentence.length; i += maxLen) {
            chunks.push(sentence.slice(i, i + maxLen).trim());
          }
          current = "";
        } else {
          current = sentence;
        }
      }
    }
    if (current) chunks.push(current.trim());
  }
  return chunks;
}

function writeWavBuffer(audioData: Float32Array | number[], sampleRate: number): ArrayBuffer {
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = audioData.length * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeString(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeString(36, "data");
  view.setUint32(40, dataSize, true);

  const int16Data = new Int16Array(audioData.length);
  for (let i = 0; i < audioData.length; i++) {
    const clamped = Math.max(-1, Math.min(1, audioData[i]));
    int16Data[i] = Math.floor(clamped * 32767);
  }
  new Uint8Array(buffer, 44).set(new Uint8Array(int16Data.buffer));
  return buffer;
}

async function fetchWithCache(url: string, onProgress?: (loaded: number, total: number) => void): Promise<ArrayBuffer> {
  let cache: Cache | null = null;
  if (typeof window !== "undefined" && "caches" in window) {
    try {
      cache = await window.caches.open(CACHE_NAME);
      const hit = await cache.match(url);
      if (hit) {
        const buf = await hit.arrayBuffer();
        onProgress?.(buf.byteLength, buf.byteLength);
        return buf;
      }
    } catch {
      cache = null;
    }
  }

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: ${url}`);
  }

  const total = Number(res.headers.get("content-length") ?? 0);
  if (!res.body) {
    const buf = await res.arrayBuffer();
    if (cache) {
      try {
        await cache.put(url, new Response(buf.slice(0), { headers: { "Content-Type": "application/octet-stream" } }));
      } catch {
        // quota exceeded or unsupported
      }
    }
    onProgress?.(buf.byteLength, total || buf.byteLength);
    return buf;
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.byteLength;
    onProgress?.(loaded, total);
  }

  const merged = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  if (cache) {
    try {
      await cache.put(
        url,
        new Response(merged.buffer.slice(0), {
          headers: { "Content-Type": res.headers.get("content-type") ?? "application/octet-stream" },
        }),
      );
    } catch {
      // ignore cache storage failures
    }
  }

  return merged.buffer;
}

class SupertonicRuntime {
  private ort: OrtModule | null = null;
  private cfgs: SupertonicConfig | null = null;
  private textProcessor: UnicodeProcessor | null = null;
  private dpOrt: OrtSession | null = null;
  private textEncOrt: OrtSession | null = null;
  private vectorEstOrt: OrtSession | null = null;
  private vocoderOrt: OrtSession | null = null;
  private styleCache = new Map<SupertonicVoiceId, LoadedVoiceStyle>();

  private loadPromise: Promise<void> | null = null;
  private listeners = new Set<() => void>();
  private snapshot: SupertonicSnapshot = {
    engine: "supertonic",
    voiceStyle: "F1",
    status: "idle",
    progress: 0,
    stage: "",
    provider: null,
    error: null,
    synthesizing: false,
  };
  private hydratedPrefs = false;

  private activeAudio: HTMLAudioElement | null = null;
  private activeObjectUrl: string | null = null;
  private playSeq = 0;

  private emit() {
    for (const listener of this.listeners) listener();
  }

  private setSnapshot(patch: Partial<SupertonicSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch };
    this.emit();
  }

  private hydratePrefs() {
    if (this.hydratedPrefs || typeof window === "undefined") return;
    this.hydratedPrefs = true;
    const savedEngine = window.localStorage.getItem(ENGINE_PREF_KEY);
    const savedVoice = window.localStorage.getItem(VOICE_PREF_KEY) as SupertonicVoiceId | null;
    const nextEngine: TtsEngine = savedEngine === "browser" ? "browser" : "supertonic";
    const validVoice = SUPERTONIC_VOICES.some((v) => v.id === savedVoice) ? savedVoice! : "F1";
    this.snapshot = { ...this.snapshot, engine: nextEngine, voiceStyle: validVoice };
  }

  subscribe = (listener: () => void): (() => void) => {
    this.hydratePrefs();
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): SupertonicSnapshot => {
    this.hydratePrefs();
    return this.snapshot;
  };

  setEngine(engine: TtsEngine) {
    this.hydratePrefs();
    if (typeof window !== "undefined") {
      window.localStorage.setItem(ENGINE_PREF_KEY, engine);
    }
    this.setSnapshot({ engine });
  }

  setVoiceStyle(voiceStyle: SupertonicVoiceId) {
    this.hydratePrefs();
    if (typeof window !== "undefined") {
      window.localStorage.setItem(VOICE_PREF_KEY, voiceStyle);
    }
    this.setSnapshot({ voiceStyle });
  }

  isLocaleSupported(locale: Locale): boolean {
    return SUPERTONIC_SUPPORTED_LOCALES.has(locale);
  }

  stopPlayback() {
    this.playSeq += 1;
    if (this.activeAudio) {
      try {
        this.activeAudio.pause();
        this.activeAudio.src = "";
      } catch {
        // ignore audio stop errors
      }
      this.activeAudio = null;
    }
    if (this.activeObjectUrl) {
      URL.revokeObjectURL(this.activeObjectUrl);
      this.activeObjectUrl = null;
    }
    if (this.snapshot.synthesizing) {
      this.setSnapshot({ synthesizing: false });
    }
  }

  isReady(): boolean {
    return this.snapshot.status === "ready";
  }

  async ensureLoaded(): Promise<boolean> {
    this.hydratePrefs();
    if (this.isReady()) return true;
    if (this.loadPromise !== null) {
      await this.loadPromise;
      return this.isReady();
    }

    this.loadPromise = this._load().finally(() => {
      this.loadPromise = null;
    });
    await this.loadPromise;
    return this.isReady();
  }

  private async _load() {
    if (typeof window === "undefined") return;
    this.setSnapshot({ status: "loading", progress: 2, stage: "ONNX 런타임 초기화", error: null });

    try {
      const ort = await import("onnxruntime-web");
      ort.env.wasm.wasmPaths = ORT_WASM_CDN;
      this.ort = ort;

      const hasWebGpu = typeof navigator !== "undefined" && "gpu" in navigator;
      const providersToTry: Array<Array<"webgpu" | "wasm">> = hasWebGpu ? [["webgpu", "wasm"], ["wasm"]] : [["wasm"]];

      this.setSnapshot({ progress: 5, stage: "모델 설정 파일 로드" });
      const [cfgBuf, idxBuf] = await Promise.all([
        fetchWithCache(`${ONNX_BASE_URL}/tts.json`),
        fetchWithCache(`${ONNX_BASE_URL}/unicode_indexer.json`),
      ]);
      const decoder = new TextDecoder();
      this.cfgs = JSON.parse(decoder.decode(cfgBuf)) as SupertonicConfig;
      const indexer = JSON.parse(decoder.decode(idxBuf)) as number[];
      this.textProcessor = new UnicodeProcessor(indexer);

      const files = [
        { key: "dp", label: "길이 예측 모델 (3.5MB)", name: "duration_predictor.onnx", weight: 5 },
        { key: "enc", label: "텍스트 인코더 (35MB)", name: "text_encoder.onnx", weight: 15 },
        { key: "vec", label: "음성 벡터 추정기 (245MB)", name: "vector_estimator.onnx", weight: 50 },
        { key: "voc", label: "44.1kHz 보코더 (97MB)", name: "vocoder.onnx", weight: 20 },
      ] as const;

      let chosenProvider: "webgpu" | "wasm" = "wasm";
      const buffers = new Map<string, ArrayBuffer>();
      let accumulated = 5;

      for (const f of files) {
        const base = accumulated;
        this.setSnapshot({ progress: Math.round(base), stage: `${f.label} 다운로드` });
        const buf = await fetchWithCache(`${ONNX_BASE_URL}/${f.name}`, (loaded, total) => {
          const ratio = total > 0 ? Math.min(1, loaded / total) : 0.5;
          this.setSnapshot({ progress: Math.round(base + ratio * f.weight), stage: `${f.label} 다운로드` });
        });
        buffers.set(f.key, buf);
        accumulated += f.weight;
      }

      this.setSnapshot({ progress: 96, stage: "추론 세션 초기화" });

      let lastErr: unknown = null;
      for (const executionProviders of providersToTry) {
        try {
          const opts = { executionProviders };
          this.dpOrt = await ort.InferenceSession.create(buffers.get("dp")!.slice(0), opts);
          this.textEncOrt = await ort.InferenceSession.create(buffers.get("enc")!.slice(0), opts);
          this.vectorEstOrt = await ort.InferenceSession.create(buffers.get("vec")!.slice(0), opts);
          this.vocoderOrt = await ort.InferenceSession.create(buffers.get("voc")!.slice(0), opts);
          chosenProvider = executionProviders[0];
          lastErr = null;
          break;
        } catch (err) {
          lastErr = err;
        }
      }
      if (lastErr) throw lastErr;

      // Preload currently selected voice style
      await this.getVoiceStyle(this.snapshot.voiceStyle);

      this.setSnapshot({
        status: "ready",
        progress: 100,
        stage: "준비 완료",
        provider: chosenProvider,
        error: null,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Supertonic 모델 로드에 실패했습니다.";
      this.setSnapshot({
        status: "error",
        progress: 0,
        stage: "",
        error: msg,
      });
    }
  }

  private async getVoiceStyle(voiceId: SupertonicVoiceId): Promise<LoadedVoiceStyle> {
    const cached = this.styleCache.get(voiceId);
    if (cached) return cached;
    if (!this.ort) throw new Error("ONNX runtime not initialized");

    const buf = await fetchWithCache(`${VOICE_BASE_URL}/${voiceId}.json`);
    const json = JSON.parse(new TextDecoder().decode(buf)) as VoiceStyleJson;
    const ttlDims = json.style_ttl.dims;
    const dpDims = json.style_dp.dims;

    const ttlFlat = new Float32Array(json.style_ttl.data.flat(Infinity) as number[]);
    const dpFlat = new Float32Array(json.style_dp.data.flat(Infinity) as number[]);

    const style: LoadedVoiceStyle = {
      ttl: new this.ort.Tensor("float32", ttlFlat, [1, ttlDims[1], ttlDims[2]]),
      dp: new this.ort.Tensor("float32", dpFlat, [1, dpDims[1], dpDims[2]]),
    };
    this.styleCache.set(voiceId, style);
    return style;
  }

  private sampleNoisyLatent(duration: number[]) {
    if (!this.cfgs) throw new Error("Supertonic config missing");
    const sampleRate = this.cfgs.ae.sample_rate;
    const baseChunkSize = this.cfgs.ae.base_chunk_size;
    const chunkCompress = this.cfgs.ttl.chunk_compress_factor;
    const latentDim = this.cfgs.ttl.latent_dim;

    const maxDur = Math.max(...duration);
    const wavLenMax = Math.floor(maxDur * sampleRate);
    const wavLengths = duration.map((d) => Math.floor(d * sampleRate));
    const chunkSize = baseChunkSize * chunkCompress;
    const latentLen = Math.max(1, Math.floor((wavLenMax + chunkSize - 1) / chunkSize));
    const latentDimVal = latentDim * chunkCompress;

    const xt = new Float32Array(latentDimVal * latentLen);
    const latentLengths = wavLengths.map((len) => Math.max(1, Math.floor((len + chunkSize - 1) / chunkSize)));
    const mask = new Float32Array(latentLen);
    for (let t = 0; t < Math.min(latentLengths[0], latentLen); t++) {
      mask[t] = 1;
    }

    for (let d = 0; d < latentDimVal; d++) {
      const rowOffset = d * latentLen;
      for (let t = 0; t < latentLen; t++) {
        if (mask[t] === 0) continue;
        const u1 = Math.max(0.0001, Math.random());
        const u2 = Math.random();
        xt[rowOffset + t] = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
      }
    }

    return { xt, mask, latentDimVal, latentLen };
  }

  private async inferChunk(
    text: string,
    lang: string,
    style: LoadedVoiceStyle,
    speed: number,
    totalStep: number,
  ): Promise<Float32Array> {
    if (!this.ort || !this.textProcessor || !this.dpOrt || !this.textEncOrt || !this.vectorEstOrt || !this.vocoderOrt) {
      throw new Error("Supertonic sessions not ready");
    }

    const { textIds, textMask } = this.textProcessor.call([text], [lang]);
    const textIdsFlat = new BigInt64Array(textIds[0].map((x) => BigInt(x)));
    const textIdsTensor = new this.ort.Tensor("int64", textIdsFlat, [1, textIds[0].length]);
    const textMaskFlat = new Float32Array(textMask[0][0]);
    const textMaskTensor = new this.ort.Tensor("float32", textMaskFlat, [1, 1, textMask[0][0].length]);

    const dpOut = await this.dpOrt.run({
      text_ids: textIdsTensor,
      style_dp: style.dp,
      text_mask: textMaskTensor,
    });
    const duration = Array.from(dpOut.duration.data as Float32Array).map((d) => d / speed);

    const encOut = await this.textEncOrt.run({
      text_ids: textIdsTensor,
      style_ttl: style.ttl,
      text_mask: textMaskTensor,
    });
    const textEmb = encOut.text_emb;

    const latentInfo = this.sampleNoisyLatent(duration);
    let xt = latentInfo.xt;
    const { mask, latentDimVal, latentLen } = latentInfo;
    const latentMaskTensor = new this.ort.Tensor("float32", mask, [1, 1, latentLen]);
    const totalStepTensor = new this.ort.Tensor("float32", new Float32Array([totalStep]), [1]);

    for (let step = 0; step < totalStep; step++) {
      const currentStepTensor = new this.ort.Tensor("float32", new Float32Array([step]), [1]);
      const xtTensor = new this.ort.Tensor("float32", xt, [1, latentDimVal, latentLen]);
      const vecOut = await this.vectorEstOrt.run({
        noisy_latent: xtTensor,
        text_emb: textEmb,
        style_ttl: style.ttl,
        latent_mask: latentMaskTensor,
        text_mask: textMaskTensor,
        current_step: currentStepTensor,
        total_step: totalStepTensor,
      });
      xt = new Float32Array(vecOut.denoised_latent.data as Float32Array);
    }

    const finalXtTensor = new this.ort.Tensor("float32", xt, [1, latentDimVal, latentLen]);
    const vocOut = await this.vocoderOrt.run({ latent: finalXtTensor });
    return new Float32Array(vocOut.wav_tts.data as Float32Array);
  }

  async synthesizeWav(
    text: string,
    locale: Locale,
    options?: { speed?: number; voiceStyle?: SupertonicVoiceId; steps?: number },
  ): Promise<Blob> {
    const ok = await this.ensureLoaded();
    if (!ok || !this.cfgs) {
      throw new Error(this.snapshot.error ?? "Supertonic model not loaded");
    }

    const voiceId = options?.voiceStyle ?? this.snapshot.voiceStyle;
    const style = await this.getVoiceStyle(voiceId);
    const speed = options?.speed ?? 1.05;
    const steps = options?.steps ?? 5;
    const maxLen = locale === "ko" || locale === "ja" ? 120 : 280;
    const chunks = chunkText(text, maxLen);
    if (chunks.length === 0) throw new Error("Empty text");

    const sampleRate = this.cfgs.ae.sample_rate;
    const silenceLen = Math.floor(0.22 * sampleRate);
    const parts: Float32Array[] = [];
    let totalLen = 0;

    for (let i = 0; i < chunks.length; i++) {
      const wav = await this.inferChunk(chunks[i], locale, style, speed, steps);
      if (i > 0) {
        parts.push(new Float32Array(silenceLen));
        totalLen += silenceLen;
      }
      parts.push(wav);
      totalLen += wav.length;
    }

    const merged = new Float32Array(totalLen);
    let offset = 0;
    for (const part of parts) {
      merged.set(part, offset);
      offset += part.length;
    }

    return new Blob([writeWavBuffer(merged, sampleRate)], { type: "audio/wav" });
  }

  async speak(
    text: string,
    locale: Locale,
    options?: {
      speed?: number;
      voiceStyle?: SupertonicVoiceId;
      onEnd?: () => void;
      onError?: (err: unknown) => void;
    },
  ): Promise<boolean> {
    this.stopPlayback();
    const mySeq = this.playSeq;
    this.setSnapshot({ synthesizing: true });

    try {
      const blob = await this.synthesizeWav(text, locale, {
        speed: options?.speed ?? 1.05,
        voiceStyle: options?.voiceStyle,
        steps: 5,
      });

      if (mySeq !== this.playSeq) {
        return false;
      }

      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      this.activeObjectUrl = url;
      this.activeAudio = audio;
      this.setSnapshot({ synthesizing: false });

      audio.onended = () => {
        if (mySeq === this.playSeq) {
          this.stopPlayback();
          options?.onEnd?.();
        }
      };
      audio.onerror = (ev) => {
        if (mySeq === this.playSeq) {
          this.stopPlayback();
          options?.onError?.(ev);
        }
      };

      await audio.play();
      return true;
    } catch (err) {
      if (mySeq === this.playSeq) {
        this.setSnapshot({ synthesizing: false });
        options?.onError?.(err);
      }
      return false;
    }
  }
}

export const supertonicTts = new SupertonicRuntime();
