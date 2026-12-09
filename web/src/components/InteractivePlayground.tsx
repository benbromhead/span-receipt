import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Fingerprint,
  FlaskConical,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  XCircle,
} from "lucide-react";
import {
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
  type ChartOptions,
} from "chart.js";
import { Line } from "react-chartjs-2";
import {
  buildCodePointTable,
  evaluatePlaygroundSlice,
  formatLineRange,
  splitCodePoints,
  type CaseResult,
  type SourceDocument,
} from "../lib/verifier";
import { sha256Sync, sha256WebCrypto } from "../lib/sha256";
import {
  PLAYGROUND_PRESETS,
  friendlyCaseTitle,
  type FixtureReplayBundle,
} from "../data/fixtures";

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip, Legend);

export interface PlaygroundSeed {
  label: string;
  text: string;
  start: number;
  end: number;
}

interface InteractivePlaygroundProps {
  bundle: FixtureReplayBundle;
  initialSeed: PlaygroundSeed | null;
  onBackToResults: () => void;
}

export function InteractivePlayground({
  bundle,
  initialSeed,
  onBackToResults,
}: InteractivePlaygroundProps) {
  const defaultPreset = PLAYGROUND_PRESETS[0];

  const [text, setText] = useState<string>(initialSeed?.text ?? defaultPreset.text);
  const [start, setStart] = useState<number>(initialSeed?.start ?? defaultPreset.start);
  const [end, setEnd] = useState<number>(initialSeed?.end ?? defaultPreset.end);
  const [activeLabel, setActiveLabel] = useState<string>(
    initialSeed?.label ?? defaultPreset.name,
  );
  const [tamperSha, setTamperSha] = useState<boolean>(false);
  const [shaInfo, setShaInfo] = useState<{ hex: string; engine: "webcrypto" | "fallback" }>({
    hex: sha256Sync(initialSeed?.text ?? defaultPreset.text),
    engine: "fallback",
  });

  useEffect(() => {
    if (initialSeed) {
      setText(initialSeed.text);
      setStart(initialSeed.start);
      setEnd(initialSeed.end);
      setActiveLabel(initialSeed.label);
      setTamperSha(false);
    }
  }, [initialSeed]);

  useEffect(() => {
    let cancelled = false;
    sha256WebCrypto(text).then((res) => {
      if (!cancelled) setShaInfo(res);
    });
    return () => {
      cancelled = true;
    };
  }, [text]);

  const evalResult = useMemo(
    () => evaluatePlaygroundSlice(text, start, end),
    [text, start, end],
  );

  const codePointTable = useMemo(() => buildCodePointTable(text), [text]);

  const nfcDiffInfo = useMemo(() => {
    const nfc = text.normalize("NFC");
    const nfcCps = splitCodePoints(nfc);
    const shifted = nfc !== text;
    const nfcSlice = evalResult.boundsValid ? nfcCps.slice(start, end).join("") : "";
    return {
      shifted,
      deltaLength: evalResult.codePointCount - nfcCps.length,
      nfcSlice,
    };
  }, [text, start, end, evalResult.boundsValid, evalResult.codePointCount]);

  // Sample cumulative drift across the text for the live drift curve chart
  const driftCurveData = useMemo(() => {
    const total = codePointTable.length;
    const step = Math.max(1, Math.floor(total / 48));
    const sampled = codePointTable.filter((_, idx) => idx % step === 0 || idx === total - 1);

    return {
      labels: sampled.map((c) => `${c.cpIndex}`),
      datasets: [
        {
          label: "UTF-16 Drift (+units)",
          data: sampled.map((c) => c.utf16Index - c.cpIndex),
          borderColor: "#e11d48",
          backgroundColor: "rgba(225, 29, 72, 0.12)",
          fill: true,
          tension: 0.25,
          pointRadius: 1.5,
          borderWidth: 2,
        },
        {
          label: "UTF-8 Byte Drift (+bytes)",
          data: sampled.map((c) => c.utf8ByteOffset - c.cpIndex),
          borderColor: "#4f46e5",
          backgroundColor: "rgba(79, 70, 229, 0.1)",
          fill: true,
          tension: 0.25,
          pointRadius: 1.5,
          borderWidth: 2,
        },
      ],
    };
  }, [codePointTable]);

  const driftCurveOptions: ChartOptions<"line"> = useMemo(
    () => ({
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
            color: "#334155",
            font: { size: 11, weight: 500 },
          },
        },
      },
      scales: {
        x: {
          title: { display: true, text: "Code-Point Index", color: "#64748b", font: { size: 10 } },
          ticks: { color: "#64748b", font: { size: 10 }, maxTicksLimit: 10 },
          grid: { display: false },
        },
        y: {
          beginAtZero: true,
          title: { display: true, text: "Cumulative Drift (+)", color: "#64748b", font: { size: 10 } },
          ticks: { color: "#64748b", font: { size: 10 } },
          grid: { color: "#f1f5f9" },
        },
      },
    }),
    [],
  );

  const handleLoadFixtureCase = (c: CaseResult) => {
    const src: SourceDocument | undefined = bundle.sourcesById[c.source_id];
    if (!src) return;
    const span = c.receipt.spans[0] ?? c.expected_spans[0];
    setText(src.text);
    setStart(span ? span.start : 0);
    setEnd(span ? span.end : Math.min(20, splitCodePoints(src.text).length));
    setActiveLabel(friendlyCaseTitle(c.case_id, bundle.mode));
    setTamperSha(c.outcome === "identity_mismatch");
  };

  const handleTextChange = (nextText: string) => {
    setText(nextText);
    setActiveLabel("Custom Edited Text");
    const nextLen = splitCodePoints(nextText).length;
    if (nextLen === 0) {
      setStart(0);
      setEnd(0);
    } else {
      const clampedStart = Math.max(0, Math.min(start, nextLen - 1));
      const clampedEnd = Math.max(clampedStart + 1, Math.min(end, nextLen));
      setStart(clampedStart);
      setEnd(clampedEnd);
    }
  };

  const maxCp = evalResult.codePointCount;
  const claimedSha = tamperSha
    ? "0000000000000000000000000000000000000000000000000000000000000000"
    : shaInfo.hex;
  const shaMatches = claimedSha === shaInfo.hex;

  const rulerSlice = useMemo(() => {
    const winStart = Math.max(0, start - 6);
    const winEnd = Math.min(codePointTable.length, end + 6);
    return codePointTable.slice(winStart, winEnd);
  }, [codePointTable, start, end]);

  return (
    <div className="flex flex-col gap-3">
      {/* Clear Sandbox Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200/80 bg-indigo-50/45 px-4 py-3 shadow-2xs">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-900 text-white">
            <FlaskConical className="h-3.5 w-3.5" />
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
              Edit text or drag the start/end sliders to compare verified code-point highlighting against standard JavaScript <code className="font-mono">.slice()</code>.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onBackToResults}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Measured Results
        </button>
      </div>

      {/* Presets & Case Loader Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
            Presets:
          </span>
          {PLAYGROUND_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setText(preset.text);
                setStart(preset.start);
                setEnd(preset.end);
                setActiveLabel(preset.name);
                setTamperSha(false);
              }}
              className={`rounded-md border px-2 py-1 text-[11px] font-medium transition ${
                activeLabel === preset.name
                  ? "border-indigo-300 bg-indigo-50 text-indigo-800"
                  : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}
            >
              {preset.name}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <label className="text-[11px] font-medium text-slate-500" htmlFor="fixture-loader">
            Load test case:
          </label>
          <select
            id="fixture-loader"
            className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-800"
            value=""
            onChange={(e) => {
              const found = bundle.cases.find((c) => c.case_id === e.target.value);
              if (found) handleLoadFixtureCase(found);
            }}
          >
            <option value="" disabled>
              Select one of 8 cases…
            </option>
            {bundle.cases.map((c) => (
              <option key={c.case_id} value={c.case_id}>
                {friendlyCaseTitle(c.case_id, bundle.mode)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Split: Editor + Controls (left) & Live Comparisons (right) */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        {/* Left: Input Text + Offset Controls + WebCrypto SHA-256 */}
        <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-800">
              Test Your Own Tricky Text
            </h2>
            <span className="rounded bg-indigo-50 px-2 py-0.5 text-[10.5px] font-medium text-indigo-700">
              {activeLabel}
            </span>
          </div>

          <textarea
            value={text}
            onChange={(e) => handleTextChange(e.target.value)}
            rows={5}
            spellCheck={false}
            aria-label="Unicode source text"
            className="w-full rounded-lg border border-slate-300 bg-slate-50/70 p-2.5 font-mono text-xs leading-relaxed text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-100"
          />

          {/* Document Encoding Stats */}
          <div className="flex flex-wrap gap-1.5 font-mono text-[10.5px]">
            <span className="rounded bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-800 ring-1 ring-emerald-200">
              CP: {evalResult.codePointCount}
            </span>
            <span className="rounded bg-rose-50 px-2 py-0.5 font-semibold text-rose-800 ring-1 ring-rose-200">
              UTF-16: {evalResult.utf16UnitCount}
            </span>
            <span className="rounded bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-800 ring-1 ring-indigo-200">
              UTF-8: {evalResult.utf8ByteCount} B
            </span>
            <span className="rounded bg-violet-50 px-2 py-0.5 text-violet-800 ring-1 ring-violet-200">
              Astral: {evalResult.astralCount}
            </span>
            <span className="rounded bg-amber-50 px-2 py-0.5 text-amber-800 ring-1 ring-amber-200">
              Combining: {evalResult.combiningCount}
            </span>
            <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-700">
              EOL: {evalResult.hasCrlf ? "CRLF (\\r\\n)" : "LF (\\n)"}
            </span>
          </div>

          {/* Interactive Start / End Offset Controls */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-700">
                Selected Citation Range [start, end)
              </span>
              <span className="font-mono text-[11px] font-bold text-indigo-700">
                {formatLineRange(evalResult.lineRange)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between text-[11px]">
                  <label htmlFor="cp-start" className="font-medium text-slate-600">
                    start (CP)
                  </label>
                  <input
                    id="cp-start"
                    type="number"
                    min={0}
                    max={Math.max(0, maxCp - 1)}
                    value={start}
                    onChange={(e) => {
                      const val = Math.max(0, Math.min(Number(e.target.value) || 0, maxCp));
                      setStart(val);
                      if (end <= val && val < maxCp) setEnd(val + 1);
                    }}
                    className="w-16 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-right font-mono text-xs font-semibold"
                  />
                </div>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, maxCp - 1)}
                  value={Math.min(start, Math.max(0, maxCp - 1))}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setStart(val);
                    if (end <= val && val < maxCp) setEnd(val + 1);
                  }}
                  aria-label="Start code-point slider"
                  className="mt-1.5 w-full accent-indigo-600"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px]">
                  <label htmlFor="cp-end" className="font-medium text-slate-600">
                    end (CP)
                  </label>
                  <input
                    id="cp-end"
                    type="number"
                    min={0}
                    max={maxCp}
                    value={end}
                    onChange={(e) => {
                      const val = Math.max(0, Math.min(Number(e.target.value) || 0, maxCp));
                      setEnd(val);
                    }}
                    className="w-16 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-right font-mono text-xs font-semibold"
                  />
                </div>
                <input
                  type="range"
                  min={1}
                  max={Math.max(1, maxCp)}
                  value={Math.min(end, Math.max(1, maxCp))}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setEnd(val);
                    if (start >= val && val > 0) setStart(val - 1);
                  }}
                  aria-label="End code-point slider"
                  className="mt-1.5 w-full accent-indigo-600"
                />
              </div>
            </div>

            {!evalResult.boundsValid && (
              <div className="mt-2 flex items-center gap-1.5 rounded bg-rose-100 px-2 py-1 text-[11px] font-medium text-rose-800">
                <XCircle className="h-3.5 w-3.5 shrink-0" />
                Invalid half-open bounds: require 0 &le; start &lt; end &le; {maxCp}.
              </div>
            )}
          </div>

          {/* Live WebCrypto SHA-256 Digest Card */}
          <div
            className={`rounded-lg border p-2.5 ${
              shaMatches
                ? "border-emerald-200 bg-emerald-50/50"
                : "border-rose-400 bg-rose-50 ring-1 ring-rose-300"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-800">
                <Fingerprint className="h-3.5 w-3.5 text-indigo-600" />
                <span>
                  Live SHA-256 ({shaInfo.engine === "webcrypto" ? "WebCrypto API" : "Pure-TS Fallback"})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setTamperSha((prev) => !prev)}
                className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10.5px] font-semibold transition ${
                  tamperSha
                    ? "bg-rose-600 text-white"
                    : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {tamperSha ? <RotateCcw className="h-3 w-3" /> : <ShieldAlert className="h-3 w-3" />}
                {tamperSha ? "Restore Digest" : "Simulate Tamper"}
              </button>
            </div>
            <div className="mt-1.5 break-all font-mono text-[10.5px] text-slate-700">
              <span className="font-semibold text-slate-500">Actual:  </span>
              {shaInfo.hex}
            </div>
            {!shaMatches && (
              <div className="mt-1 break-all font-mono text-[10.5px] font-semibold text-rose-700">
                Claimed: {claimedSha} → REJECTED (source_digest_mismatch)
              </div>
            )}
          </div>
        </section>

        {/* Right: Side-by-Side Encoding Drift Results + Ruler + Live Drift Chart */}
        <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-800">
              What Gets Highlighted: Verified vs Naive JS vs UTF-8
            </h2>
            {nfcDiffInfo.shifted && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10.5px] font-semibold text-amber-900">
                <AlertTriangle className="h-3 w-3" />
                NFD detected: silent NFC would shrink by {nfcDiffInfo.deltaLength} CP &amp; shift slice to &ldquo;{nfcDiffInfo.nfcSlice}&rdquo;
              </span>
            )}
          </div>

          {/* 3 Encoding Comparison Cards */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {/* Code-Point */}
            <div className="rounded-lg border border-emerald-300 bg-emerald-50/40 p-2.5">
              <div className="flex items-center justify-between text-[10.5px] font-bold uppercase text-emerald-800">
                <span>1. Exact Highlight</span>
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              </div>
              <div className="mt-1 font-mono text-[10.5px] text-slate-500">
                Array.from(text).slice({start}, {end})
              </div>
              <div className="mt-1.5 min-h-[34px] break-all rounded border border-emerald-200 bg-white p-1.5 font-mono text-xs font-semibold text-slate-900">
                {evalResult.boundsValid ? evalResult.codePointSlice : "—"}
              </div>
              <div className="mt-1 font-mono text-[10px] text-emerald-700">
                {formatLineRange(evalResult.lineRange)} · Δ 0
              </div>
            </div>

            {/* Naive JS UTF-16 */}
            <div
              className={`rounded-lg border p-2.5 ${
                evalResult.naiveJsMatches
                  ? "border-slate-200 bg-slate-50"
                  : "border-rose-300 bg-rose-50/60"
              }`}
            >
              <div className="flex items-center justify-between text-[10.5px] font-bold uppercase text-rose-800">
                <span>2. Naive JS UTF-16</span>
                <span className="rounded bg-rose-100 px-1.5 py-0.5 font-mono text-[10px]">
                  {evalResult.utf16DriftStart > 0 ? `+${evalResult.utf16DriftStart} u16` : "Δ 0"}
                </span>
              </div>
              <div className="mt-1 font-mono text-[10.5px] text-slate-500">
                text.slice({start}, {end})
              </div>
              <div className="mt-1.5 min-h-[34px] break-all rounded border border-rose-200 bg-white p-1.5 font-mono text-xs font-semibold text-rose-950">
                {evalResult.boundsValid ? evalResult.naiveJsSlice : "—"}
              </div>
              <div className="mt-1 font-mono text-[10px] text-rose-700">
                {evalResult.naiveJsSplitSurrogate
                  ? "SURROGATE SPLIT (U+FFFD)!"
                  : evalResult.naiveJsMatches
                    ? "Matches (no astral prefix)"
                    : `MISMATCH · true U16 [${evalResult.utf16Start}:${evalResult.utf16End})`}
              </div>
            </div>

            {/* UTF-8 Bytes */}
            <div
              className={`rounded-lg border p-2.5 ${
                evalResult.naiveUtf8Matches
                  ? "border-slate-200 bg-slate-50"
                  : "border-indigo-300 bg-indigo-50/50"
              }`}
            >
              <div className="flex items-center justify-between text-[10.5px] font-bold uppercase text-indigo-800">
                <span>3. UTF-8 Byte Offsets</span>
                <span className="rounded bg-indigo-100 px-1.5 py-0.5 font-mono text-[10px]">
                  {evalResult.utf8DriftStart > 0 ? `+${evalResult.utf8DriftStart} B` : "Δ 0"}
                </span>
              </div>
              <div className="mt-1 font-mono text-[10.5px] text-slate-500">
                utf8Bytes.slice({start}, {end})
              </div>
              <div className="mt-1.5 min-h-[34px] break-all rounded border border-indigo-200 bg-white p-1.5 font-mono text-xs font-semibold text-indigo-950">
                {evalResult.boundsValid ? evalResult.naiveUtf8Slice : "—"}
              </div>
              <div className="mt-1 font-mono text-[10px] text-indigo-700">
                True bytes [{evalResult.utf8Start}:{evalResult.utf8End})
              </div>
            </div>
          </div>

          {/* Interactive Code-Point Ruler */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
            <div className="mb-1.5 flex items-center justify-between text-[10.5px] text-slate-600">
              <span className="font-semibold">
                Interactive Unicode Ruler (click cell to set start, Shift+click to set end)
              </span>
              <span className="font-mono text-[10px] text-slate-500">
                CP · <span className="text-rose-600">U16</span> · <span className="text-indigo-600">UTF8</span>
              </span>
            </div>
            <div className="thin-scroll flex gap-1 overflow-x-auto pb-1">
              {rulerSlice.map((cell) => {
                const inSlice = cell.cpIndex >= start && cell.cpIndex < end;
                let style = "border-slate-200 bg-white hover:border-indigo-300";
                if (inSlice) style = "border-emerald-500 bg-emerald-50 ring-1 ring-emerald-300";
                else if (cell.isAstral) style = "border-violet-300 bg-violet-50";
                else if (cell.isCombining) style = "border-amber-300 bg-amber-50";

                return (
                  <button
                    key={cell.cpIndex}
                    type="button"
                    onClick={(e) => {
                      if (e.shiftKey) {
                        const nextEnd = Math.max(start + 1, cell.cpIndex + 1);
                        setEnd(Math.min(nextEnd, maxCp));
                      } else {
                        setStart(cell.cpIndex);
                        if (end <= cell.cpIndex) {
                          setEnd(Math.min(cell.cpIndex + 1, maxCp));
                        }
                      }
                    }}
                    className={`flex min-w-[42px] shrink-0 flex-col items-center rounded border px-1 py-1 font-mono transition ${style}`}
                    title={`${cell.codePointHex} | CP ${cell.cpIndex} | U16 ${cell.utf16Index} | UTF8 ${cell.utf8ByteOffset}`}
                  >
                    <span className="text-sm leading-tight text-slate-900">{cell.displayChar}</span>
                    <span className="text-[8.5px] text-slate-500">{cell.codePointHex}</span>
                    <span className="text-[9.5px] font-bold text-slate-800">{cell.cpIndex}</span>
                    <span className="text-[9px] text-rose-600">{cell.utf16Index}</span>
                    <span className="text-[9px] text-indigo-600">{cell.utf8ByteOffset}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Document Cumulative Drift Chart */}
          <div className="flex flex-col rounded-lg border border-slate-200 bg-white p-2.5">
            <div className="mb-1 text-[11px] font-semibold text-slate-700">
              Highlight Drift Across Current Document
            </div>
            <div className="h-[155px] w-full">
              <Line data={driftCurveData} options={driftCurveOptions} />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
