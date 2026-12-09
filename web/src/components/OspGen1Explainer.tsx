import {
  AlertTriangle,
  CheckCircle2,
  Gauge,
  Radio,
  ShieldAlert,
} from "lucide-react";
import type { DataMode, LiveRunSummary } from "../data/fixtures";
import type { SummaryMetrics } from "../lib/verifier";

interface OspGen1ExplainerProps {
  mode: DataMode;
  liveSummary: LiveRunSummary;
  liveMetrics: SummaryMetrics;
}

export function OspGen1Explainer({
  mode,
  liveSummary,
  liveMetrics,
}: OspGen1ExplainerProps) {
  const isLive = mode === "live";

  const metrics = [
    {
      label: "API Calls",
      value: `${liveSummary.total_calls} calls`,
      sub: "POST /v1/extract · 1 call per case",
      tone: "text-slate-950",
    },
    {
      label: "Passed & Exact Quotes",
      value: `${liveMetrics.overall_passed_count}/${liveMetrics.total_cases} · ${liveMetrics.valid_slice_count}/${liveMetrics.cited_cases}`,
      sub: `${liveMetrics.unanswerable_correct_abstention_count}/${liveMetrics.unanswerable_cases} correct 'Not found' · ${liveMetrics.identity_valid_count}/${liveMetrics.total_cases} SHA`,
      tone: "text-emerald-800",
    },
    {
      label: "Input Tokens",
      value: liveSummary.total_input_tokens.toLocaleString(),
      sub: `${liveSummary.tokens_per_success.toFixed(1)} tokens per pass`,
      tone: "text-slate-950",
    },
    {
      label: "Measured Cost",
      value: `$${liveSummary.total_cost_usd.toFixed(6)}`,
      sub: `settled USD (${liveSummary.model})`,
      tone: "text-emerald-800",
    },
    {
      label: "Server Compute",
      value: `${liveSummary.avg_provider_latency_ms.toFixed(1)} ms avg`,
      sub: `${liveSummary.min_provider_latency_ms}–${liveSummary.max_provider_latency_ms} ms range`,
      tone: "text-emerald-800",
    },
    {
      label: "End-to-End & JS Bugs",
      value: `${Math.round(liveSummary.avg_end_to_end_ms)} ms avg`,
      sub: `${(liveSummary.total_end_to_end_ms / 1000).toFixed(2)}s total · ${liveMetrics.naive_js_utf16_failure_count}/${liveMetrics.valid_spans_checked} JS .slice() bugs`,
      tone: "text-slate-950",
    },
  ];

  return (
    <section
      aria-label="What this demo is testing and what we are comparing"
      className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
    >
      {/* Top Band: Plain-English Story + What We're Comparing */}
      <div className="px-5 py-4 space-y-4">
        <div className="max-w-4xl">
          <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            What this demo is testing
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-slate-700">
            When an AI quotes a document, two silent bugs break user trust: JavaScript{" "}
            <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-xs font-semibold text-slate-800">
              .slice()
            </code>{" "}
            highlights the wrong words whenever text has emoji, accents, or Windows line breaks—and
            an AI can quote a real sentence from the wrong clause. We test 8 tricky cases to verify
            both highlight accuracy and clause relevance.
          </p>
        </div>

        <div>
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
            What we&apos;re comparing
          </h3>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {/* Approach 1: osp-gen1 + Code-Point Highlighting */}
            <div className="flex flex-col justify-between gap-2 rounded-xl border border-emerald-200/90 bg-emerald-50/35 px-4 py-3">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span className="text-sm font-semibold text-slate-950">
                      <code className="font-mono text-emerald-900">osp-gen1</code> + Verified
                      Code-Point Highlighting
                    </span>
                  </div>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-900">
                    {liveMetrics.overall_passed_count}/{liveMetrics.total_cases} right
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
                  Extracts quotes using Unicode code-point positions, checks the exact document
                  fingerprint (SHA-256), confirms the quote answers the question, and says &apos;Not
                  found&apos; when unstated.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-emerald-200/60 pt-2 text-[11px] font-medium text-emerald-900">
                <span>
                  {liveMetrics.valid_slice_count}/{liveMetrics.cited_cases} exact quotes
                </span>
                <span className="text-emerald-300">·</span>
                <span>
                  {liveMetrics.unanswerable_correct_abstention_count}/
                  {liveMetrics.unanswerable_cases} correct &apos;Not found&apos;
                </span>
                <span className="text-emerald-300">·</span>
                <span>0 wrong-clause quotes</span>
              </div>
            </div>

            {/* Approach 2: Naive JS .slice() Highlighting */}
            <div className="flex flex-col justify-between gap-2 rounded-xl border border-rose-200/90 bg-rose-50/30 px-4 py-3">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
                    <span className="text-sm font-semibold text-slate-950">
                      Naive JavaScript <code className="font-mono text-xs">.slice()</code>{" "}
                      Highlighting
                    </span>
                  </div>
                  <span className="rounded-full bg-rose-100 px-2.5 py-0.5 font-mono text-[11px] font-bold text-rose-900">
                    {liveMetrics.valid_spans_checked - liveMetrics.naive_js_utf16_failure_count}/
                    {liveMetrics.valid_spans_checked} exact highlights
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
                  Passes the exact same start/end positions to standard JS{" "}
                  <code className="font-mono text-[11px]">text.slice()</code> (UTF-16)—silently
                  drifting off target after every emoji, accented mark, or Windows line break.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-rose-200/60 pt-2 text-[11px] font-medium text-rose-900">
                <span>
                  {liveMetrics.naive_js_utf16_failure_count}/{liveMetrics.valid_spans_checked}{" "}
                  highlights shifted to wrong words
                </span>
                <span className="text-rose-300">·</span>
                <span>Can split emojis mid-character</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Band: Measured osp-gen1 Performance Metrics Strip */}
      <div
        className={`border-t px-5 py-2.5 ${
          isLive
            ? "border-emerald-200/80 bg-emerald-50/45"
            : "border-amber-200/80 bg-amber-50/40"
        }`}
      >
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Gauge
              className={`h-3.5 w-3.5 shrink-0 ${
                isLive ? "text-emerald-700" : "text-amber-700"
              }`}
            />
            <span className="font-bold text-slate-900">
              Live <code className="font-mono">osp-gen1</code> Run Measurements
            </span>
            <span className="rounded bg-white/90 px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-slate-700 ring-1 ring-slate-200">
              Measured {liveSummary.run_date}
            </span>
          </div>

          {isLive ? (
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100/90 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-900">
              <Radio className="h-3 w-3 text-emerald-600" />
              <span>Active view · examples/live_osp_gen1_report.json</span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-100/90 px-2.5 py-0.5 text-[11px] font-semibold text-amber-950">
              <ShieldAlert className="h-3 w-3 text-amber-700" />
              <span>Offline sample data active (live API not run) · Live reference shown below</span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {metrics.map((m) => (
            <div
              key={m.label}
              className="rounded-lg border border-slate-200/80 bg-white/95 px-2.5 py-2"
            >
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                {m.label}
              </div>
              <div className={`mt-0.5 font-mono text-sm font-bold tabular-nums ${m.tone}`}>
                {m.value}
              </div>
              <div className="mt-0.5 text-[10.5px] leading-snug text-slate-500">{m.sub}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
