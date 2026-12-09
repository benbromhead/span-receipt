import {
  ArrowRight,
  CheckCircle2,
  Cpu,
  FileText,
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
      label: "Endpoint & Calls",
      value: `${liveSummary.total_calls} calls`,
      sub: "POST /v1/extract · 1 call per case",
      tone: "text-slate-950",
    },
    {
      label: "Verified Highlights",
      value: `${liveMetrics.overall_passed_count}/${liveMetrics.total_cases} · ${liveMetrics.valid_slice_count}/${liveMetrics.cited_cases}`,
      sub: `+${liveMetrics.unanswerable_correct_abstention_count}/${liveMetrics.unanswerable_cases} abst. · ${liveMetrics.identity_valid_count}/${liveMetrics.total_cases} SHA`,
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
      label: "Provider Compute",
      value: `${liveSummary.avg_provider_latency_ms.toFixed(1)} ms avg`,
      sub: `${liveSummary.min_provider_latency_ms}–${liveSummary.max_provider_latency_ms} ms range (latency_ms)`,
      tone: "text-emerald-800",
    },
    {
      label: "End-to-End & JS Bugs",
      value: `${Math.round(liveSummary.avg_end_to_end_ms)} ms avg`,
      sub: `${(liveSummary.total_end_to_end_ms / 1000).toFixed(2)}s total · ${liveMetrics.naive_js_utf16_failure_count}/${liveMetrics.valid_spans_checked} JS highlight bugs`,
      tone: "text-slate-950",
    },
  ];

  return (
    <section
      aria-label="How osp-gen1 is used and measured performance"
      className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
    >
      {/* Top Band: Plain-English 3-Step Flow */}
      <div className="px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              How <code className="font-mono text-emerald-800">osp-gen1</code> is used
            </h2>
            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-600">
              POST /v1/extract · Exact Citation Highlighting
            </span>
          </div>
          <p className="text-[11.5px] text-slate-500">
            Verifies that every cited quote highlights the right words across emoji, accents &amp; CRLF—and rejects quotes from the wrong clause.
          </p>
        </div>

        <div className="mt-2.5 grid grid-cols-1 gap-2.5 md:grid-cols-3">
          {/* Step 1: Input */}
          <div className="relative rounded-lg border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-[10px] font-bold text-white">
                1
              </span>
              <FileText className="h-3.5 w-3.5 text-slate-600" />
              <span className="text-xs font-semibold text-slate-900">Input</span>
            </div>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-slate-600">
              Real-world text with tricky characters (emojis, accented letters, CRLF, literal HTML) and one question—sent verbatim with no silent rewriting.
            </p>
            <ArrowRight className="absolute top-1/2 -right-2.5 z-10 hidden h-4 w-4 -translate-y-1/2 rounded-full bg-white p-0.5 text-slate-400 ring-1 ring-slate-200 md:block" />
          </div>

          {/* Step 2: osp-gen1 */}
          <div className="relative rounded-lg border border-emerald-200/80 bg-emerald-50/40 px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-700 text-[10px] font-bold text-white">
                2
              </span>
              <Cpu className="h-3.5 w-3.5 text-emerald-700" />
              <span className="text-xs font-semibold text-emerald-950">
                <code className="font-mono">osp-gen1</code> Citation Extraction
              </span>
            </div>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-slate-700">
              <code className="font-mono text-[11px] text-emerald-900">POST /v1/extract</code> returns exact positions for highlighting—or{" "}
              <code className="font-mono text-[11px] text-emerald-900">status: insufficient</code> when the answer isn&apos;t in the text.
            </p>
            <ArrowRight className="absolute top-1/2 -right-2.5 z-10 hidden h-4 w-4 -translate-y-1/2 rounded-full bg-white p-0.5 text-slate-400 ring-1 ring-slate-200 md:block" />
          </div>

          {/* Step 3: Verified Result */}
          <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-indigo-700 text-[10px] font-bold text-white">
                3
              </span>
              <CheckCircle2 className="h-3.5 w-3.5 text-indigo-700" />
              <span className="text-xs font-semibold text-slate-900">3-Check Highlight Verification</span>
            </div>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-slate-600">
              Independently confirms document identity (SHA-256), exact highlighting vs broken JS slicing, and that the quote comes from the right clause.
            </p>
          </div>
        </div>
      </div>

      {/* Bottom Band: Measured osp-gen1 Performance Metrics Strip */}
      <div
        className={`border-t px-4 py-2.5 ${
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
              <code className="font-mono">osp-gen1</code> Performance Metrics
            </span>
            <span className="rounded bg-white/90 px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-slate-700 ring-1 ring-slate-200">
              Measured {liveSummary.run_date}
            </span>
          </div>

          {isLive ? (
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100/90 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-900">
              <Radio className="h-3 w-3 text-emerald-600" />
              <span>Active dataset · examples/live_osp_gen1_report.json</span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-100/90 px-2.5 py-0.5 text-[11px] font-semibold text-amber-950">
              <ShieldAlert className="h-3 w-3 text-amber-700" />
              <span>Fixture replay active (live API not run) · Showing 2026-12-09 live reference</span>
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
