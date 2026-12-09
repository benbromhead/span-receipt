import { useMemo, useState } from "react";
import { FlaskConical, Radio, ShieldCheck } from "lucide-react";
import { runFixtureReplay, runLiveReplay, type DataMode } from "./data/fixtures";
import type { CaseResult, SourceDocument } from "./lib/verifier";
import { FixtureWorkbench } from "./components/FixtureWorkbench";
import {
  InteractivePlayground,
  type PlaygroundSeed,
} from "./components/InteractivePlayground";

type ActiveTab = "workbench" | "playground";

export function App() {
  const liveBundle = useMemo(() => runLiveReplay(), []);
  const fixtureBundle = useMemo(() => runFixtureReplay(), []);

  const [dataMode, setDataMode] = useState<DataMode>("live");
  const [activeTab, setActiveTab] = useState<ActiveTab>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get("tab") === "playground" ? "playground" : "workbench";
  });
  const [selectedCaseId, setSelectedCaseId] = useState<string>("case-01-astral-emoji");
  const [playgroundSeed, setPlaygroundSeed] = useState<PlaygroundSeed | null>(null);

  const bundle = dataMode === "live" ? liveBundle : fixtureBundle;

  const handleDataModeChange = (nextMode: DataMode) => {
    setDataMode(nextMode);
    setActiveTab("workbench");
    if (nextMode === "fixture" && selectedCaseId === "case-01-astral-emoji") {
      setSelectedCaseId("case-05-wrong-clause-verbatim");
    } else if (nextMode === "live" && selectedCaseId === "case-05-wrong-clause-verbatim") {
      setSelectedCaseId("case-01-astral-emoji");
    }
  };

  const handleOpenInPlayground = (caseResult: CaseResult, source: SourceDocument) => {
    const span = caseResult.receipt.spans[0] ?? caseResult.expected_spans[0];
    setPlaygroundSeed({
      label: `${dataMode === "live" ? "Live osp-gen1" : "Fixture"}: ${caseResult.case_id}`,
      text: source.text,
      start: span ? span.start : 0,
      end: span ? span.end : 24,
    });
    setActiveTab("playground");
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Header Bar */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2.5 px-4 py-2.5">
          {/* Brand */}
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white shadow-xs">
              <ShieldCheck className="h-4.5 w-4.5 text-emerald-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-mono text-sm font-bold tracking-tight text-slate-950">
                  span-receipt
                </h1>
                <span className="hidden rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600 xl:inline">
                  Citation Highlight Verifier
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                Will a cited quote highlight the right words in your app—and fail when a model quotes the wrong clause?
              </p>
            </div>
          </div>

          {/* Center Controls: Dataset Segmented Toggle + Playground Button */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="tablist"
              aria-label="Run dataset source"
              className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs font-semibold"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "workbench" && dataMode === "live"}
                onClick={() => handleDataModeChange("live")}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 transition ${
                  activeTab === "workbench" && dataMode === "live"
                    ? "bg-white text-emerald-950 shadow-xs ring-1 ring-emerald-200"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    activeTab === "workbench" && dataMode === "live"
                      ? "bg-emerald-500"
                      : "bg-slate-400"
                  }`}
                />
                Live osp-gen1 (2026-12-09)
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "workbench" && dataMode === "fixture"}
                onClick={() => handleDataModeChange("fixture")}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 transition ${
                  activeTab === "workbench" && dataMode === "fixture"
                    ? "bg-white text-amber-950 shadow-xs ring-1 ring-amber-200"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    activeTab === "workbench" && dataMode === "fixture"
                      ? "bg-amber-500"
                      : "bg-slate-400"
                  }`}
                />
                Synthetic Fixture
              </button>
            </div>

            <button
              type="button"
              onClick={() =>
                setActiveTab(activeTab === "playground" ? "workbench" : "playground")
              }
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                activeTab === "playground"
                  ? "border-indigo-300 bg-indigo-50 text-indigo-900 shadow-2xs"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <FlaskConical className="h-3.5 w-3.5 text-indigo-600" />
              Playground
            </button>
          </div>

          {/* Honest Mode Badge */}
          <div className="flex items-center gap-2">
            {activeTab === "playground" ? (
              <div
                role="status"
                className="inline-flex items-center gap-2 rounded-full border border-indigo-300 bg-indigo-50 px-3 py-1 text-[11px] font-bold tracking-wide text-indigo-900 shadow-2xs"
              >
                <span className="h-2 w-2 rounded-full bg-indigo-600" />
                INTERACTIVE PLAYGROUND · LOCAL VERIFIER
              </div>
            ) : dataMode === "live" && liveBundle.liveSummary ? (
              <div
                role="status"
                className="inline-flex items-center gap-2 rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1 text-[11px] font-bold tracking-wide text-emerald-950 shadow-2xs"
              >
                <Radio className="h-3 w-3 text-emerald-600" />
                LIVE RUN · {liveBundle.liveSummary.model} · {liveBundle.liveSummary.run_date}
              </div>
            ) : (
              <div
                role="status"
                className="inline-flex items-center gap-2 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-[11px] font-bold tracking-wide text-amber-900 shadow-2xs"
              >
                <span className="h-2 w-2 rounded-full bg-amber-500" />
                SYNTHETIC FIXTURE REPLAY · LIVE NOT RUN
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-[1440px] px-4 py-3">
        {activeTab === "workbench" ? (
          <FixtureWorkbench
            bundle={bundle}
            liveReference={liveBundle}
            selectedCaseId={selectedCaseId}
            onSelectCase={setSelectedCaseId}
            onOpenInPlayground={handleOpenInPlayground}
          />
        ) : (
          <InteractivePlayground bundle={bundle} initialSeed={playgroundSeed} />
        )}
      </main>
    </div>
  );
}

export default App;
