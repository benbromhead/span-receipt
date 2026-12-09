import { useMemo, useState } from "react";
import { FlaskConical, Layers, ShieldCheck } from "lucide-react";
import { runFixtureReplay } from "./data/fixtures";
import type { CaseResult, SourceDocument } from "./lib/verifier";
import { FixtureWorkbench } from "./components/FixtureWorkbench";
import {
  InteractivePlayground,
  type PlaygroundSeed,
} from "./components/InteractivePlayground";

type ActiveTab = "fixture" | "playground";

export function App() {
  const bundle = useMemo(() => runFixtureReplay(), []);
  const [activeTab, setActiveTab] = useState<ActiveTab>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get("tab") === "playground" ? "playground" : "fixture";
  });
  const [selectedCaseId, setSelectedCaseId] = useState<string>(
    "case-05-wrong-clause-verbatim",
  );
  const [playgroundSeed, setPlaygroundSeed] = useState<PlaygroundSeed | null>(null);

  const handleOpenInPlayground = (caseResult: CaseResult, source: SourceDocument) => {
    const span = caseResult.receipt.spans[0] ?? caseResult.expected_spans[0];
    setPlaygroundSeed({
      label: `Fixture: ${caseResult.case_id}`,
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
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-2.5">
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
                <span className="hidden rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600 sm:inline">
                  v0.1 · Pure-TS Unicode Verifier
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                Code-point citation verification · 3-axis verdict · UTF-16 &amp; UTF-8 offset drift
              </p>
            </div>
          </div>

          {/* Center Mode Switcher */}
          <nav
            aria-label="Workbench mode"
            className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs font-semibold"
          >
            <button
              type="button"
              onClick={() => setActiveTab("fixture")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 transition ${
                activeTab === "fixture"
                  ? "bg-white text-slate-950 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Layers className="h-3.5 w-3.5 text-indigo-600" />
              Fixture Workbench (8 Cases)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("playground")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 transition ${
                activeTab === "playground"
                  ? "bg-white text-slate-950 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <FlaskConical className="h-3.5 w-3.5 text-emerald-600" />
              Interactive Playground
            </button>
          </nav>

          {/* Honest Mode Badge */}
          <div className="flex items-center gap-2">
            {activeTab === "fixture" ? (
              <div className="inline-flex items-center gap-2 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-[11px] font-bold tracking-wide text-amber-900 shadow-2xs">
                <span className="h-2 w-2 rounded-full bg-amber-500" />
                SYNTHETIC FIXTURE REPLAY · LIVE NOT RUN
              </div>
            ) : (
              <div className="inline-flex items-center gap-2 rounded-full border border-indigo-300 bg-indigo-50 px-3 py-1 text-[11px] font-bold tracking-wide text-indigo-900 shadow-2xs">
                <span className="h-2 w-2 rounded-full bg-indigo-600" />
                INTERACTIVE PLAYGROUND · LOCAL VERIFIER
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-[1440px] px-4 py-3">
        {activeTab === "fixture" ? (
          <FixtureWorkbench
            bundle={bundle}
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
