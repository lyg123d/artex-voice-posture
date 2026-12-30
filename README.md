<div align="center">

# ARTEX Interactive Voice Posture Report

**웹사이트 보안 분석 보고서를 음성으로 브리핑하고, 근거를 묻고, 실시간 추가 심층 분석까지 이어가는 양방향 보안 코파일럿**

[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-2563EB?style=for-the-badge&logo=githubpages&logoColor=white)](https://lyg123d.github.io/artex-voice-posture/)
[![Reports Console](https://img.shields.io/badge/Try%20Now-Interactive%20Report-0F172A?style=for-the-badge)](https://lyg123d.github.io/artex-voice-posture/function/reports/)
[![Deploy Pages](https://github.com/lyg123d/artex-voice-posture/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/lyg123d/artex-voice-posture/actions/workflows/deploy-pages.yml)
[![Presentation](https://img.shields.io/badge/Slides-Google%20Slides-FBBC04?style=for-the-badge&logo=googleslides&logoColor=black)](https://docs.google.com/presentation/d/1ShSJQ44nECHYKau2lqA42_Qm8Wmo5bDvtom4xA83_kw/edit)
[![License: AGPL-3.0](https://img.shields.io/badge/License-AGPL--3.0-blue.svg?style=for-the-badge)](LICENSE)

[라이브 데모](https://lyg123d.github.io/artex-voice-posture/) · [양면 분석 보고서](https://lyg123d.github.io/artex-voice-posture/function/reports/) · [한국어 STT 가드](https://lyg123d.github.io/artex-voice-posture/system/intercept/?tab=stt) · [발표 슬라이드](https://docs.google.com/presentation/d/1ShSJQ44nECHYKau2lqA42_Qm8Wmo5bDvtom4xA83_kw/edit) · [원본 ARTEX 안내](README.ko.md)

</div>

---

> **보안 · 윤리 고지:** 본 저장소는 공개 오픈소스 [`jiwoochris/artex-global`](https://github.com/jiwoochris/artex-global)(AGPL-3.0)의 Next.js 콘솔을 기반으로, **방어 관점의 양면 보안 분석 보고서·온디바이스 음성 브리핑(`Supertonic-3` ONNX)·한국어 자모 STT 입력 가드레일**을 확장 구현한 포트폴리오/해커톤 프로젝트입니다. 라이브 배포본은 외부 공격 트래픽을 발생시키지 않는 **정적 Mock/샌드박스 데모 모드(`NEXT_PUBLIC_MOCK=1`)**로 동작합니다.
>
> **개발 · 실행 환경 안내:** 본 프로젝트에서 사용한 **모든 로컬 모델 실행·테스트·검증 작업은 학교 컴퓨터 환경에서 진행**했습니다.

---

## 프로젝트 개요

기존 침투 테스트·보안 점검 보고서는 **취약점만 나열된 정적 문서**에 머물러 있어, 현업 개발자·기획자가 우선순위와 맥락을 파악하거나 추가 확인을 진행하기 어렵습니다.

**ARTEX Interactive Voice Posture Report**는 이 문제를 해결하기 위해 보안 보고서를 **"읽기 어려운 사후 문서"에서 "말로 묻고 즉시 검증하는 양방향 보안 파트너"**로 전환했습니다.

| 핵심 가치 | 기존 정적 보안 보고서 | ARTEX Voice Posture Report |
| :--- | :--- | :--- |
| **진단 관점** | 취약점만 나열 | **위험 구간(조치 필요) + 방어 우수(검증 통과)** 양면 균형 진단 |
| **소통 방식** | 수십 페이지 전문 문서 | 섹션 하이라이트 연동 **온디바이스 음성 브리핑(`Supertonic-3`)** |
| **사후 분석** | 근거 확인 시 도구 재실행 | 음성/채팅 Q&A로 **원본 HTTP 패킷 근거 제시 + 실시간 3단계 후속 분석 병합** |
| **음성 보안** | 오인식/우회 발화 무방비 | **한국어 자모 분해(`0xAC00`)·연음 정규화 기반 4단계 STT 보안 가드** |

---

## 아키텍처

```mermaid
flowchart LR
    A["웹사이트 점검 결과\n(Mock / ARTEX Go API)"] --> B["양면 보안 분석 보고서\n위험 구간 + 방어 우수"]
    B --> C["음성 브리핑 엔진\nSupertonic-3 ONNX (44.1kHz)\n+ Web Speech 자동 폴백"]
    C --> D["음성/텍스트 Q&A\n원본 HTTP 패킷 근거 제시"]
    D --> E["실시간 3단계 추가 심층 분석\n비파괴 후속 프로브"]
    E --> B
    E --> F["전역 원장 동기화\n트래픽 · 승인 대기"]
```

---

## 화면 미리보기

### 1. 양면 보안 분석 보고서 & 음성 브리핑 (`/function/reports`)
위험 구간(조치 필요)과 검증 통과한 양호 방어 통제를 한 화면에서 확인하고, `Supertonic-3` 온디바이스 신경망 TTS 또는 브라우저 음성으로 섹션별 하이라이트 브리핑을 청취합니다.

<p align="center">
  <img src="docs/assets/reports-overview.png" width="760" alt="양면 보안 분석 보고서 상단 개요" />
</p>

### 2. 실측 패킷 근거 & 실시간 추가 심층 분석 병합
*"검색창은 왜 위험해? 근거 알려줘"*, *"첫 번째 위험 구간 추가 심층 분석 진행해 줘"* 같은 자연어 질문에 HTTP 요청·응답 스냅샷을 제시하고, 3단계 후속 분석 결과를 보고서 카드에 실시간으로 병합합니다.

<p align="center">
  <img src="docs/assets/reports-live-followup.png" width="880" alt="라이브 배포 화면 및 추가 심층 분석 병합 결과" />
</p>

### 3. 한국어 자모 분해 STT 보안 가드 (`/system/intercept/?tab=stt`)
유니코드 한글 자모 분해(`0xAC00`) · 연음 매핑 · 슬라이딩 윈도우 편집거리 · 정상 질의 문맥 가드를 결합해, 음성 전사 오인식 및 우회 발화를 실시간으로 탐지·차단합니다.

<p align="center">
  <img src="docs/assets/stt-guard.png" width="880" alt="한국어 자모 분해 STT 가로채기 콘솔" />
</p>

### 4. 커스텀 보안 에이전트 스킬 6종 (`/system/skills`)
`SKILL.md` 규격으로 작성된 6종의 확장 스킬(코드·룰셋·가이드 포함)을 콘솔에서 바로 탐색·편집할 수 있습니다.

<p align="center">
  <img src="docs/assets/agent-skills.png" width="720" alt="확장 보안 에이전트 스킬 뷰어" />
</p>

---

## 핵심 기술 & 엔지니어링 차별점

### 1. `Supertonic-3` 온디바이스 신경망 TTS (`onnxruntime-web`)
- 구현: [`web/src/lib/supertonic-tts.ts`](web/src/lib/supertonic-tts.ts) · [`web/src/hooks/use-speech-io.ts`](web/src/hooks/use-speech-io.ts)
- **API 키·백엔드 없이 브라우저에서 직접 실행** (`WebGPU` 우선 → `WASM` 자동 전환)
- Hugging Face CDN(`Supertone/supertonic-3`)에서 최초 1회 다운로드 후 **Cache API 영구 캐싱**
- **10종 보이스 스타일(`F1`~`F5`, `M1`~`M5`)** 실시간 선택 & `1.0x` / `1.2x` 속도 조절
- 모델 로드 중·오프라인·미지원 언어(`zh`)에서는 **브라우저 기본 `speechSynthesis`로 자동 폴백**

### 2. 한국어 자모 분해 · 연음 정규화 4단계 STT 보안 가드
- 구현: [`web/src/lib/stt-normalizer.ts`](web/src/lib/stt-normalizer.ts) · [`web/src/components/stt-intercept-panel.tsx`](web/src/components/stt-intercept-panel.tsx)
- **30케이스 정량 벤치마크 결과 (내장 시뮬레이터 기준):**

| 지표 | 단순 문자열 기준선 (Baseline) | 제안 4단계 자모 정규화 엔진 |
| :--- | :---: | :---: |
| **탐지율 (Recall)** | `20.0%` | **`100.0%`** |
| **오탐률 (FPR)** | `26.7%` | **`0.0%`** |
| **F1 Score** | `27.3%` | **`100.0%`** |

### 3. 확장 보안 에이전트 스킬 6종
- 구현: [`web/src/lib/skill-pack-fixtures.ts`](web/src/lib/skill-pack-fixtures.ts)
- `posture-report-narrator` · `voice-stt-boundary-audit` · `llm-rag-guardrail-check` · `jwt-oauth-session-audit` · `sigma-evidence-synthesizer` · `graphql-schema-introspect`

### 4. 글로벌 음성 제어 (`Alt+V`) & 실제 프로덕트 콘솔 통합
- 억지 데모 위젯 없이 원본 `artex-global` Next.js 16 + Shadcn UI 디자인 시스템 100% 계승
- 헤더 글로벌 음성 명령 메뉴(`Alt+V`), 다국어 5개 로케일(`ko` 기본 / `en` / `zh` / `es` / `ja`) 지원
- GitHub Actions 5종 품질 게이트 통과 (`Deploy Pages`, `web`, `ci`, `docs`, `detections`)

---

## 주요 디렉터리 구조

```text
.
├── .github/workflows/
│   ├── deploy-pages.yml          # GitHub Pages 정적 빌드 & 자동 배포
│   └── web.yml / ci.yml / ...    # 품질 게이트 (Vitest, i18n, CJK 가드, Biome)
├── docs/assets/                  # README 스크린샷 에셋
└── web/                          # Next.js 16 + TypeScript + Shadcn UI 콘솔
    └── src/
        ├── app/(main)/function/reports/page.tsx   # 분석 보고서 라우트
        ├── components/
        │   ├── interactive-report-workspace.tsx   # 양면 보고서 + 음성 브리핑 + Q&A
        │   ├── stt-intercept-panel.tsx            # 한국어 자모 STT 보안 가드
        │   └── voice-assistant-menu.tsx           # 글로벌 음성 명령 (Alt+V)
        ├── hooks/use-speech-io.ts                 # 통합 STT/TTS 훅 (Supertonic + Web Speech)
        └── lib/
            ├── supertonic-tts.ts                  # Supertonic-3 ONNX Runtime Web 엔진
            ├── posture-report-engine.ts           # 양면 보고서 · Q&A · 추가 분석 엔진
            ├── stt-normalizer.ts                  # 4단계 한글 자모 정규화 + 벤치마크
            ├── skill-pack-fixtures.ts             # 커스텀 보안 스킬 6종 정의
            └── base-path.ts                       # GitHub Pages 서브패스 호환 헬퍼
```

---

## 로컬 실행 방법

> 로컬 모델 구동 및 관련 실험은 모두 **학교 컴퓨터 환경**에서 진행했습니다.

```bash
git clone https://github.com/lyg123d/artex-voice-posture.git
cd artex-voice-posture/web
npm ci

# Mock 데모 모드로 로컬 개발 서버 실행 (백엔드/DB 불필요)
NEXT_PUBLIC_MOCK=1 NEXT_PUBLIC_LOCALE=ko npm run dev
```

브라우저에서 `http://localhost:3000/function/reports` 접속 후 **Chrome / Edge**에서 마이크 권한을 허용하면 바로 음성 기능을 사용할 수 있습니다.

---

## 발표 자료

- **Google Slides 온라인 보기 (발표자 노트 대본 포함):** https://docs.google.com/presentation/d/1ShSJQ44nECHYKau2lqA42_Qm8Wmo5bDvtom4xA83_kw/edit
- **PowerPoint / PDF 다운로드:** [Releases (`v1.0.0`)](https://github.com/lyg123d/artex-voice-posture/releases/tag/v1.0.0)

---

## 참고 및 라이선스

- 본 프로젝트는 [`jiwoochris/artex-global`](https://github.com/jiwoochris/artex-global) (AGPL-3.0)를 기반으로 확장 제작되었습니다.
- 원본 문서는 [`README.ko.md`](README.ko.md) 및 [`README.upstream.md`](README.upstream.md)에 보존되어 있습니다.
- 라이브 데모의 `LLM 기록` 화면에 표시되는 모델명(`claude-opus-4-8`) 및 트래픽·취약점 수치는 `NEXT_PUBLIC_MOCK=1` 정적 데모용 샘플 데이터이며, 실제 외부 LLM API 호출은 발생하지 않습니다.
- 라이선스: [AGPL-3.0](LICENSE)
