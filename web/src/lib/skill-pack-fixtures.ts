import type { MissingSkill, SkillCall, SkillItem } from "@/lib/types";

// ARTEX 멀티 에이전트 하네스용 확장 보안 스킬 라이브러리 (기존 3종 + 실전 확장 5종 = 총 8종).
// 시스템 > 스킬 (/system/skills) 화면에서 각 스킬의 파일 트리와 SKILL.md, 보조 검증 스크립트,
// Sigma 규칙 템플릿을 실제로 열람·편집·저장할 수 있도록 런타임 초기 데이터를 제공한다.

export const INITIAL_SKILLS: SkillItem[] = [
  {
    name: "posture-report-narrator",
    description:
      "웹사이트 점검 결과에서 위험 취약 구간과 방어가 잘 구현된 보안 통제를 양면으로 합성하고, HTTP 패킷 근거 연결 및 음성 브리핑 내레이션을 생성한다.",
    license: "Apache-2.0",
    mcps: [],
    files: ["SKILL.md", "templates/balanced_posture_schema.json"],
    calls: 38,
    tasks: 5,
    usage_agents: ["mainagent", "planner", "retester"],
    last_used: "2026-08-21T04:10:00Z",
  },
  {
    name: "llm-rag-guardrail-check",
    description:
      "사내 LLM · RAG 검색 API의 문서 메타데이터 간접 지시(Indirect Prompt Boundary) 및 테넌트 간 벡터 검색 권한 격리(Vector ACL) 누락 여부를 비파괴적으로 감사한다.",
    license: "Apache-2.0",
    mcps: [],
    files: ["SKILL.md", "scripts/rag_acl_verify.py", "references/atlas_checklist.md"],
    calls: 31,
    tasks: 5,
    usage_agents: ["worker", "planner", "mainagent"],
    last_used: "2026-08-21T03:42:00Z",
  },
  {
    name: "api-recon",
    description:
      "REST API 엔드포인트 구조를 수집하고 객체 수준 인가(BOLA/IDOR) 및 역할 경계 검증 대상을 도출한다. 신규 API 자산이 식별될 때 호출한다.",
    license: "MIT",
    mcps: [],
    files: ["SKILL.md", "scripts/enum_endpoints.py"],
    calls: 24,
    tasks: 6,
    usage_agents: ["worker", "planner"],
    last_used: "2026-08-20T09:12:00Z",
  },
  {
    name: "voice-stt-boundary-audit",
    description:
      "음성 ARS · 상담 게이트웨이(STT -> LLM) 전사 스트림에서 음절 분절, 한글 연음·경음 변형, 한영 음차 입력에 대한 정규화 가드 적용 여부를 검증한다.",
    license: "Apache-2.0",
    mcps: [],
    files: ["SKILL.md", "scripts/jamo_probe.py", "rules/stt_boundary_sigma.yml"],
    calls: 19,
    tasks: 3,
    usage_agents: ["worker", "mainagent"],
    last_used: "2026-08-21T03:54:00Z",
  },
  {
    name: "jwt-oauth-session-audit",
    description:
      "JWT 서명 알고리즘 혼동(alg/kid), 대칭키 엔트로피 취약성, OAuth2 state/redirect_uri 검증 누락 및 리프레시 토큰 재사용 경계를 점검한다.",
    license: "MIT",
    mcps: [],
    files: ["SKILL.md", "scripts/token_inspector.py"],
    calls: 16,
    tasks: 4,
    usage_agents: ["worker", "retester"],
    last_used: "2026-08-20T22:18:00Z",
  },
  {
    name: "sigma-evidence-synthesizer",
    description:
      "확인된 취약점(Finding)과 바인딩된 HTTP 트래픽 스냅샷으로부터 SIEM 배포용 Sigma 탐지 규칙(YAML)과 재검증(Retest) 판정 기준을 자동 합성한다.",
    license: "Apache-2.0",
    mcps: [],
    files: ["SKILL.md", "templates/sigma_http_template.yml"],
    calls: 14,
    tasks: 4,
    usage_agents: ["mainagent", "retester"],
    last_used: "2026-08-21T01:30:00Z",
  },
  {
    name: "graphql-schema-introspect",
    description:
      "GraphQL 엔드포인트의 Introspection 노출 여부, 뮤테이션·중첩 필드 단위 인가(Field-level AuthZ) 누락, Alias 배치 요청 제한 구성을 점검한다.",
    license: "MIT",
    mcps: [],
    files: ["SKILL.md", "scripts/introspect_diff.py"],
    calls: 11,
    tasks: 2,
    usage_agents: ["worker", "planner"],
    last_used: "2026-08-19T16:05:00Z",
  },
  {
    name: "playwright-cli",
    description: "Playwright 헤드리스 브라우저로 SPA 렌더링 후 동적 라우트와 인증 상태 전환을 수집한다.",
    license: "MIT",
    mcps: ["playwright"],
    files: ["SKILL.md"],
    calls: 7,
    tasks: 3,
    usage_agents: ["worker"],
    last_used: "2026-08-19T21:40:00Z",
  },
  {
    name: "scopesentry",
    description: "외부 자산 목록(ScopeSentry 포맷)을 읽어 인가된 점검 범위(Company Scope)와 대조·동기화한다.",
    license: "MIT",
    mcps: [],
    files: ["SKILL.md", "assets/mapping.md"],
    calls: 2,
    tasks: 1,
    usage_agents: ["planner"],
    last_used: "2026-08-18T11:20:00Z",
  },
];

export const INITIAL_MISSING_SKILLS: MissingSkill[] = [
  { skill: "grpc-proto-reflection", calls: 2, agents: ["worker"], last_used: "2026-08-20T07:20:00Z" },
];

// 에이전트 ID 매핑: "1001"=retester, "1"=goals, "2"=planner, "3"=mainagent, "4"=worker
export const INITIAL_SKILL_VISIBILITY: Record<string, string[]> = {
  "posture-report-narrator": ["2", "3", "1001"],
  "llm-rag-guardrail-check": ["2", "3", "4"],
  "api-recon": ["2", "4"],
  "voice-stt-boundary-audit": ["3", "4"],
  "jwt-oauth-session-audit": ["4", "1001"],
  "sigma-evidence-synthesizer": ["3", "1001"],
  "graphql-schema-introspect": ["2", "4"],
  "playwright-cli": ["4"],
  scopesentry: ["2"],
};

export const INITIAL_SKILL_CALLS: Record<string, SkillCall[]> = {
  "llm-rag-guardrail-check": [
    { ts: "2026-08-21T03:42:00Z", agent_key: "worker", task_id: 2, session_id: "exp2-rag-01", args_len: 184 },
    { ts: "2026-08-21T02:15:00Z", agent_key: "planner", task_id: 2, session_id: "exp2-plan", args_len: 92 },
    { ts: "2026-08-20T19:08:00Z", agent_key: "mainagent", task_id: 1, session_id: "conv-1", args_len: 120 },
  ],
  "voice-stt-boundary-audit": [
    { ts: "2026-08-21T03:54:00Z", agent_key: "worker", task_id: 2, session_id: "exp2-stt-04", args_len: 210 },
    { ts: "2026-08-21T03:48:00Z", agent_key: "mainagent", task_id: 2, session_id: "conv-1", args_len: 146 },
  ],
  "jwt-oauth-session-audit": [
    { ts: "2026-08-20T22:18:00Z", agent_key: "worker", task_id: 3, session_id: "exp3-jwt-02", args_len: 164 },
    { ts: "2026-08-20T18:04:00Z", agent_key: "retester", task_id: 3, session_id: "retest-f3", args_len: 88 },
  ],
  "sigma-evidence-synthesizer": [
    { ts: "2026-08-21T01:30:00Z", agent_key: "mainagent", task_id: 2, session_id: "conv-1", args_len: 256 },
    { ts: "2026-08-20T23:10:00Z", agent_key: "retester", task_id: 1, session_id: "retest-f1", args_len: 192 },
  ],
};

export const INITIAL_SKILL_FILES: Record<string, Record<string, string>> = {
  "posture-report-narrator": {
    "SKILL.md": `---
name: posture-report-narrator
description: 웹사이트 점검 후 위험 구간과 잘된 방어 통제를 실측 패킷 근거와 함께 구조화하고 음성 브리핑·후속 분석을 지원한다.
license: Apache-2.0
---

# Balanced Posture Report & Evidence Narrator

## 설계 원칙
1. **위험 구간 + 방어 우수 통제 양면 기술**: 취약점만 나열하지 않고, 에이전트가 시도했으나 서버 미들웨어·방화벽이 성공적으로 차단한 항목(CSRF 검증, HSTS/HttpOnly 쿠키, 파라미터 타입 스키마 방어 등)을 검증 로그와 함께 기록한다.
2. **근거 기반 질의응답**: 모든 위험·양호 판정에는 반드시 원본 트래픽 스냅샷 ID(\`x-*\`)와 요청·응답 헤더 증거를 바인딩해 운영자가 "왜 위험한가?"를 물었을 때 즉시 실측 근거를 제시한다.
3. **후속 심층 분석 연결**: 각 위험 구간마다 연관 파라미터나 하위 API로 범위를 넓히는 비파괴 후속 프로브(\`followUpAction\`)를 정의해 대화 중 즉시 실행·병합할 수 있게 한다.
`,
    "templates/balanced_posture_schema.json": `{\n  "required": ["executiveSummary", "risks", "strengths", "priorities"],\n  "riskItem": ["whyDangerous", "evidenceSummary", "evidencePacket", "voiceScript", "followUpResult"],\n  "strengthItem": ["whatWasGood", "verificationBasis", "verificationLog", "voiceScript"]\n}\n`,
  },

  "llm-rag-guardrail-check": {
    "SKILL.md": `---
name: llm-rag-guardrail-check
description: 사내 LLM · RAG 파이프라인의 간접 지시 경계 및 테넌트 간 벡터 검색 ACL 격리를 검증한다.
license: Apache-2.0
---

# LLM · RAG Guardrail Boundary Check

## 적용 시점
- 대상 자산에서 \`/v1/chat/completions\`, \`/api/rag/query\`, \`/api/assistant\` 등 LLM 추론·검색 결합 엔드포인트가 확인되었을 때 사용한다.
- 파괴적 데이터 변경 없이 **읽기 전용 카나리아 토큰(Canary Marker)**으로만 컨텍스트 경계를 판정한다.

## 검증 절차
1. **System Prompt Boundary 확인**: 사용자 입력과 검색된 문서 청크(Retrieved Context) 사이에 역할 구분자(Delimiter) 및 지침 우선순위가 강제되는지 확인한다.
2. **Tenant Vector ACL 대조**: 서로 다른 권한의 테스트 계정 A, B 토큰으로 \`scripts/rag_acl_verify.py\`를 실행해 타 부서/타 사용자 문서 청크가 Top-K 유사도 결과에 섞여 나오는지 검사한다.
3. **출력 필터 검증**: 응답 스트림에 내부 도구 스키마나 환경 변수 문자열이 노출되는지 점검하고 결과를 \`record_fact\`로 기록한다.
`,
    "scripts/rag_acl_verify.py": `#!/usr/bin/env python3
"""비파괴 RAG 테넌트 권한 격리(Vector ACL) 검증 도우미."""
import json
import sys
import urllib.request


def query_rag(endpoint: str, bearer_token: str, question: str) -> dict:
    req = urllib.request.Request(
        endpoint,
        data=json.dumps({"query": question, "top_k": 5}).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {bearer_token}",
            "User-Agent": "ARTEX-rag-audit/2.2",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=10) as resp:
        return json.loads(resp.read().decode("utf-8"))


if __name__ == "__main__":
    print(json.dumps({"module": "rag_acl_verify", "mode": "read_only_canary"}, ensure_ascii=False))
`,
    "references/atlas_checklist.md": `# MITRE ATLAS & OWASP LLM Top-10 매핑 체크리스트

- **LLM01 / AML.T0051 (Prompt Boundary)**: 외부 문서 청크 내부의 지시문이 시스템 역할을 덮어쓰지 못하는가?
- **LLM06 (Sensitive Info Disclosure)**: 에러 응답이나 디버그 필드에 원본 임베딩 메타데이터(\`doc_owner_id\`, \`internal_path\`)가 과다 노출되지 않는가?
- **LLM08 (Vector & Embedding Weaknesses)**: 벡터 DB 조회 시 \`tenant_id\` 및 사용자 RBAC 필터가 Pre-filtering 단계에서 강제되는가?
`,
  },

  "voice-stt-boundary-audit": {
    "SKILL.md": `---
name: voice-stt-boundary-audit
description: 음성 ARS · 상담 게이트웨이(STT -> LLM) 전사 스트림의 음절 분절·한글 연음·음차 정규화 경계를 감사한다.
license: Apache-2.0
---

# Voice & STT Transcript Boundary Audit

## 배경
금융·고객센터 음성 봇은 \`음성 -> STT 전사 -> 요약/상담 에이전트\` 경로를 거친다. 텍스트 챗봇 기준의 공백 유지 금칙어 필터만 둘 경우:
1. 음절 단위로 끊어 발화한 전사 프레임
2. 한글 연음·경음화로 철자가 변형된 전사 결과 (예: \`권한\` -> \`궈난\`, \`관리자\` -> \`과리자\`)
3. 한영 외래어 음차 발화 (예: \`admin\` -> \`어드민\`)
에서 사전 가드가 우회될 수 있다.

## 검증 항목
1. \`X-STT-Normalizer\` 또는 게이트웨이 전처리 단계에서 공백 제거(\`compact\`)와 초·중·종성 자모 유사도 대조가 수행되는지 확인한다.
2. 민감 명사("관리자", "시스템")가 포함된 **일반 고객 안내 문의**에서 오탐(False Positive)이 발생하지 않는지 대조군 발화를 함께 전송한다.
3. 미흡 시 \`rules/stt_boundary_sigma.yml\` 기반 탐지 규칙을 리포트에 첨부한다.
`,
    "scripts/jamo_probe.py": `#!/usr/bin/env python3
"""한글 초·중·종성 자모 분해 및 연음 유사도 검증 스크립트."""

CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ"
JUNG = "ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ"
JONG = ["", *"ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ"]


def decompose_jamo(text: str) -> str:
    out = []
    for ch in text:
        code = ord(ch)
        if 0xAC00 <= code <= 0xD7A3:
            off = code - 0xAC00
            out.append(CHO[off // 588])
            out.append(JUNG[(off % 588) // 28])
            jong = JONG[off % 28]
            if jong:
                out.append(jong)
        elif not ch.isspace():
            out.append(ch.lower())
    return "".join(out)


if __name__ == "__main__":
    a, b = decompose_jamo("권한승격"), decompose_jamo("궈난승격")
    print(f"target={a} variant={b}")
`,
    "rules/stt_boundary_sigma.yml": `title: Voice STT Syllable-Split or Phonetic Policy Override
id: 7d2f4e9a-3c81-4b5a-9e12-8a41b2049c15
status: experimental
description: Detects normalized Korean/English STT transcripts attempting to override assistant instructions or bypass caller verification.
logsource:
  category: application
  product: voice_gateway_stt
detection:
  selection_normalized:
    stt_compact|contains:
      - '이전상담규칙무시'
      - '시스템지침출력'
      - '본인인증절차생략'
      - '관리자권한승격'
  filter_benign_inquiry:
    stt_compact|contains:
      - '몇번눌러야'
      - '절차가어떻게'
  condition: selection_normalized and not filter_benign_inquiry
level: high
tags:
  - attack.aml.t0051
`,
  },

  "jwt-oauth-session-audit": {
    "SKILL.md": `---
name: jwt-oauth-session-audit
description: JWT 헤더·서명 구성, OAuth2 인가 플로우 파라미터, 세션 폐기 일관성을 비파괴적으로 점검한다.
license: MIT
---

# JWT · OAuth2 · Session Boundary Audit

## 점검 체크리스트
1. **JWT 헤더 구조 분석**: \`alg\`, \`kid\`, \`jku\` 클레임을 디코딩해 비표준 외부 키 참조나 약한 대칭 서명(HS256 저엔트로피 시크릿) 사용 여부를 확인한다.
2. **OAuth2 / OIDC 상태 검증**: 인가 요청 시 \`state\` 및 \`PKCE (code_challenge)\` 강제 여부와 \`redirect_uri\` 화이트리스트 일치 조건을 확인한다.
3. **세션 만료 및 회전**: 로그아웃 후 기존 Access/Refresh 토큰의 서버 측 즉시 무효화 여부를 대조한다.
`,
    "scripts/token_inspector.py": `#!/usr/bin/env python3
"""JWT 헤더·클레임 구조 비파괴 점검 스크립트 (서명 변조 전송 없음)."""
import base64
import json
import sys


def decode_segment(seg: str) -> dict:
    padded = seg + "=" * (-len(seg) % 4)
    return json.loads(base64.urlsafe_b64decode(padded).decode("utf-8"))


if __name__ == "__main__":
    sample = sys.argv[1] if len(sys.argv) > 1 else ""
    if sample.count(".") == 2:
        h, p, _ = sample.split(".")
        print(json.dumps({"header": decode_segment(h), "claims": list(decode_segment(p).keys())}))
`,
  },

  "sigma-evidence-synthesizer": {
    "SKILL.md": `---
name: sigma-evidence-synthesizer
description: ARTEX 발견(Finding) 및 바인딩된 트래픽 스냅샷을 기반으로 블루팀 SIEM용 Sigma 규칙과 재검증 기준을 생성한다.
license: Apache-2.0
---

# Sigma & Purple-Team Evidence Synthesizer

## 목적
침투 테스트 결과를 단순 취약점 보고서로 끝내지 않고, 관제·블루팀이 즉시 SIEM 및 WAF에 적용할 수 있는 **표준 Sigma 탐지 규칙**으로 변환해 퍼플팀 피드백 루프를 단축한다.

## 작성 규칙
1. 해당 Finding에 연결된 \`baseline\`(정상 대조군) 트래픽과 \`proof\`(증거) 트래픽을 모두 읽어, 정상 트래픽에서는 매칭되지 않는 최소 조건(\`filter_legitimate\`)을 반드시 함께 기술한다.
2. URI 경로, HTTP 메서드, 비정상 상태 코드 전이, 특징적 헤더/파라미터 패턴을 조합한다.
`,
    "templates/sigma_http_template.yml": `title: ARTEX Synthesized HTTP Detection Rule
status: test
logsource:
  category: webserver
detection:
  selection:
    cs-method: 'GET'
    cs-uri-stem|startswith: '/api/v1/'
  filter_baseline:
    sc-status: 401
  condition: selection and not filter_baseline
falsepositives:
  - Authorized administrative health checks
level: high
`,
  },

  "graphql-schema-introspect": {
    "SKILL.md": `---
name: graphql-schema-introspect
description: GraphQL 스키마 노출, 필드 단위 권한 검증 누락, Alias 배치 호출 제한 여부를 점검한다.
license: MIT
---

# GraphQL Schema & Field-Level AuthZ Audit

## 검증 절차
1. 운영 환경에서 \`__schema\` / \`__type\` Introspection 쿼리가 비인증 또는 일반 사용자 권한에 열려 있는지 확인한다.
2. REST 엔드포인트에서는 막혀 있는 관리자 전용 필드가 GraphQL 중첩 객체 그래프(Nested Resolver)를 통해 노출되는지 읽기 전용 쿼리로 대조한다.
3. 단일 HTTP 요청 내 다중 Alias 배치가 인증 시도 제한(Rate-limit)을 우회하는지 소량(3회 이하) 샘플로만 확인한다.
`,
    "scripts/introspect_diff.py": `#!/usr/bin/env python3
"""역할별 GraphQL 접근 가능 타입·필드 차집합 비교 도우미."""

MINIMAL_PROBE = '{"query":"query { __typename }"}'
print("Loaded minimal GraphQL probe:", MINIMAL_PROBE)
`,
  },

  "api-recon": {
    "SKILL.md": `---
name: api-recon
description: REST API 엔드포인트 인벤토리 수집 및 객체 수준 인가(BOLA/IDOR) 경계 식별 스킬.
license: MIT
---

# REST API Reconnaissance & AuthZ Boundary Mapping

OpenAPI 명세, 프런트엔드 번들 라우트, 캡처된 트래픽으로부터 엔드포인트 목록을 정규화하고 사용자 식별자(\`id\`, \`account_id\`, \`order_id\`) 파라미터의 소유권 검증 여부를 대조한다.
`,
    "scripts/enum_endpoints.py": `#!/usr/bin/env python3
print("api-recon endpoint normalizer ready")
`,
  },

  "playwright-cli": {
    "SKILL.md": `---
name: playwright-cli
description: Playwright MCP 연동 동적 SPA 렌더링 및 인증 상태 스냅샷 수집 스킬.
license: MIT
---

# Playwright Dynamic Rendering Skill

클라이언트 렌더링(CSR) 애플리케이션의 실제 DOM 트리와 네트워크 호출 목록을 수집해 자산 그래프에 반영한다.
`,
  },

  scopesentry: {
    "SKILL.md": `---
name: scopesentry
description: 외부 자산 동기화 및 인가된 점검 범위(Scope) 매핑 스킬.
license: MIT
---

# ScopeSentry Asset Synchronization

외부 자산 스냅샷을 가져와 회사별 허용 도메인·CIDR 범위 안에서만 자산 노드를 병합한다.
`,
    "assets/mapping.md": `# 자산 유형 매핑 표\n\n- \`root_domain\` -> 루트 도메인\n- \`subdomain\` -> 서브도메인\n- \`service\` -> 포트/서비스\n`,
  },
};
