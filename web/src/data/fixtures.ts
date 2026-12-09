import sourcesRaw from "../../../fixtures/sources.json";
import inputsRaw from "../../../fixtures/inputs.json";
import labelsRaw from "../../../fixtures/labels.json";
import syntheticReceiptsRaw from "../../../fixtures/synthetic_receipts.json";
import liveReportRaw from "../../../examples/live_osp_gen1_report.json";
import {
  CaseInput,
  CaseLabel,
  CaseResult,
  RawReceipt,
  SourceDocument,
  SummaryMetrics,
  codePointToUtf16Offset,
  codePointToUtf8ByteOffset,
  scoreCase,
  splitCodePoints,
  summarizeResults,
  verifyReceipt,
} from "../lib/verifier";

export type DataMode = "live" | "fixture";

export interface LiveRunSummary {
  run_date: string;
  generated_at: string;
  model: string;
  total_calls: number;
  total_input_tokens: number;
  total_cost_usd: number;
  tokens_per_success: number;
  avg_end_to_end_ms: number;
  total_end_to_end_ms: number;
  avg_provider_latency_ms: number;
  min_provider_latency_ms: number;
  max_provider_latency_ms: number;
}

export interface FixtureReplayBundle {
  mode: DataMode;
  fixtureId: string;
  sources: SourceDocument[];
  sourcesById: Record<string, SourceDocument>;
  cases: CaseResult[];
  summary: SummaryMetrics;
  liveSummary: LiveRunSummary | null;
}

export interface OffsetDriftPoint {
  caseId: string;
  shortLabel: string;
  cpStart: number;
  utf16Start: number;
  utf8Start: number;
  utf16Drift: number;
  utf8Drift: number;
  rejected: boolean;
}

export function runFixtureReplay(): FixtureReplayBundle {
  const sources: SourceDocument[] = sourcesRaw.sources;
  const sourcesById: Record<string, SourceDocument> = Object.fromEntries(
    sources.map((src) => [src.source_id, src]),
  );

  const inputs: CaseInput[] = inputsRaw.cases;
  const labels = labelsRaw.labels as Record<string, CaseLabel>;
  const receipts = syntheticReceiptsRaw.receipts as Record<string, RawReceipt>;

  const cases: CaseResult[] = inputs.map((caseInput) => {
    const label = labels[caseInput.case_id];
    const receipt = receipts[caseInput.case_id];
    const verification = verifyReceipt(receipt, sourcesById, caseInput.source_id);
    return scoreCase(caseInput, label, verification);
  });

  const summary = summarizeResults(cases);

  return {
    mode: "fixture",
    fixtureId: inputsRaw.fixture_id,
    sources,
    sourcesById,
    cases,
    summary,
    liveSummary: null,
  };
}

export function runLiveReplay(): FixtureReplayBundle {
  const sources: SourceDocument[] = sourcesRaw.sources;
  const sourcesById: Record<string, SourceDocument> = Object.fromEntries(
    sources.map((src) => [src.source_id, src]),
  );

  const inputs: CaseInput[] = inputsRaw.cases;
  const labels = labelsRaw.labels as Record<string, CaseLabel>;
  const liveCasesById = new Map(liveReportRaw.cases.map((c) => [c.case_id, c]));

  const cases: CaseResult[] = inputs.map((caseInput) => {
    const label = labels[caseInput.case_id];
    const liveCase = liveCasesById.get(caseInput.case_id);
    if (!liveCase) {
      throw new Error(`Missing live case in archived report: ${caseInput.case_id}`);
    }
    const rawReceipt: RawReceipt = {
      source_id: liveCase.receipt.source_id,
      text_sha256: liveCase.receipt.claimed_sha256,
      status: liveCase.receipt.status,
      confidence: liveCase.receipt.confidence,
      spans: liveCase.receipt.spans.map((sp) => ({
        source_id: sp.source_id,
        start: sp.start,
        end: sp.end,
        text: sp.claimed_text,
        score: sp.score,
      })),
    };
    const verification = verifyReceipt(rawReceipt, sourcesById, caseInput.source_id);
    const scored = scoreCase(caseInput, label, verification);
    return {
      ...scored,
      live_metrics: {
        model: liveCase.model,
        end_to_end_ms: liveCase.end_to_end_ms,
        provider_latency_ms: liveCase.provider_latency_ms,
        input_uncached_tokens: liveCase.input_uncached_tokens,
        measured_cost: liveCase.measured_cost,
        request_id: liveCase.request_id,
      },
    };
  });

  const summary = summarizeResults(cases);
  const e2eValues = liveReportRaw.cases.map((c) => c.end_to_end_ms);
  const provValues = liveReportRaw.cases.map((c) => c.provider_latency_ms);
  const totalE2e = e2eValues.reduce((a, b) => a + b, 0);
  const totalProv = provValues.reduce((a, b) => a + b, 0);

  return {
    mode: "live",
    fixtureId: liveReportRaw.fixture_id,
    sources,
    sourcesById,
    cases,
    summary,
    liveSummary: {
      run_date: liveReportRaw.generated_at.slice(0, 10),
      generated_at: liveReportRaw.generated_at,
      model: liveReportRaw.model,
      total_calls: liveReportRaw.cases.length,
      total_input_tokens: liveReportRaw.summary.total_input_tokens,
      total_cost_usd: liveReportRaw.summary.total_cost_usd,
      tokens_per_success: liveReportRaw.summary.tokens_per_success,
      avg_end_to_end_ms: Math.round((totalE2e / e2eValues.length) * 10) / 10,
      total_end_to_end_ms: Math.round(totalE2e * 10) / 10,
      avg_provider_latency_ms: Math.round((totalProv / provValues.length) * 10) / 10,
      min_provider_latency_ms: Math.min(...provValues),
      max_provider_latency_ms: Math.max(...provValues),
    },
  };
}

export function buildOffsetDriftPoints(bundle: FixtureReplayBundle): OffsetDriftPoint[] {
  const points: OffsetDriftPoint[] = [];

  for (const c of bundle.cases) {
    const source = bundle.sourcesById[c.source_id];
    if (!source) continue;
    const cps = splitCodePoints(source.text);

    const firstSpan = c.receipt.spans[0];
    if (firstSpan && firstSpan.valid_slice && firstSpan.utf16_start !== null && firstSpan.utf8_start !== null) {
      points.push({
        caseId: c.case_id,
        shortLabel: shortCaseLabel(c.case_id, bundle.mode),
        cpStart: firstSpan.start,
        utf16Start: firstSpan.utf16_start,
        utf8Start: firstSpan.utf8_start,
        utf16Drift: firstSpan.utf16_start - firstSpan.start,
        utf8Drift: firstSpan.utf8_start - firstSpan.start,
        rejected: false,
      });
    } else if (c.expected_spans.length > 0 && c.outcome === "identity_mismatch") {
      // Include case-06 target span to show astral Fraktur 𝔘 offset coordinates (marked rejected)
      const exp = c.expected_spans[0];
      const u16 = codePointToUtf16Offset(cps, exp.start);
      const u8 = codePointToUtf8ByteOffset(cps, exp.start);
      points.push({
        caseId: c.case_id,
        shortLabel: `${shortCaseLabel(c.case_id, bundle.mode)}*`,
        cpStart: exp.start,
        utf16Start: u16,
        utf8Start: u8,
        utf16Drift: u16 - exp.start,
        utf8Drift: u8 - exp.start,
        rejected: true,
      });
    }
  }

  return points;
}

export function friendlyCaseTitle(caseId: string, mode: DataMode = "live"): string {
  const liveMap: Record<string, string> = {
    "case-01-astral-emoji": "1. Emoji before quote (45-minute hold)",
    "case-02-combining-mark": "2. Accented letters (combining marks)",
    "case-03-typographic-punct": "3. Curly quotes & currency symbols",
    "case-04-crlf-and-html": "4. Windows line breaks & literal HTML",
    "case-05-wrong-clause-verbatim": "5. Enterprise refund window (decoy clause nearby)",
    "case-06-digest-mismatch": "6. Special symbol appendix (SHA-256 check)",
    "case-07-correct-abstention": "7. Unstated GPU model (should say 'Not found')",
    "case-08-false-abstention": "8. Signing key rotation cadence",
  };
  const fixtureMap: Record<string, string> = {
    ...liveMap,
    "case-05-wrong-clause-verbatim": "5. Real quote from wrong clause (trap demo)",
    "case-06-digest-mismatch": "6. Wrong document fingerprint (rejected)",
    "case-08-false-abstention": "8. Signing key rotation (missed — said 'Not found')",
  };
  return (mode === "live" ? liveMap[caseId] : fixtureMap[caseId]) ?? caseId;
}

export function shortCaseLabel(caseId: string, mode: DataMode = "fixture"): string {
  if (mode === "live") {
    const liveMap: Record<string, string> = {
      "case-01-astral-emoji": "01 Emoji",
      "case-02-combining-mark": "02 Accents",
      "case-03-typographic-punct": "03 Quotes",
      "case-04-crlf-and-html": "04 CRLF/HTML",
      "case-05-wrong-clause-verbatim": "05 Refund",
      "case-06-digest-mismatch": "06 Appendix",
      "case-07-correct-abstention": "07 Not found",
      "case-08-false-abstention": "08 Key rotate",
    };
    return liveMap[caseId] ?? caseId;
  }
  const map: Record<string, string> = {
    "case-01-astral-emoji": "01 Emoji",
    "case-02-combining-mark": "02 Accents",
    "case-03-typographic-punct": "03 Quotes",
    "case-04-crlf-and-html": "04 CRLF/HTML",
    "case-05-wrong-clause-verbatim": "05 Wrong clause",
    "case-06-digest-mismatch": "06 Wrong doc",
    "case-07-correct-abstention": "07 Not found",
    "case-08-false-abstention": "08 Missed",
  };
  return map[caseId] ?? caseId;
}

export interface PlaygroundPreset {
  id: string;
  name: string;
  description: string;
  text: string;
  start: number;
  end: number;
}

export const PLAYGROUND_PRESETS: PlaygroundPreset[] = [
  {
    id: "preset-astral-surrogate",
    name: "Astral Emoji + Surrogate Split",
    description: "Starts on an astral glyph boundary so naive JS slices drift and can split UTF-16 surrogates.",
    text: "🚀 Release Memo v2.4 — Canary & Refund Policy\n🧪 Canary rollout: every region enforces a 45-minute canary hold before full traffic cutover.\n🛡️ Verify 𝔘-appendix offsets!",
    start: 87,
    end: 108,
  },
  {
    id: "preset-nfd-combining",
    name: "NFD Combining Marks (No NFC)",
    description: "Decomposed Cafe\u0301 and re\u0301sume\u0301 — normalizing to NFC would silently shift every offset after index 7.",
    text: "📝 Cafe\u0301 telemetry uses re\u0301sume\u0301-safe checkpoints across shards (€4,500 cap).",
    start: 24,
    end: 49,
  },
  {
    id: "preset-crlf-xss",
    name: "CRLF (\\r\\n) + Literal <script>",
    description: "Windows CRLF preserved verbatim (2 code points, 1 line break) + raw HTML rendered strictly as text.",
    text: "🛡️ Security Ops Advisory (CRLF)\r\nLine 2: Literal log sample: <script>alert(\"xss\")</script> must render as plain text.\r\nLine 3: Keys rotate every 90 days.\r\n",
    start: 61,
    end: 90,
  },
  {
    id: "preset-surrogate-cut",
    name: "Surrogate-Pair Mid-Cut Demo",
    description: "Naive JS text.slice(2, 10) slices straight through the UTF-16 surrogate pair of 🧪, yielding U+FFFD.",
    text: "🚀🧪🔥 Code-point indexing never cuts a surrogate pair in half.",
    start: 2,
    end: 14,
  },
];
