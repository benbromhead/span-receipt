import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileWarning,
  MinusCircle,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import {
  formatLineRange,
  type CaseOutcome,
  type CaseResult,
  type SourceDocument,
  type SummaryMetrics,
} from "../lib/verifier";
import { buildOffsetDriftPoints, type FixtureReplayBundle } from "../data/fixtures";
import { SourceHighlightViewer } from "./SourceHighlightViewer";
import { ChartsRow } from "./ChartsRow";

interface FixtureWorkbenchProps {
  bundle: FixtureReplayBundle;
  selectedCaseId: string;
  onSelectCase: (caseId: string) => void;
  onOpenInPlayground: (caseResult: CaseResult, source: SourceDocument) => void;
}

function outcomeBadge(outcome: CaseOutcome): { label: string; className: string } {
  switch (outcome) {
    case "correct_citation":
      return {
        label: "PASS · CITATION",
        className: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200",
      };
    case "correct_abstention":
      return {
        label: "PASS · ABSTAIN",
        className: "bg-teal-50 text-teal-700 ring-1 ring-teal-200",
      };
    case "valid_slice_wrong_evidence":
      return {
        label: "FAIL · WRONG CLAUSE",
        className: "bg-rose-600 text-white shadow-xs",
      };
    case "identity_mismatch":
      return {
        label: "FAIL · SHA REJECT",
        className: "bg-rose-100 text-rose-800 ring-1 ring-rose-300",
      };
    case "missed_answer":
      return {
        label: "FAIL · FALSE ABSTAIN",
        className: "bg-amber-100 text-amber-900 ring-1 ring-amber-300",
      };
    default:
      return {
        label: `FAIL · ${outcome}`,
        className: "bg-rose-100 text-rose-800 ring-1 ring-rose-300",
      };
  }
}

function axisMiniPill(value: boolean | null, label: string) {
  if (value === true) {
    return (
      <span className="rounded bg-emerald-100/90 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-emerald-800">
        {label}:✓
      </span>
    );
  }
  if (value === false) {
    return (
      <span className="rounded bg-rose-100 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-rose-800">
        {label}:✗
      </span>
    );
  }
  return (
    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[9.5px] font-medium text-slate-500">
      {label}:—
    </span>
  );
}

function KpiStrip({ summary }: { summary: SummaryMetrics }) {
  const recallPct =
    summary.answerable_recall !== null ? `${(summary.answerable_recall * 100).toFixed(1)}%` : "n/a";
  const abstainPct =
    summary.abstention_accuracy !== null ? `${(summary.abstention_accuracy * 100).toFixed(0)}%` : "n/a";

  const cards = [
    {
      label: "Overall Passed",
      value: `${summary.overall_passed_count} / ${summary.total_cases}`,
      detail: `Identity valid ${summary.identity_valid_count}/${summary.total_cases} · ${summary.identity_mismatch_count} SHA reject${summary.identity_mismatch_count === 1 ? "" : "s"}`,
      accent: "border-l-emerald-500",
    },
    {
      label: "Structural Slice Valid",
      value: `${summary.valid_slice_count} / ${summary.cited_cases}`,
      detail: `${summary.valid_slice_wrong_evidence_count} valid-slice wrong-clause trap${summary.valid_slice_wrong_evidence_count === 1 ? "" : "s"}`,
      accent: "border-l-indigo-500",
    },
    {
      label: "Answerable Recall",
      value: `${summary.answerable_correct_count} / ${summary.answerable_cases}`,
      detail: `${recallPct} · ${summary.false_abstention_count} false abstention${summary.false_abstention_count === 1 ? "" : "s"}`,
      accent: "border-l-amber-500",
    },
    {
      label: "Unanswerable Abstention",
      value: `${summary.unanswerable_correct_abstention_count} / ${summary.unanswerable_cases}`,
      detail: `${abstainPct} abstention accuracy`,
      accent: "border-l-teal-500",
    },
    {
      label: "Naive JS UTF-16 Failures",
      value: `${summary.naive_js_utf16_failure_count} / ${summary.valid_spans_checked}`,
      detail: "100% drift on valid code-point spans",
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
  selectedCaseId,
  onSelectCase,
  onOpenInPlayground,
}: FixtureWorkbenchProps) {
  const activeCase =
    bundle.cases.find((c) => c.case_id === selectedCaseId) ?? bundle.cases[0];
  const activeSource = bundle.sourcesById[activeCase.source_id];
  const firstSpan = activeCase.receipt.spans[0] ?? null;
  const driftPoints = buildOffsetDriftPoints(bundle);

  const liveSummary = bundle.liveSummary;

  return (
    <div className="flex flex-col gap-3">
      {/* Optional Live Telemetry Strip */}
      {bundle.mode === "live" && liveSummary && (
        <section
          aria-label="Measured live osp-gen1 telemetry"
          className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl border border-emerald-200 bg-emerald-50/60 px-3.5 py-2 text-xs"
        >
          <div className="flex items-center gap-2 font-semibold text-emerald-950">
            <Activity className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
            <span>Measured Lanius API Run ({liveSummary.run_date})</span>
            <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-emerald-900">
              {bundle.summary.overall_passed_count}/{bundle.summary.total_cases} PASS
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-slate-700">
            <span>
              <span className="text-slate-500">model:</span>{" "}
              <strong className="text-slate-950">{liveSummary.model}</strong>
            </span>
            <span>
              <span className="text-slate-500">calls:</span>{" "}
              <strong className="text-slate-950">{liveSummary.total_calls}</strong>
            </span>
            <span>
              <span className="text-slate-500">input_tokens:</span>{" "}
              <strong className="text-slate-950">
                {liveSummary.total_input_tokens.toLocaleString()}
              </strong>{" "}
              <span className="text-slate-500">
                ({liveSummary.tokens_per_success.toFixed(1)}/pass)
              </span>
            </span>
            <span>
              <span className="text-slate-500">cost:</span>{" "}
              <strong className="text-emerald-800">
                ${liveSummary.total_cost_usd.toFixed(6)}
              </strong>
            </span>
            <span>
              <span className="text-slate-500">provider avg:</span>{" "}
              <strong className="text-slate-950">
                {liveSummary.avg_provider_latency_ms.toFixed(1)}ms
              </strong>{" "}
              <span className="text-slate-500">
                ({liveSummary.min_provider_latency_ms}–{liveSummary.max_provider_latency_ms}ms)
              </span>
            </span>
            <span>
              <span className="text-slate-500">e2e avg:</span>{" "}
              <strong className="text-slate-950">
                {Math.round(liveSummary.avg_end_to_end_ms)}ms
              </strong>{" "}
              <span className="text-slate-500">
                ({(liveSummary.total_end_to_end_ms / 1000).toFixed(2)}s total)
              </span>
            </span>
          </div>
        </section>
      )}

      {/* Row 1: KPI Strip */}
      <KpiStrip summary={bundle.summary} />

      {/* Row 2: 8-Case List + 3-Axis Receipt Inspector */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        {/* Left: 8 Cases List */}
        <aside className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs lg:col-span-4">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/80 px-3 py-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
              {bundle.mode === "live" ? "Live osp-gen1 Cases" : "Fixture Cases"} (
              {bundle.cases.length})
            </h2>
            <span className="font-mono text-[10px] text-slate-500">
              {bundle.fixtureId}
            </span>
          </div>
          <div className="thin-scroll divide-y divide-slate-100 overflow-y-auto">
            {bundle.cases.map((c) => {
              const isSelected = c.case_id === activeCase.case_id;
              const badge = outcomeBadge(c.outcome);
              const isWrongClause = c.outcome === "valid_slice_wrong_evidence";

              return (
                <button
                  key={c.case_id}
                  type="button"
                  onClick={() => onSelectCase(c.case_id)}
                  className={`flex w-full flex-col gap-1 px-3 py-2 text-left transition ${
                    isSelected
                      ? isWrongClause
                        ? "bg-rose-50/90 ring-1 ring-inset ring-rose-300"
                        : "bg-indigo-50/80 ring-1 ring-inset ring-indigo-300"
                      : "hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-mono text-[11px] font-semibold text-slate-900">
                      {c.case_id}
                    </span>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[9.5px] font-bold tracking-wide ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[11px] text-slate-600">{c.title}</span>
                    <div className="flex shrink-0 items-center gap-1">
                      {axisMiniPill(c.identity_valid, "ID")}
                      {axisMiniPill(c.valid_span, "SL")}
                      {axisMiniPill(
                        c.expected_outcome === "abstain"
                          ? c.right_abstention
                          : c.right_evidence,
                        c.expected_outcome === "abstain" ? "AB" : "EV",
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right: Active Case 3-Axis Inspector */}
        <section className="flex flex-col gap-2.5 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs lg:col-span-8">
          {/* Case Header */}
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-2">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-bold text-slate-900">
                  {activeCase.case_id}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold tracking-wide ${
                    outcomeBadge(activeCase.outcome).className
                  }`}
                >
                  {outcomeBadge(activeCase.outcome).label}
                </span>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                  {activeCase.source_id}
                </span>
                {activeCase.live_metrics && (
                  <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-emerald-800 ring-1 ring-emerald-200">
                    {activeCase.live_metrics.input_uncached_tokens} tok · $
                    {activeCase.live_metrics.measured_cost.toFixed(6)} · prov{" "}
                    {activeCase.live_metrics.provider_latency_ms}ms · e2e{" "}
                    {Math.round(activeCase.live_metrics.end_to_end_ms)}ms
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs font-medium text-slate-700">
                <span className="font-semibold text-slate-500">Q:</span> {activeCase.question}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onOpenInPlayground(activeCase, activeSource)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-700 transition hover:bg-indigo-100"
            >
              Open in Playground
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* 3-Axis Independent Verdict Cards */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {/* Axis 1: Source Identity */}
            <div
              className={`rounded-lg border p-2.5 ${
                activeCase.identity_valid
                  ? "border-emerald-200 bg-emerald-50/50"
                  : "border-rose-400 bg-rose-50 ring-1 ring-rose-300"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
                  Axis 1 · Source Identity
                </span>
                {activeCase.identity_valid ? (
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                ) : (
                  <ShieldAlert className="h-4 w-4 text-rose-600" />
                )}
              </div>
              <div
                className={`mt-1 text-xs font-bold ${
                  activeCase.identity_valid ? "text-emerald-800" : "text-rose-800"
                }`}
              >
                {activeCase.identity_valid
                  ? "PASS · SHA-256 Verified"
                  : `REJECTED · ${activeCase.identity_error}`}
              </div>
              <div className="mt-0.5 truncate font-mono text-[10px] text-slate-600">
                {activeCase.identity_valid
                  ? `sha256: ${activeCase.receipt.actual_sha256?.slice(0, 16)}…`
                  : `claimed ${activeCase.receipt.claimed_sha256.slice(0, 10)}… ≠ actual ${activeCase.receipt.actual_sha256?.slice(0, 10)}…`}
              </div>
            </div>

            {/* Axis 2: Structural Slice Validity */}
            <div
              className={`rounded-lg border p-2.5 ${
                activeCase.valid_span === true
                  ? "border-emerald-200 bg-emerald-50/50"
                  : activeCase.valid_span === null
                    ? "border-slate-200 bg-slate-50"
                    : "border-rose-300 bg-rose-50"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
                  Axis 2 · Structural Slice
                </span>
                {activeCase.valid_span === true ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                ) : activeCase.valid_span === null ? (
                  <MinusCircle className="h-4 w-4 text-slate-400" />
                ) : (
                  <XCircle className="h-4 w-4 text-rose-600" />
                )}
              </div>
              <div
                className={`mt-1 text-xs font-bold ${
                  activeCase.valid_span === true
                    ? "text-emerald-800"
                    : activeCase.valid_span === null
                      ? "text-slate-700"
                      : "text-rose-800"
                }`}
              >
                {activeCase.valid_span === true
                  ? "PASS · Verbatim CP Slice"
                  : activeCase.valid_span === null
                    ? "N/A · Abstained (0 spans)"
                    : "FAIL · Not Sliced (Rejected)"}
              </div>
              <div className="mt-0.5 truncate font-mono text-[10px] text-slate-600">
                {firstSpan && firstSpan.valid_slice
                  ? `[${firstSpan.start}:${firstSpan.end}) · ${formatLineRange(firstSpan.line_range)}`
                  : activeCase.abstained
                    ? `status=${activeCase.receipt.status} · spans=[]`
                    : `error=${firstSpan?.error ?? "identity_mismatch"}`}
              </div>
            </div>

            {/* Axis 3: Evidence / Abstention Correctness */}
            <div
              className={`rounded-lg border p-2.5 ${
                activeCase.case_passed
                  ? "border-emerald-200 bg-emerald-50/50"
                  : activeCase.outcome === "valid_slice_wrong_evidence"
                    ? "border-rose-500 bg-rose-50 ring-2 ring-rose-500/40"
                    : activeCase.outcome === "missed_answer"
                      ? "border-amber-400 bg-amber-50 ring-1 ring-amber-300"
                      : "border-rose-300 bg-rose-50"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
                  Axis 3 · Evidence / Abstain
                </span>
                {activeCase.case_passed ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                ) : activeCase.outcome === "valid_slice_wrong_evidence" ? (
                  <AlertTriangle className="h-4 w-4 text-rose-600" />
                ) : (
                  <FileWarning className="h-4 w-4 text-amber-600" />
                )}
              </div>
              <div
                className={`mt-1 text-xs font-bold ${
                  activeCase.case_passed
                    ? "text-emerald-800"
                    : activeCase.outcome === "missed_answer"
                      ? "text-amber-900"
                      : "text-rose-800"
                }`}
              >
                {activeCase.outcome === "correct_citation" && "PASS · Right Evidence Clause"}
                {activeCase.outcome === "correct_abstention" && "PASS · Correct Abstention"}
                {activeCase.outcome === "valid_slice_wrong_evidence" &&
                  "RED FAIL · Wrong Clause Quote!"}
                {activeCase.outcome === "identity_mismatch" && "FAIL · Blocked by Digest"}
                {activeCase.outcome === "missed_answer" && "RECALL FAIL · False Abstention"}
              </div>
              <div className="mt-0.5 truncate text-[10px] text-slate-700">
                {activeCase.outcome === "valid_slice_wrong_evidence"
                  ? `Expected '${activeCase.expected_spans[0]?.text}' (§4.2)`
                  : activeCase.outcome === "missed_answer"
                    ? `Missed '${activeCase.expected_spans[0]?.text}' (L3)`
                    : bundle.mode === "live" &&
                        activeCase.case_passed &&
                        activeCase.label_notes.includes("Fixture replay")
                      ? `Live osp-gen1 cited '${activeCase.receipt.spans[0]?.actual_slice}' with verified SHA-256.`
                      : activeCase.label_notes}
              </div>
            </div>
          </div>

          {/* Code-Point vs Naive JS UTF-16 vs UTF-8 Drift Strip */}
          {firstSpan && firstSpan.valid_slice ? (
            <div className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-slate-50/80 p-2.5 sm:grid-cols-3">
              {/* True Code-Point */}
              <div className="rounded-md border border-emerald-200 bg-white px-2.5 py-1.5">
                <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
                  <span>Python / Array.from CP</span>
                  <span className="font-mono">
                    [{firstSpan.start}:{firstSpan.end})
                  </span>
                </div>
                <div className="mt-1 truncate font-mono text-[11.5px] font-semibold text-slate-900">
                  {firstSpan.actual_slice}
                </div>
                <div className="mt-0.5 text-[10px] text-emerald-700">
                  Exact verbatim match · {formatLineRange(firstSpan.line_range)}
                </div>
              </div>

              {/* Naive JS UTF-16 */}
              <div className="rounded-md border border-rose-200 bg-white px-2.5 py-1.5">
                <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide text-rose-700">
                  <span>Naive JS text.slice()</span>
                  <span className="rounded bg-rose-100 px-1 font-mono text-[9.5px] font-bold text-rose-800">
                    drift +{firstSpan.utf16_drift_start} u16
                  </span>
                </div>
                <div className="mt-1 truncate font-mono text-[11.5px] font-semibold text-rose-900">
                  {firstSpan.naive_js_slice}
                </div>
                <div className="mt-0.5 font-mono text-[10px] text-rose-600">
                  MISMATCH · true UTF-16 [{firstSpan.utf16_start}:{firstSpan.utf16_end})
                </div>
              </div>

              {/* UTF-8 Bytes */}
              <div className="rounded-md border border-indigo-200 bg-white px-2.5 py-1.5">
                <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide text-indigo-700">
                  <span>UTF-8 Byte Offsets</span>
                  <span className="rounded bg-indigo-100 px-1 font-mono text-[9.5px] font-bold text-indigo-800">
                    drift +{firstSpan.utf8_drift_start} B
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
                {activeCase.outcome === "identity_mismatch" && "Pre-Slice Identity Gate: "}
                {activeCase.outcome === "missed_answer" && "False Abstention Recall Failure: "}
                {activeCase.outcome === "correct_abstention" && "Verified Abstention: "}
              </span>
              {activeCase.label_notes}
              {activeCase.outcome === "identity_mismatch" && (
                <div className="mt-1 font-mono text-[10.5px]">
                  Claimed: {activeCase.receipt.claimed_sha256} · Actual:{" "}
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
    </div>
  );
}
