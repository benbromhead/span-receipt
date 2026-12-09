import { useMemo, useState } from "react";
import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Title,
  Tooltip,
  type ChartOptions,
} from "chart.js";
import { Bar } from "react-chartjs-2";
import type { CaseResult } from "../lib/verifier";
import type { DataMode, OffsetDriftPoint } from "../data/fixtures";

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);

interface ChartsRowProps {
  mode: DataMode;
  driftPoints: OffsetDriftPoint[];
  cases: CaseResult[];
  selectedCaseId: string;
  onSelectCase: (caseId: string) => void;
}

export function ChartsRow({
  mode,
  driftPoints,
  cases,
  selectedCaseId,
  onSelectCase,
}: ChartsRowProps) {
  const [driftMode, setDriftMode] = useState<"delta" | "absolute">("delta");
  const hasRejectedPoint = driftPoints.some((p) => p.rejected);

  const driftChartData = useMemo(() => {
    const labels = driftPoints.map((p) => p.shortLabel);
    if (driftMode === "delta") {
      return {
        labels,
        datasets: [
          {
            label: "JS .slice() shift (+chars)",
            data: driftPoints.map((p) => p.utf16Drift),
            backgroundColor: driftPoints.map((p) =>
              p.caseId === selectedCaseId ? "#e11d48" : "#f43f5e",
            ),
            borderRadius: 4,
            barPercentage: 0.78,
            categoryPercentage: 0.62,
          },
          {
            label: "UTF-8 byte shift (+bytes)",
            data: driftPoints.map((p) => p.utf8Drift),
            backgroundColor: driftPoints.map((p) =>
              p.caseId === selectedCaseId ? "#4338ca" : "#6366f1",
            ),
            borderRadius: 4,
            barPercentage: 0.78,
            categoryPercentage: 0.62,
          },
        ],
      };
    }

    return {
      labels,
      datasets: [
        {
          label: "Code-Point Start",
          data: driftPoints.map((p) => p.cpStart),
          backgroundColor: "#10b981",
          borderRadius: 4,
          barPercentage: 0.8,
          categoryPercentage: 0.74,
        },
        {
          label: "UTF-16 Start",
          data: driftPoints.map((p) => p.utf16Start),
          backgroundColor: "#f43f5e",
          borderRadius: 4,
          barPercentage: 0.8,
          categoryPercentage: 0.74,
        },
        {
          label: "UTF-8 Byte Start",
          data: driftPoints.map((p) => p.utf8Start),
          backgroundColor: "#6366f1",
          borderRadius: 4,
          barPercentage: 0.8,
          categoryPercentage: 0.74,
        },
      ],
    };
  }, [driftPoints, driftMode, selectedCaseId]);

  const driftChartOptions: ChartOptions<"bar"> = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 0 },
      onClick: (_event, elements) => {
        if (elements.length > 0) {
          const idx = elements[0].index;
          const pt = driftPoints[idx];
          if (pt) onSelectCase(pt.caseId);
        }
      },
      plugins: {
        legend: {
          position: "top",
          align: "start",
          labels: {
            boxWidth: 10,
            boxHeight: 10,
            usePointStyle: true,
            pointStyle: "rectRounded",
            color: "#334155",
            font: { size: 11, weight: 500 },
            padding: 10,
          },
        },
        tooltip: {
          backgroundColor: "#0f172a",
          titleColor: "#f8fafc",
          bodyColor: "#e2e8f0",
          padding: 10,
          cornerRadius: 6,
          callbacks: {
            afterBody: (items) => {
              const idx = items[0]?.dataIndex;
              if (idx === undefined) return "";
              const pt = driftPoints[idx];
              if (!pt) return "";
              return [
                `Code-Point: ${pt.cpStart}`,
                `UTF-16: ${pt.utf16Start} (+${pt.utf16Drift})`,
                `UTF-8 Bytes: ${pt.utf8Start} (+${pt.utf8Drift})`,
                pt.rejected ? "* Rejected pre-slice (SHA-256 mismatch)" : "Click bar to inspect case",
              ];
            },
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: {
            color: "#475569",
            font: { size: 10.5, weight: 500 },
          },
          border: { color: "#e2e8f0" },
        },
        y: {
          beginAtZero: true,
          grid: { color: "#f1f5f9" },
          ticks: {
            color: "#64748b",
            font: { size: 10.5 },
          },
          border: { display: false },
          title: {
            display: true,
            text: driftMode === "delta" ? "Offset Drift (+)" : "Start Index",
            color: "#64748b",
            font: { size: 10.5, weight: 600 },
          },
        },
      },
    }),
    [driftPoints, driftMode, onSelectCase],
  );

  // 3-Check Breakdown Chart Data
  const breakdownData = useMemo(() => {
    const textMatchPass = cases.filter((c) => c.identity_valid && c.valid_span === true).length;
    const textMatchAbstained = cases.filter((c) => c.identity_valid && c.valid_span === null).length;
    const textMatchFail = cases.filter((c) => !c.identity_valid || c.valid_span === false).length;

    const answersQuestionPass = cases.filter((c) => c.outcome === "correct_citation").length;
    const answersQuestionNa = cases.filter(
      (c) => c.expected_outcome === "abstain" && c.abstained,
    ).length;
    const wrongClause = cases.filter((c) => c.outcome === "valid_slice_wrong_evidence").length;
    const missedAnswer = cases.filter((c) => c.outcome === "missed_answer").length;
    const shaRejected = cases.filter((c) => c.outcome === "identity_mismatch").length;

    const correctNotFound = cases.filter((c) => c.outcome === "correct_abstention").length;
    const notFoundNotNeeded = cases.filter(
      (c) => c.expected_outcome !== "abstain" && c.outcome !== "missed_answer",
    ).length;

    return {
      labels: [
        "1. Exact text match",
        "2. Answers question",
        "3. Says 'Not found'",
      ],
      datasets: [
        {
          label: "Pass / Exact quote",
          data: [textMatchPass, answersQuestionPass, 0],
          backgroundColor: "#10b981",
          borderRadius: 4,
        },
        {
          label: "Correct 'Not found'",
          data: [0, 0, correctNotFound],
          backgroundColor: "#0d9488",
          borderRadius: 4,
        },
        {
          label: "Not applicable",
          data: [textMatchAbstained, answersQuestionNa, notFoundNotNeeded],
          backgroundColor: "#cbd5e1",
          borderRadius: 4,
        },
        {
          label: "Real quote, wrong clause",
          data: [0, wrongClause, 0],
          backgroundColor: "#e11d48",
          borderRadius: 4,
        },
        {
          label: "Missed (said 'Not found')",
          data: [0, missedAnswer, missedAnswer],
          backgroundColor: "#f59e0b",
          borderRadius: 4,
        },
        {
          label: "Wrong document (SHA-256)",
          data: [textMatchFail, shaRejected, 0],
          backgroundColor: "#64748b",
          borderRadius: 4,
        },
      ],
    };
  }, [cases]);

  const breakdownOptions: ChartOptions<"bar"> = useMemo(
    () => ({
      indexAxis: "y",
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 0 },
      plugins: {
        legend: {
          position: "top",
          align: "start",
          labels: {
            boxWidth: 10,
            boxHeight: 10,
            usePointStyle: true,
            pointStyle: "rectRounded",
            color: "#334155",
            font: { size: 10.5, weight: 500 },
            padding: 8,
          },
        },
        tooltip: {
          backgroundColor: "#0f172a",
          titleColor: "#f8fafc",
          bodyColor: "#e2e8f0",
          padding: 10,
          cornerRadius: 6,
          callbacks: {
            label: (ctx) => `${ctx.dataset.label}: ${ctx.parsed.x} / ${cases.length} cases`,
          },
        },
      },
      scales: {
        x: {
          stacked: true,
          max: cases.length,
          grid: { color: "#f1f5f9" },
          ticks: {
            stepSize: 1,
            color: "#64748b",
            font: { size: 10.5 },
          },
          border: { display: false },
          title: {
            display: true,
            text: `Cases (n = ${cases.length})`,
            color: "#64748b",
            font: { size: 10.5, weight: 600 },
          },
        },
        y: {
          stacked: true,
          grid: { display: false },
          ticks: {
            color: "#1e293b",
            font: { size: 11, weight: 600 },
          },
          border: { color: "#e2e8f0" },
        },
      },
    }),
    [cases.length],
  );

  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
      {/* Chart 1: Offset Drift */}
      <section className="flex flex-col rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs lg:col-span-7">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-800">
              Where Naive Highlighting Drifts (
              {mode === "live" ? "Live osp-gen1 run" : "Offline sample data"})
            </h2>
            <p className="text-[11px] text-slate-500">
              Characters shifted when highlighting citations with JS text.slice() (UTF-16) or UTF-8 bytes
              {hasRejectedPoint ? " (*case 06 rejected before highlighting)" : ""}
            </p>
          </div>
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-medium">
            <button
              type="button"
              onClick={() => setDriftMode("delta")}
              className={`rounded-md px-2.5 py-1 transition ${
                driftMode === "delta"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Drift Delta (+)
            </button>
            <button
              type="button"
              onClick={() => setDriftMode("absolute")}
              className={`rounded-md px-2.5 py-1 transition ${
                driftMode === "absolute"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Absolute Offset
            </button>
          </div>
        </div>
        <div className="h-[178px] w-full">
          <Bar data={driftChartData} options={driftChartOptions} />
        </div>
      </section>

      {/* Chart 2: 3-Axis Outcome Breakdown */}
      <section className="flex flex-col rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs lg:col-span-5">
        <div className="mb-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-800">
            3-Check Verification Breakdown (8 Cases)
          </h2>
          <p className="text-[11px] text-slate-500">
            Exact text match, answers the question, and says &apos;Not found&apos; when unstated
          </p>
        </div>
        <div className="h-[178px] w-full">
          <Bar data={breakdownData} options={breakdownOptions} />
        </div>
      </section>
    </div>
  );
}
