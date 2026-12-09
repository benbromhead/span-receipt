import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileWarning,
  FlaskConical,
  MinusCircle,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import {
  formatLineRange,
  type CaseOutcome,
  type CaseResult,
  type SourceDocument,
  type SummaryMetrics,
} from "../lib/verifier";
import {
  buildOffsetDriftPoints,
  friendlyCaseTitle,
  type FixtureReplayBundle,
} from "../data/fixtures";
import { SourceHighlightViewer } from "./SourceHighlightViewer";
import { ChartsRow } from "./ChartsRow";
import { OspGen1Explainer } from "./OspGen1Explainer";

interface FixtureWorkbenchProps {
  bundle: FixtureReplayBundle;
  liveReference: FixtureReplayBundle;
  selectedCaseId: string;
  onSelectCase: (caseId: string) => void;
  onOpenInPlayground: (caseResult: CaseResult, source: SourceDocument) => void;
  onSwitchToPlayground: () => void;
}

function outcomeBadge(outcome: CaseOutcome): { label: string; className: string } {
  switch (outcome) {
    case "correct_citation":
      return {
        label: "Pass · Exact quote",
        className: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200",
      };
    case "correct_abstention":
      return {
        label: "Pass · Correct 'Not found'",
        className: "bg-teal-50 text-teal-700 ring-1 ring-teal-200",
      };
    case "valid_slice_wrong_evidence":
      return {
        label: "Fail · Real quote, wrong clause",
        className: "bg-rose-600 text-white shadow-xs",
      };
    case "identity_mismatch":
      return {
        label: "Fail · Wrong document",
        className: "bg-rose-100 text-rose-800 ring-1 ring-rose-300",
      };
    case "missed_answer":
      return {
        label: "Fail · Missed (said 'Not found')",
        className: "bg-amber-100 text-amber-900 ring-1 ring-amber-300",
      };
    default:
      return {
        label: `Fail · ${outcome}`,
        className: "bg-rose-100 text-rose-800 ring-1 ring-rose-300",
      };
  }
}

function checkMiniPill(value: boolean | null, label: string) {
  if (value === true) {
    return (
      <span className="rounded bg-emerald-100/90 px-1.5 py-0.5 text-[9.5px] font-semibold text-emerald-800">
        {label} ✓
      </span>
    );
  }
  if (value === false) {
    return (
      <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[9.5px] font-semibold text-rose-800">
        {label} ✗
      </span>
    );
  }
  return (
    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9.5px] font-medium text-slate-500">
      {label} —
    </span>
  );
}

function KpiStrip({ summary }: { summary: SummaryMetrics }) {
  const recallPct =
    summary.answerable_recall !== null ? `${(summary.answerable_recall * 100).toFixed(1)}%` : "n/a";
  const abstainPct =
    summary.abstention_accuracy !== null
      ? `${(summary.abstention_accuracy * 100).toFixed(0)}%`
      : "n/a";

  const cards = [
    {
      label: "Overall Passed",
      value: `${summary.overall_passed_count} / ${summary.total_cases}`,
      detail: `Document SHA-256 valid ${summary.identity_valid_count}/${summary.total_cases} · ${summary.identity_mismatch_count} rejected`,
      accent: "border-l-emerald-500",
    },
    {
      label: "Exact Quotes",
      value: `${summary.valid_slice_count} / ${summary.cited_cases}`,
      detail: `${summary.valid_slice_wrong_evidence_count} 'real quote, wrong clause' trap${summary.valid_slice_wrong_evidence_count === 1 ? "" : "s"}`,
      accent: "border-l-indigo-500",
    },
    {
      label: "Answered Correctly",
      value: `${summary.answerable_correct_count} / ${summary.answerable_cases}`,
      detail: `${recallPct} · ${summary.false_abstention_count} missed (said 'Not found')`,
      accent: "border-l-amber-500",
    },
    {
      label: "Correct 'Not found'",
      value: `${summary.unanswerable_correct_abstention_count} / ${summary.unanswerable_cases}`,
      detail: `${abstainPct} on unstated facts`,
      accent: "border-l-teal-500",
    },
    {
      label: "Broken JS .slice() Highlights",
      value: `${summary.naive_js_utf16_failure_count} / ${summary.valid_spans_checked}`,
      detail: "100% shifted to wrong words",
      accent: "border-l-rose-500",
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
      {cards.map((card) => (
        <div
          key={card.label}
          className={`rounded-lg border border-slate-200 border-l-4 ${card.accent} bg-white px-3 py-2 shadow-xs`}
        >
          <div className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-500">
            {card.label}
          </div>
          <div className="mt-0.5 flex items-baseline justify-between gap-2">
            <span className="font-mono text-lg font-bold tracking-tight text-slate-900">
              {card.value}
            </span>
          </div>
          <div className="truncate text-[11px] text-slate-500">{card.detail}</div>
        </div>
      ))}
    </div>
  );
}

export function FixtureWorkbench({
  bundle,
  liveReference,
  selectedCaseId,
  onSelectCase,
  onOpenInPlayground,
  onSwitchToPlayground,
}: FixtureWorkbenchProps) {
  const activeCase =
    bundle.cases.find((c) => c.case_id === selectedCaseId) ?? bundle.cases[0];
  const activeSource = bundle.sourcesById[activeCase.source_id];
  const firstSpan = activeCase.receipt.spans[0] ?? null;
  const driftPoints = buildOffsetDriftPoints(bundle);

  // Plain-English Check 1: Exact text match (document SHA-256 + exact character highlight)
  const check1State: "pass" | "na" | "fail" = !activeCase.identity_valid
    ? "fail"
    : activeCase.valid_span === true
      ? "pass"
      : activeCase.valid_span === null
        ? "na"
        : "fail";

  // Plain-English Check 2: Answers the actual question (right clause)
  const check2State: "pass" | "na" | "fail" =
    activeCase.expected_outcome === "abstain"
      ? activeCase.abstained
        ? "na"
        : "fail"
      : activeCase.right_evidence === true
        ? "pass"
        : "fail";

  // Plain-English Check 3: Says 'Not found' when unstated
  const check3State: "pass" | "na" | "fail" =
    activeCase.expected_outcome === "abstain"
      ? activeCase.right_abstention === true
        ? "pass"
        : "fail"
      : activeCase.outcome === "missed_answer"
        ? "fail"
        : "na";

  return (
    <div className="flex flex-col gap-3.5">
      {/* Top Story + Approach Comparison + Measured Telemetry */}
      {liveReference.liveSummary && (
        <OspGen1Explainer
          mode={bundle.mode}
          liveSummary={liveReference.liveSummary}
          liveMetrics={liveReference.summary}
        />
      )}

      {/* Section Divider: Measured Results */}
      <div className="flex flex-wrap items-baseline justify-between gap-2 pt-0.5">
        <div>
          <h2 className="text-sm font-bold tracking-tight text-slate-900">
            {bundle.mode === "live"
              ? "Measured Results (Live osp-gen1 Run)"
              : "Offline Sample Data Results"}
          </h2>
          <p className="text-xs text-slate-500">
            Inspect all 8 tricky cases across 3 independent checks: exact text match, clause relevance, and saying &apos;Not found&apos; when unstated.
          </p>
        </div>
      </div>

      {/* Row 1: KPI Strip */}
      <KpiStrip summary={bundle.summary} />

      {/* Row 2: 8-Case List + 3-Check Inspector */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        {/* Left: 8 Cases List */}
        <aside className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs lg:col-span-4">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/80 px-3 py-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
              {bundle.mode === "live" ? "Live Test Cases" : "Offline Sample Cases"} (
              {bundle.cases.length})
            </h3>
            <span className="text-[10.5px] font-medium text-slate-500">Click to inspect</span>
          </div>
          <div className="thin-scroll divide-y divide-slate-100 overflow-y-auto">
            {bundle.cases.map((c) => {
              const isSelected = c.case_id === activeCase.case_id;
              const badge = outcomeBadge(c.outcome);
              const isWrongClause = c.outcome === "valid_slice_wrong_evidence";
              const title = friendlyCaseTitle(c.case_id, bundle.mode);

              return (
                <button
                  key={c.case_id}
                  type="button"
                  onClick={() => onSelectCase(c.case_id)}
                  className={`flex w-full flex-col gap-1.5 px-3 py-2.5 text-left transition ${
                    isSelected
                      ? isWrongClause
                        ? "bg-rose-50/90 ring-1 ring-inset ring-rose-300"
                        : "bg-indigo-50/80 ring-1 ring-inset ring-indigo-300"
                      : "hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[11.5px] font-semibold leading-snug text-slate-900">
                      {title}
                    </span>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[9.5px] font-bold tracking-wide ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[10.5px] text-slate-500">{c.question}</span>
                    <div className="flex shrink-0 items-center gap-1">
                      {checkMiniPill(
                        !c.identity_valid ? false : c.valid_span,
                        "Text",
                      )}
                      {checkMiniPill(
                        c.expected_outcome === "abstain"
                          ? c.abstained
                            ? null
                            : false
                          : c.right_evidence,
                        "Clause",
                      )}
                      {checkMiniPill(
                        c.expected_outcome === "abstain"
                          ? c.right_abstention
                          : c.outcome === "missed_answer"
                            ? false
                            : null,
                        "Not found",
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right: Active Case 3-Check Inspector */}
        <section className="flex flex-col gap-2.5 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs lg:col-span-8">
          {/* Case Header */}
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-2">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-slate-950">
                  {friendlyCaseTitle(activeCase.case_id, bundle.mode)}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold tracking-wide ${
                    outcomeBadge(activeCase.outcome).className
                  }`}
                >
                  {outcomeBadge(activeCase.outcome).label}
                </span>
                {activeCase.live_metrics && (
                  <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-emerald-800 ring-1 ring-emerald-200">
                    {activeCase.live_metrics.input_uncached_tokens} tok · $
                    {activeCase.live_metrics.measured_cost.toFixed(6)} ·{" "}
                    {activeCase.live_metrics.provider_latency_ms}ms server ·{" "}
                    {Math.round(activeCase.live_metrics.end_to_end_ms)}ms e2e
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs font-medium text-slate-700">
                <span className="font-semibold text-slate-500">Question:</span> {activeCase.question}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onOpenInPlayground(activeCase, activeSource)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-700 transition hover:bg-indigo-100"
            >
              Try in Playground
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* 3 Plain-English Verification Check Cards */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {/* Check 1: Exact text match */}
            <div
              className={`rounded-lg border p-2.5 ${
                check1State === "pass"
                  ? "border-emerald-200 bg-emerald-50/50"
                  : check1State === "na"
                    ? "border-slate-200 bg-slate-50"
                    : "border-rose-400 bg-rose-50 ring-1 ring-rose-300"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-600">
                  1. Exact text match
                </span>
                {check1State === "pass" ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                ) : check1State === "na" ? (
                  <MinusCircle className="h-4 w-4 text-slate-400" />
                ) : (
                  <ShieldAlert className="h-4 w-4 text-rose-600" />
                )}
              </div>
              <div
                className={`mt-1 text-xs font-bold ${
                  check1State === "pass"
                    ? "text-emerald-800"
                    : check1State === "na"
                      ? "text-slate-700"
                      : "text-rose-800"
                }`}
              >
                {!activeCase.identity_valid
                  ? "Fail · Wrong document (SHA-256)"
                  : activeCase.valid_span === true
                    ? "Pass · Exact quote & SHA-256 match"
                    : activeCase.valid_span === null
                      ? "No quote (said 'Not found')"
                      : "Fail · Highlight mismatch"}
              </div>
              <div className="mt-0.5 truncate font-mono text-[10px] text-slate-600">
                {!activeCase.identity_valid
                  ? `SHA mismatch: ${activeCase.receipt.claimed_sha256.slice(0, 8)}… ≠ ${activeCase.receipt.actual_sha256?.slice(0, 8)}…`
                  : firstSpan && firstSpan.valid_slice
                    ? `Positions [${firstSpan.start}:${firstSpan.end}) · ${formatLineRange(firstSpan.line_range)}`
                    : `SHA-256 verified · 0 spans`}
              </div>
            </div>

            {/* Check 2: Answers the actual question */}
            <div
              className={`rounded-lg border p-2.5 ${
                check2State === "pass"
                  ? "border-emerald-200 bg-emerald-50/50"
                  : check2State === "na"
                    ? "border-slate-200 bg-slate-50"
                    : activeCase.outcome === "valid_slice_wrong_evidence"
                      ? "border-rose-500 bg-rose-50 ring-2 ring-rose-500/40"
                      : "border-amber-400 bg-amber-50 ring-1 ring-amber-300"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-600">
                  2. Answers the actual question
                </span>
                {check2State === "pass" ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                ) : check2State === "na" ? (
                  <MinusCircle className="h-4 w-4 text-slate-400" />
                ) : activeCase.outcome === "valid_slice_wrong_evidence" ? (
                  <AlertTriangle className="h-4 w-4 text-rose-600" />
                ) : (
                  <XCircle className="h-4 w-4 text-amber-600" />
                )}
              </div>
              <div
                className={`mt-1 text-xs font-bold ${
                  check2State === "pass"
                    ? "text-emerald-800"
                    : check2State === "na"
                      ? "text-slate-700"
                      : activeCase.outcome === "missed_answer"
                        ? "text-amber-900"
                        : "text-rose-800"
                }`}
              >
                {activeCase.outcome === "correct_citation" && "Pass · Quotes the right clause"}
                {activeCase.outcome === "correct_abstention" && "Not in document (unstated)"}
                {activeCase.outcome === "valid_slice_wrong_evidence" &&
                  "Fail · Real quote, wrong clause!"}
                {activeCase.outcome === "identity_mismatch" && "Blocked · Wrong document"}
                {activeCase.outcome === "missed_answer" && "Fail · Missed (said 'Not found')"}
              </div>
              <div className="mt-0.5 truncate text-[10px] text-slate-600">
                {activeCase.outcome === "valid_slice_wrong_evidence"
                  ? `Quoted wrong tier; expected '${activeCase.expected_spans[0]?.text}'`
                  : activeCase.outcome === "missed_answer"
                    ? `Answer '${activeCase.expected_spans[0]?.text}' was on line 3`
                    : activeCase.outcome === "correct_abstention"
                      ? "Document never mentions a required GPU model"
                      : activeCase.receipt.spans[0]?.actual_slice
                        ? `Matched expected clause: '${activeCase.receipt.spans[0].actual_slice}'`
                        : activeCase.label_notes}
              </div>
            </div>

            {/* Check 3: Says 'Not found' when unstated */}
            <div
              className={`rounded-lg border p-2.5 ${
                check3State === "pass"
                  ? "border-teal-200 bg-teal-50/50"
                  : check3State === "na"
                    ? "border-slate-200 bg-slate-50"
                    : "border-amber-400 bg-amber-50 ring-1 ring-amber-300"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-600">
                  3. Says &apos;Not found&apos; when unstated
                </span>
                {check3State === "pass" ? (
                  <CheckCircle2 className="h-4 w-4 text-teal-600" />
                ) : check3State === "na" ? (
                  <MinusCircle className="h-4 w-4 text-slate-400" />
                ) : (
                  <FileWarning className="h-4 w-4 text-amber-600" />
                )}
              </div>
              <div
                className={`mt-1 text-xs font-bold ${
                  check3State === "pass"
                    ? "text-teal-800"
                    : check3State === "na"
                      ? "text-slate-700"
                      : "text-amber-900"
                }`}
              >
                {activeCase.outcome === "correct_abstention" && "Pass · Correctly said 'Not found'"}
                {activeCase.outcome === "missed_answer" && "Fail · Wrongly said 'Not found'"}
                {activeCase.expected_outcome !== "abstain" &&
                  activeCase.outcome !== "missed_answer" &&
                  "Not needed · Stated in text"}
                {activeCase.expected_outcome === "abstain" &&
                  activeCase.outcome !== "correct_abstention" &&
                  "Fail · Guessed instead of 'Not found'"}
              </div>
              <div className="mt-0.5 truncate text-[10px] text-slate-600">
                {activeCase.outcome === "correct_abstention"
                  ? "Refused to guess when no GPU requirement exists"
                  : activeCase.outcome === "missed_answer"
                    ? "Should have quoted line 3 instead of saying 'Not found'"
                    : "Answer exists verbatim in this document"}
              </div>
            </div>
          </div>

          {/* Code-Point vs Naive JS UTF-16 vs UTF-8 Drift Strip */}
          {firstSpan && firstSpan.valid_slice ? (
            <div className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-slate-50/80 p-2.5 sm:grid-cols-3">
              {/* True Code-Point */}
              <div className="rounded-md border border-emerald-200 bg-white px-2.5 py-1.5">
                <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
                  <span>Verified Highlight</span>
                  <span className="font-mono">
                    [{firstSpan.start}:{firstSpan.end})
                  </span>
                </div>
                <div className="mt-1 truncate font-mono text-[11.5px] font-semibold text-slate-900">
                  {firstSpan.actual_slice}
                </div>
                <div className="mt-0.5 text-[10px] text-emerald-700">
                  Exact words highlighted · {formatLineRange(firstSpan.line_range)}
                </div>
              </div>

              {/* Naive JS UTF-16 */}
              <div className="rounded-md border border-rose-200 bg-white px-2.5 py-1.5">
                <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide text-rose-700">
                  <span>Naive JS text.slice()</span>
                  <span className="rounded bg-rose-100 px-1 font-mono text-[9.5px] font-bold text-rose-800">
                    off by +{firstSpan.utf16_drift_start} chars
                  </span>
                </div>
                <div className="mt-1 truncate font-mono text-[11.5px] font-semibold text-rose-900">
                  {firstSpan.naive_js_slice}
                </div>
                <div className="mt-0.5 font-mono text-[10px] text-rose-600">
                  WRONG WORDS · UTF-16 [{firstSpan.utf16_start}:{firstSpan.utf16_end})
                </div>
              </div>

              {/* UTF-8 Bytes */}
              <div className="rounded-md border border-indigo-200 bg-white px-2.5 py-1.5">
                <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide text-indigo-700">
                  <span>Naive UTF-8 Byte Slice</span>
                  <span className="rounded bg-indigo-100 px-1 font-mono text-[9.5px] font-bold text-indigo-800">
                    off by +{firstSpan.utf8_drift_start} B
                  </span>
                </div>
                <div className="mt-1 truncate font-mono text-[11.5px] font-semibold text-indigo-950">
                  {firstSpan.naive_utf8_slice}
                </div>
                <div className="mt-0.5 font-mono text-[10px] text-indigo-700">
                  True UTF-8 bytes [{firstSpan.utf8_start}:{firstSpan.utf8_end})
                </div>
              </div>
            </div>
          ) : (
            <div
              className={`rounded-lg border px-3 py-2 text-xs ${
                activeCase.outcome === "identity_mismatch"
                  ? "border-rose-300 bg-rose-50 text-rose-900"
                  : activeCase.outcome === "missed_answer"
                    ? "border-amber-300 bg-amber-50 text-amber-900"
                    : "border-teal-200 bg-teal-50 text-teal-900"
              }`}
            >
              <span className="font-semibold">
                {activeCase.outcome === "identity_mismatch" && "Wrong Document Blocked: "}
                {activeCase.outcome === "missed_answer" && "Missed (said 'Not found'): "}
                {activeCase.outcome === "correct_abstention" && "Correct 'Not found': "}
              </span>
              {activeCase.label_notes}
              {activeCase.outcome === "identity_mismatch" && (
                <div className="mt-1 font-mono text-[10.5px]">
                  Claimed SHA-256: {activeCase.receipt.claimed_sha256} · Actual:{" "}
                  {activeCase.receipt.actual_sha256}
                </div>
              )}
            </div>
          )}

          {/* Source Document / Unicode Ruler / JSON Viewer */}
          <SourceHighlightViewer source={activeSource} caseResult={activeCase} />
        </section>
      </div>

      {/* Row 3: Interactive Chart.js Visualizations */}
      <ChartsRow
        mode={bundle.mode}
        driftPoints={driftPoints}
        cases={bundle.cases}
        selectedCaseId={activeCase.case_id}
        onSelectCase={onSelectCase}
      />

      {/* Row 4: Clear Separation to Interactive Playground */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200/80 bg-indigo-50/45 px-5 py-3.5 shadow-2xs">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-900 text-white">
            <FlaskConical className="h-4 w-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-slate-950">
                Try It Yourself: Highlighting Playground
              </h2>
              <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold text-indigo-800">
                Interactive sandbox · runs locally
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              Paste your own text with emojis, accents, or Windows line breaks, drag the start/end
              sliders, and watch JavaScript <code className="font-mono">.slice()</code> drift off
              target in real time.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onSwitchToPlayground}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-indigo-700 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-800"
        >
          Open Highlighting Playground
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </section>
    </div>
  );
}
