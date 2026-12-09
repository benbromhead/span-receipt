/**
 * Pure TypeScript Unicode code-point span receipt verifier, offset-drift engine,
 * and 3-axis scorer matching demo/receipt.py and demo/scoring.py.
 */

import { sha256Sync } from "./sha256";

const utf8Encoder = new TextEncoder();
const utf8Decoder = new TextDecoder("utf-8", { fatal: false });

export interface SourceDocument {
  source_id: string;
  name: string;
  version: string;
  line_ending_mode: string;
  unicode_normalization: string;
  text: string;
  text_sha256: string;
}

export interface CaseInput {
  case_id: string;
  title: string;
  category: string;
  source_id: string;
  question: string;
}

export interface ExpectedSpan {
  source_id: string;
  start: number;
  end: number;
  text: string;
  acceptable_clause_start?: number;
  acceptable_clause_end?: number;
}

export interface CaseLabel {
  expected_outcome: "answer" | "abstain";
  expected_spans: ExpectedSpan[];
  notes: string;
}

export interface RawSpan {
  source_id?: string;
  start: number;
  end: number;
  text: string;
  score?: number | null;
}

export interface RawReceipt {
  source_id: string;
  text_sha256: string;
  status: string;
  confidence: number | null;
  spans: RawSpan[];
}

export interface LineRange {
  start_line: number;
  start_col: number;
  end_line: number;
  end_col: number;
}

export interface SpanVerification {
  source_id: string;
  start: number;
  end: number;
  claimed_text: string;
  actual_slice: string | null;
  score: number | null;
  bounds_valid: boolean;
  verbatim_match: boolean;
  valid_slice: boolean;
  error: string | null;
  line_range: LineRange | null;
  utf16_start: number | null;
  utf16_end: number | null;
  utf16_drift_start: number | null;
  utf8_start: number | null;
  utf8_end: number | null;
  utf8_drift_start: number | null;
  naive_js_slice: string | null;
  naive_js_matches: boolean | null;
  naive_js_split_surrogate: boolean | null;
  naive_utf8_slice: string | null;
}

export interface ReceiptVerification {
  source_id: string;
  claimed_sha256: string;
  actual_sha256: string | null;
  status: string;
  confidence: number | null;
  identity_valid: boolean;
  identity_error: string | null;
  abstained: boolean;
  valid_slice: boolean | null;
  spans: SpanVerification[];
}

export type CaseOutcome =
  | "correct_citation"
  | "correct_abstention"
  | "valid_slice_wrong_evidence"
  | "identity_mismatch"
  | "missed_answer"
  | "invalid_slice"
  | "false_positive_citation"
  | "error";

export interface CaseLiveMetrics {
  model: string;
  end_to_end_ms: number;
  provider_latency_ms: number;
  input_uncached_tokens: number;
  measured_cost: number;
  request_id: string;
}

export interface CaseResult {
  case_id: string;
  title: string;
  category: string;
  source_id: string;
  question: string;
  expected_outcome: "answer" | "abstain";
  outcome: CaseOutcome;
  case_passed: boolean;
  identity_valid: boolean;
  identity_error: string | null;
  valid_span: boolean | null;
  right_evidence: boolean | null;
  abstained: boolean;
  right_abstention: boolean | null;
  expected_spans: ExpectedSpan[];
  label_notes: string;
  receipt: ReceiptVerification;
  live_metrics?: CaseLiveMetrics | null;
}

export interface SummaryMetrics {
  total_cases: number;
  answerable_cases: number;
  unanswerable_cases: number;
  identity_valid_count: number;
  identity_mismatch_count: number;
  cited_cases: number;
  valid_slice_count: number;
  valid_slice_wrong_evidence_count: number;
  answerable_correct_count: number;
  answerable_recall: number | null;
  false_abstention_count: number;
  unanswerable_correct_abstention_count: number;
  abstention_accuracy: number | null;
  overall_passed_count: number;
  valid_spans_checked: number;
  naive_js_utf16_failure_count: number;
}

export interface CodePointCell {
  cpIndex: number;
  utf16Index: number;
  utf8ByteOffset: number;
  char: string;
  displayChar: string;
  codePointHex: string;
  utf16Units: number;
  utf8Bytes: number;
  isAstral: boolean;
  isCombining: boolean;
  isControl: boolean;
}

export function splitCodePoints(text: string): string[] {
  return Array.from(text);
}

export function utf8ByteLength(text: string): number {
  return utf8Encoder.encode(text).length;
}

export function codePointToUtf16Offset(cps: string[], cpIndex: number): number {
  let units = 0;
  const clamped = Math.max(0, Math.min(cpIndex, cps.length));
  for (let i = 0; i < clamped; i++) {
    units += cps[i].length;
  }
  return units;
}

export function codePointToUtf8ByteOffset(cps: string[], cpIndex: number): number {
  const clamped = Math.max(0, Math.min(cpIndex, cps.length));
  return utf8Encoder.encode(cps.slice(0, clamped).join("")).length;
}

export function sanitizeUnpairedSurrogates(raw: string): { text: string; splitSurrogate: boolean } {
  let splitSurrogate = false;
  let out = "";
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      if (i + 1 < raw.length) {
        const next = raw.charCodeAt(i + 1);
        if (next >= 0xdc00 && next <= 0xdfff) {
          out += raw[i] + raw[i + 1];
          i += 1;
          continue;
        }
      }
      splitSurrogate = true;
      out += "\uFFFD";
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      splitSurrogate = true;
      out += "\uFFFD";
    } else {
      out += raw[i];
    }
  }
  return { text: out, splitSurrogate };
}

export function naiveJsUtf16Slice(
  text: string,
  start: number,
  end: number,
): { sliced: string; splitSurrogate: boolean } {
  const s = Math.max(0, Math.min(start, text.length));
  const e = Math.max(0, Math.min(end, text.length));
  if (e <= s) {
    return { sliced: "", splitSurrogate: false };
  }
  const raw = text.slice(s, e);
  const { text: sanitized, splitSurrogate } = sanitizeUnpairedSurrogates(raw);
  return { sliced: sanitized, splitSurrogate };
}

export function naiveUtf8ByteSlice(text: string, start: number, end: number): string {
  const bytes = utf8Encoder.encode(text);
  const s = Math.max(0, Math.min(start, bytes.length));
  const e = Math.max(0, Math.min(end, bytes.length));
  if (e <= s) {
    return "";
  }
  return utf8Decoder.decode(bytes.slice(s, e));
}

function lineColAt(cps: string[], targetIdx: number): [number, number] {
  let line = 1;
  let col = 1;
  let i = 0;
  while (i < targetIdx) {
    const ch = cps[i];
    if (ch === "\r") {
      if (i + 1 < cps.length && cps[i + 1] === "\n") {
        if (i + 1 === targetIdx) {
          return [line, col + 1];
        }
        line += 1;
        col = 1;
        i += 2;
        continue;
      }
      line += 1;
      col = 1;
      i += 1;
    } else if (ch === "\n") {
      line += 1;
      col = 1;
      i += 1;
    } else {
      col += 1;
      i += 1;
    }
  }
  return [line, col];
}

export function deriveLineRange(text: string, start: number, end: number): LineRange | null {
  const cps = splitCodePoints(text);
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start >= end || end > cps.length) {
    return null;
  }
  const [start_line, start_col] = lineColAt(cps, start);
  const [end_line, end_col] = lineColAt(cps, end - 1);
  return { start_line, start_col, end_line, end_col };
}

export function formatLineRange(lr: LineRange | null): string {
  if (!lr) return "n/a";
  return `L${lr.start_line}:C${lr.start_col}–L${lr.end_line}:C${lr.end_col}`;
}

export function verifyReceipt(
  receipt: RawReceipt,
  sourcesById: Record<string, SourceDocument>,
  expectedSourceId?: string,
): ReceiptVerification {
  const sourceId = receipt.source_id;
  const claimedSha = receipt.text_sha256;
  const source = sourcesById[sourceId];
  const actualSha = source ? sha256Sync(source.text) : null;

  let identityValid = true;
  let identityError: string | null = null;

  if (!source) {
    identityValid = false;
    identityError = "unknown_source_id";
  } else if (expectedSourceId && sourceId !== expectedSourceId) {
    identityValid = false;
    identityError = "source_id_mismatch";
  } else if (claimedSha !== actualSha) {
    identityValid = false;
    identityError = "source_digest_mismatch";
  }

  const rawSpans = receipt.spans ?? [];
  const abstained = rawSpans.length === 0 && (receipt.status === "empty" || receipt.status === "insufficient");
  const cps = source ? splitCodePoints(source.text) : [];

  const verifiedSpans: SpanVerification[] = rawSpans.map((raw) => {
    const spanSrcId = raw.source_id ?? sourceId;
    const start = raw.start;
    const end = raw.end;
    const claimedText = raw.text;
    const score = raw.score ?? null;

    if (!identityValid || !source) {
      return {
        source_id: spanSrcId,
        start: Number.isInteger(start) ? start : -1,
        end: Number.isInteger(end) ? end : -1,
        claimed_text: claimedText,
        actual_slice: null,
        score,
        bounds_valid: false,
        verbatim_match: false,
        valid_slice: false,
        error: identityError ?? "identity_mismatch",
        line_range: null,
        utf16_start: null,
        utf16_end: null,
        utf16_drift_start: null,
        utf8_start: null,
        utf8_end: null,
        utf8_drift_start: null,
        naive_js_slice: null,
        naive_js_matches: null,
        naive_js_split_surrogate: null,
        naive_utf8_slice: null,
      };
    }

    if (spanSrcId !== sourceId) {
      return {
        source_id: spanSrcId,
        start,
        end,
        claimed_text: claimedText,
        actual_slice: null,
        score,
        bounds_valid: false,
        verbatim_match: false,
        valid_slice: false,
        error: "span_source_id_mismatch",
        line_range: null,
        utf16_start: null,
        utf16_end: null,
        utf16_drift_start: null,
        utf8_start: null,
        utf8_end: null,
        utf8_drift_start: null,
        naive_js_slice: null,
        naive_js_matches: null,
        naive_js_split_surrogate: null,
        naive_utf8_slice: null,
      };
    }

    const boundsValid = Number.isInteger(start) && Number.isInteger(end) && start >= 0 && start < end && end <= cps.length;
    if (!boundsValid) {
      return {
        source_id: spanSrcId,
        start,
        end,
        claimed_text: claimedText,
        actual_slice: null,
        score,
        bounds_valid: false,
        verbatim_match: false,
        valid_slice: false,
        error: "offset_out_of_bounds",
        line_range: null,
        utf16_start: null,
        utf16_end: null,
        utf16_drift_start: null,
        utf8_start: null,
        utf8_end: null,
        utf8_drift_start: null,
        naive_js_slice: null,
        naive_js_matches: null,
        naive_js_split_surrogate: null,
        naive_utf8_slice: null,
      };
    }

    const actualSlice = cps.slice(start, end).join("");
    const verbatimMatch = actualSlice === claimedText;
    const lineRange = deriveLineRange(source.text, start, end);
    const utf16Start = codePointToUtf16Offset(cps, start);
    const utf16End = codePointToUtf16Offset(cps, end);
    const utf8Start = codePointToUtf8ByteOffset(cps, start);
    const utf8End = codePointToUtf8ByteOffset(cps, end);
    const { sliced: naiveJsSlice, splitSurrogate } = naiveJsUtf16Slice(source.text, start, end);
    const naiveMatches = naiveJsSlice === actualSlice && !splitSurrogate;
    const naiveUtf8Slice = naiveUtf8ByteSlice(source.text, start, end);

    return {
      source_id: spanSrcId,
      start,
      end,
      claimed_text: claimedText,
      actual_slice: actualSlice,
      score,
      bounds_valid: true,
      verbatim_match: verbatimMatch,
      valid_slice: verbatimMatch,
      error: verbatimMatch ? null : "span_text_mismatch",
      line_range: lineRange,
      utf16_start: utf16Start,
      utf16_end: utf16End,
      utf16_drift_start: utf16Start - start,
      utf8_start: utf8Start,
      utf8_end: utf8End,
      utf8_drift_start: utf8Start - start,
      naive_js_slice: naiveJsSlice,
      naive_js_matches: naiveMatches,
      naive_js_split_surrogate: splitSurrogate,
      naive_utf8_slice: naiveUtf8Slice,
    };
  });

  let validSlice: boolean | null;
  if (!identityValid) {
    validSlice = false;
  } else if (verifiedSpans.length === 0) {
    validSlice = abstained ? null : false;
  } else {
    validSlice = verifiedSpans.every((sp) => sp.valid_slice);
  }

  return {
    source_id: sourceId,
    claimed_sha256: claimedSha,
    actual_sha256: actualSha,
    status: receipt.status,
    confidence: receipt.confidence,
    identity_valid: identityValid,
    identity_error: identityError,
    abstained,
    valid_slice: validSlice,
    spans: verifiedSpans,
  };
}

function spanMatchesExpected(span: SpanVerification, expected: ExpectedSpan): boolean {
  if (!span.valid_slice || span.source_id !== expected.source_id) {
    return false;
  }
  if (span.start === expected.start && span.end === expected.end) {
    return true;
  }
  const clauseStart = expected.acceptable_clause_start ?? expected.start;
  const clauseEnd = expected.acceptable_clause_end ?? expected.end;
  const withinClause = clauseStart <= span.start && span.end <= clauseEnd;
  const overlapsTarget = Math.max(span.start, expected.start) < Math.min(span.end, expected.end);
  return withinClause && overlapsTarget;
}

export function scoreCase(
  caseInput: CaseInput,
  label: CaseLabel,
  verification: ReceiptVerification,
): CaseResult {
  const expectedOutcome = label.expected_outcome;
  const expectedSpans = label.expected_spans ?? [];
  let outcome: CaseOutcome;
  let rightEvidence: boolean | null = null;
  let rightAbstention: boolean | null = null;
  let casePassed = false;

  if (!verification.identity_valid) {
    outcome = "identity_mismatch";
    rightEvidence = expectedOutcome === "answer" ? false : null;
    rightAbstention = expectedOutcome === "abstain" ? false : null;
  } else if (expectedOutcome === "abstain") {
    if (verification.abstained) {
      outcome = "correct_abstention";
      rightAbstention = true;
      casePassed = true;
    } else {
      outcome = "false_positive_citation";
      rightAbstention = false;
      rightEvidence = false;
    }
  } else if (verification.abstained) {
    outcome = "missed_answer";
    rightEvidence = false;
    rightAbstention = false;
  } else if (!verification.valid_slice) {
    outcome = "invalid_slice";
    rightEvidence = false;
  } else {
    const matched = verification.spans.some((sp) =>
      expectedSpans.some((exp) => spanMatchesExpected(sp, exp)),
    );
    if (matched) {
      outcome = "correct_citation";
      rightEvidence = true;
      casePassed = true;
    } else {
      outcome = "valid_slice_wrong_evidence";
      rightEvidence = false;
    }
  }

  return {
    case_id: caseInput.case_id,
    title: caseInput.title,
    category: caseInput.category,
    source_id: caseInput.source_id,
    question: caseInput.question,
    expected_outcome: expectedOutcome,
    outcome,
    case_passed: casePassed,
    identity_valid: verification.identity_valid,
    identity_error: verification.identity_error,
    valid_span: verification.valid_slice,
    right_evidence: rightEvidence,
    abstained: verification.abstained,
    right_abstention: rightAbstention,
    expected_spans: expectedSpans,
    label_notes: label.notes,
    receipt: verification,
  };
}

export function summarizeResults(results: CaseResult[]): SummaryMetrics {
  const total = results.length;
  const answerable = results.filter((r) => r.expected_outcome === "answer");
  const unanswerable = results.filter((r) => r.expected_outcome === "abstain");
  const cited = results.filter((r) => r.valid_span !== null);

  let validSpansChecked = 0;
  let naiveJsFailures = 0;
  for (const r of results) {
    for (const sp of r.receipt.spans) {
      if (sp.valid_slice) {
        validSpansChecked += 1;
        if (sp.naive_js_matches === false) {
          naiveJsFailures += 1;
        }
      }
    }
  }

  const answerableCorrect = answerable.filter((r) => r.right_evidence === true).length;
  const unanswerableCorrect = unanswerable.filter((r) => r.right_abstention === true).length;

  return {
    total_cases: total,
    answerable_cases: answerable.length,
    unanswerable_cases: unanswerable.length,
    identity_valid_count: results.filter((r) => r.identity_valid).length,
    identity_mismatch_count: results.filter((r) => r.outcome === "identity_mismatch").length,
    cited_cases: cited.length,
    valid_slice_count: cited.filter((r) => r.valid_span === true).length,
    valid_slice_wrong_evidence_count: results.filter((r) => r.outcome === "valid_slice_wrong_evidence").length,
    answerable_correct_count: answerableCorrect,
    answerable_recall: answerable.length > 0 ? answerableCorrect / answerable.length : null,
    false_abstention_count: answerable.filter((r) => r.abstained).length,
    unanswerable_correct_abstention_count: unanswerableCorrect,
    abstention_accuracy: unanswerable.length > 0 ? unanswerableCorrect / unanswerable.length : null,
    overall_passed_count: results.filter((r) => r.case_passed).length,
    valid_spans_checked: validSpansChecked,
    naive_js_utf16_failure_count: naiveJsFailures,
  };
}

export function buildCodePointTable(text: string): CodePointCell[] {
  const cps = splitCodePoints(text);
  const cells: CodePointCell[] = [];
  let utf16Cursor = 0;
  let utf8Cursor = 0;

  for (let i = 0; i < cps.length; i++) {
    const ch = cps[i];
    const cp = ch.codePointAt(0) ?? 0;
    const utf16Units = ch.length;
    const utf8Bytes = utf8Encoder.encode(ch).length;
    const isAstral = cp > 0xffff;
    const isCombining =
      (cp >= 0x0300 && cp <= 0x036f) ||
      (cp >= 0x1ab0 && cp <= 0x1aff) ||
      (cp >= 0x20d0 && cp <= 0x20ff) ||
      (cp >= 0xfe00 && cp <= 0xfe0f);
    const isControl = cp < 0x20 || cp === 0x7f;

    let displayChar = ch;
    if (ch === "\r") displayChar = "␍";
    else if (ch === "\n") displayChar = "␊";
    else if (ch === "\t") displayChar = "␉";
    else if (ch === " ") displayChar = "·";
    else if (isCombining) displayChar = `◌${ch}`;

    cells.push({
      cpIndex: i,
      utf16Index: utf16Cursor,
      utf8ByteOffset: utf8Cursor,
      char: ch,
      displayChar,
      codePointHex: `U+${cp.toString(16).toUpperCase().padStart(4, "0")}`,
      utf16Units,
      utf8Bytes,
      isAstral,
      isCombining,
      isControl,
    });

    utf16Cursor += utf16Units;
    utf8Cursor += utf8Bytes;
  }

  return cells;
}

export interface LivePlaygroundEvaluation {
  codePointCount: number;
  utf16UnitCount: number;
  utf8ByteCount: number;
  boundsValid: boolean;
  codePointSlice: string;
  utf16Start: number;
  utf16End: number;
  utf16DriftStart: number;
  utf16DriftEnd: number;
  utf8Start: number;
  utf8End: number;
  utf8DriftStart: number;
  utf8DriftEnd: number;
  naiveJsSlice: string;
  naiveJsSplitSurrogate: boolean;
  naiveJsMatches: boolean;
  naiveUtf8Slice: string;
  naiveUtf8Matches: boolean;
  lineRange: LineRange | null;
  hasCrlf: boolean;
  astralCount: number;
  combiningCount: number;
}

export function evaluatePlaygroundSlice(
  text: string,
  start: number,
  end: number,
): LivePlaygroundEvaluation {
  const cps = splitCodePoints(text);
  const codePointCount = cps.length;
  const utf16UnitCount = text.length;
  const utf8ByteCount = utf8Encoder.encode(text).length;
  const boundsValid = Number.isInteger(start) && Number.isInteger(end) && start >= 0 && start < end && end <= codePointCount;

  const safeStart = Math.max(0, Math.min(start, codePointCount));
  const safeEnd = Math.max(safeStart, Math.min(end, codePointCount));

  const codePointSlice = boundsValid ? cps.slice(start, end).join("") : "";
  const utf16Start = codePointToUtf16Offset(cps, safeStart);
  const utf16End = codePointToUtf16Offset(cps, safeEnd);
  const utf8Start = codePointToUtf8ByteOffset(cps, safeStart);
  const utf8End = codePointToUtf8ByteOffset(cps, safeEnd);

  const { sliced: naiveJsSlice, splitSurrogate: naiveJsSplitSurrogate } = boundsValid
    ? naiveJsUtf16Slice(text, start, end)
    : { sliced: "", splitSurrogate: false };

  const naiveUtf8Slice = boundsValid ? naiveUtf8ByteSlice(text, start, end) : "";

  let astralCount = 0;
  let combiningCount = 0;
  for (const ch of cps) {
    const cp = ch.codePointAt(0) ?? 0;
    if (cp > 0xffff) astralCount += 1;
    if (
      (cp >= 0x0300 && cp <= 0x036f) ||
      (cp >= 0xfe00 && cp <= 0xfe0f)
    ) {
      combiningCount += 1;
    }
  }

  return {
    codePointCount,
    utf16UnitCount,
    utf8ByteCount,
    boundsValid,
    codePointSlice,
    utf16Start,
    utf16End,
    utf16DriftStart: utf16Start - safeStart,
    utf16DriftEnd: utf16End - safeEnd,
    utf8Start,
    utf8End,
    utf8DriftStart: utf8Start - safeStart,
    utf8DriftEnd: utf8End - safeEnd,
    naiveJsSlice,
    naiveJsSplitSurrogate,
    naiveJsMatches: boundsValid && naiveJsSlice === codePointSlice && !naiveJsSplitSurrogate,
    naiveUtf8Slice,
    naiveUtf8Matches: boundsValid && naiveUtf8Slice === codePointSlice,
    lineRange: boundsValid ? deriveLineRange(text, start, end) : null,
    hasCrlf: text.includes("\r\n"),
    astralCount,
    combiningCount,
  };
}
