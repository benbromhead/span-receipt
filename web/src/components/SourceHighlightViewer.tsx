import { useMemo, useState } from "react";
import { Check, Code2, Copy, Eye, Ruler } from "lucide-react";
import {
  buildCodePointTable,
  splitCodePoints,
  type CaseResult,
  type SourceDocument,
} from "../lib/verifier";

interface SourceHighlightViewerProps {
  source: SourceDocument;
  caseResult: CaseResult;
}

interface LineSegment {
  text: string;
  kind: "normal" | "cited-pass" | "cited-wrong" | "expected";
}

interface RenderedLine {
  lineNumber: number;
  startCp: number;
  endCp: number;
  hasCr: boolean;
  hasLf: boolean;
  segments: LineSegment[];
}

function buildRenderedLines(
  text: string,
  citedRanges: Array<[number, number]>,
  citedKind: "cited-pass" | "cited-wrong",
  expectedRange: [number, number] | null,
): RenderedLine[] {
  const cps = splitCodePoints(text);
  const lines: RenderedLine[] = [];
  let lineNum = 1;
  let lineStart = 0;

  const pushLine = (contentEnd: number, hasCr: boolean, hasLf: boolean) => {
    const segments: LineSegment[] = [];
    let currentKind: LineSegment["kind"] | null = null;
    let buffer = "";

    for (let i = lineStart; i < contentEnd; i++) {
      let kind: LineSegment["kind"] = "normal";
      if (citedRanges.some((r) => i >= r[0] && i < r[1])) {
        kind = citedKind;
      } else if (expectedRange && i >= expectedRange[0] && i < expectedRange[1]) {
        kind = "expected";
      }

      if (kind !== currentKind) {
        if (buffer.length > 0 && currentKind !== null) {
          segments.push({ text: buffer, kind: currentKind });
        }
        currentKind = kind;
        buffer = cps[i];
      } else {
        buffer += cps[i];
      }
    }
    if (buffer.length > 0 && currentKind !== null) {
      segments.push({ text: buffer, kind: currentKind });
    }

    lines.push({
      lineNumber: lineNum,
      startCp: lineStart,
      endCp: contentEnd,
      hasCr,
      hasLf,
      segments,
    });
    lineNum += 1;
  };

  let i = 0;
  while (i < cps.length) {
    if (cps[i] === "\r" && i + 1 < cps.length && cps[i + 1] === "\n") {
      pushLine(i, true, true);
      i += 2;
      lineStart = i;
    } else if (cps[i] === "\n") {
      pushLine(i, false, true);
      i += 1;
      lineStart = i;
    } else {
      i += 1;
    }
  }
  if (lineStart < cps.length) {
    pushLine(cps.length, false, false);
  }

  return lines;
}

export function SourceHighlightViewer({ source, caseResult }: SourceHighlightViewerProps) {
  const [subTab, setSubTab] = useState<"source" | "ruler" | "json">("source");
  const [copied, setCopied] = useState(false);

  const citedRanges = useMemo<Array<[number, number]>>(
    () =>
      caseResult.receipt.spans
        .filter((sp) => sp.valid_slice)
        .map((sp) => [sp.start, sp.end] as [number, number]),
    [caseResult.receipt.spans],
  );
  const citedRange: [number, number] | null = citedRanges[0] ?? null;
  const citedKind: "cited-pass" | "cited-wrong" =
    caseResult.outcome === "valid_slice_wrong_evidence" ? "cited-wrong" : "cited-pass";

  const expectedSpan = caseResult.expected_spans[0] ?? null;
  const expectedRange: [number, number] | null = expectedSpan
    ? [expectedSpan.start, expectedSpan.end]
    : null;

  const lines = useMemo(
    () => buildRenderedLines(source.text, citedRanges, citedKind, expectedRange),
    [source.text, citedRanges, citedKind, expectedRange],
  );

  const rulerWindow = useMemo(() => {
    const table = buildCodePointTable(source.text);
    const focusRange = citedRange ?? expectedRange ?? [0, Math.min(36, table.length)];
    const winStart = Math.max(0, focusRange[0] - 8);
    const winEnd = Math.min(table.length, focusRange[1] + 8);
    return table.slice(winStart, winEnd);
  }, [source.text, citedRange, expectedRange]);

  const jsonPayload = useMemo(
    () =>
      JSON.stringify(
        {
          case_id: caseResult.case_id,
          outcome: caseResult.outcome,
          case_passed: caseResult.case_passed,
          identity_valid: caseResult.identity_valid,
          valid_span: caseResult.valid_span,
          right_evidence: caseResult.right_evidence,
          right_abstention: caseResult.right_abstention,
          receipt: caseResult.receipt,
        },
        null,
        2,
      ),
    [caseResult],
  );

  const handleCopyJson = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(jsonPayload).catch(() => {});
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    }
  };

  return (
    <div className="flex flex-1 flex-col overflow-hidden rounded-lg border border-slate-200 bg-slate-50/70">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-1.5">
        <div className="flex items-center gap-2 text-[11px]">
          <span className="font-mono font-semibold text-slate-700">{source.name}</span>
          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
            {source.line_ending_mode}
          </span>
          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
            norm:{source.unicode_normalization}
          </span>
          {citedRange && (
            <span
              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                citedKind === "cited-wrong"
                  ? "bg-rose-100 text-rose-800"
                  : "bg-emerald-100 text-emerald-800"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  citedKind === "cited-wrong" ? "bg-rose-600" : "bg-emerald-600"
                }`}
              />
              {citedKind === "cited-wrong" ? "Real quote, wrong clause" : "Exact quote"}
            </span>
          )}
          {expectedRange &&
            (!citedRange ||
              citedRange[0] !== expectedRange[0] ||
              citedRange[1] !== expectedRange[1]) && (
              <span className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                Expected Target
              </span>
            )}
        </div>

        <div className="flex items-center gap-1">
          <div className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-medium">
            <button
              type="button"
              onClick={() => setSubTab("source")}
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 transition ${
                subTab === "source"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Eye className="h-3 w-3" />
              Source
            </button>
            <button
              type="button"
              onClick={() => setSubTab("ruler")}
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 transition ${
                subTab === "ruler"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Ruler className="h-3 w-3" />
              CP Ruler
            </button>
            <button
              type="button"
              onClick={() => setSubTab("json")}
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 transition ${
                subTab === "json"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Code2 className="h-3 w-3" />
              Receipt JSON
            </button>
          </div>
          {subTab === "json" && (
            <button
              type="button"
              onClick={handleCopyJson}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
              title="Copy Receipt JSON"
            >
              {copied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
              {copied ? "Copied" : "Copy"}
            </button>
          )}
        </div>
      </div>

      {/* Content */}
      {subTab === "source" && (
        <div className="thin-scroll flex-1 overflow-auto bg-white p-2.5 font-mono text-[11.5px] leading-[1.72]">
          {lines.map((line) => (
            <div key={line.lineNumber} className="flex items-baseline gap-2.5 px-1 hover:bg-slate-50">
              <span className="w-12 shrink-0 select-none text-right text-[10px] text-slate-400">
                L{line.lineNumber}·{line.startCp}
              </span>
              <span className="whitespace-pre-wrap break-words text-slate-800">
                {line.segments.map((seg, idx) => {
                  if (seg.kind === "cited-pass") {
                    return (
                      <mark
                        key={idx}
                        className="rounded-xs bg-emerald-100 px-0.5 font-semibold text-emerald-950 ring-1 ring-emerald-400/70"
                      >
                        {seg.text}
                      </mark>
                    );
                  }
                  if (seg.kind === "cited-wrong") {
                    return (
                      <mark
                        key={idx}
                        className="rounded-xs bg-rose-100 px-0.5 font-semibold text-rose-950 ring-1 ring-rose-500"
                      >
                        {seg.text}
                      </mark>
                    );
                  }
                  if (seg.kind === "expected") {
                    return (
                      <span
                        key={idx}
                        className="rounded-xs border-b-2 border-dashed border-emerald-600 bg-emerald-50/90 px-0.5 font-semibold text-emerald-900"
                      >
                        {seg.text}
                      </span>
                    );
                  }
                  return <span key={idx}>{seg.text}</span>;
                })}
                {line.hasCr && line.hasLf && (
                  <span className="ml-0.5 select-none rounded bg-amber-100 px-1 text-[9.5px] font-semibold text-amber-800">
                    ␍␊
                  </span>
                )}
              </span>
            </div>
          ))}
        </div>
      )}

      {subTab === "ruler" && (
        <div className="thin-scroll max-h-[156px] overflow-x-auto bg-white p-2.5">
          <div className="mb-1.5 flex items-center justify-between text-[10.5px] text-slate-500">
            <span>
              Monospace code-point window around{" "}
              <code className="font-semibold text-slate-700">
                [{citedRange ? `${citedRange[0]}:${citedRange[1]}` : expectedRange ? `${expectedRange[0]}:${expectedRange[1]}` : "0:36"}]
              </code>
            </span>
            <span className="font-mono text-[10px]">
              Rows: Glyph · CP · U16 · UTF8
            </span>
          </div>
          <div className="flex gap-1 pb-1">
            {rulerWindow.map((cell) => {
              const inCited = citedRange ? cell.cpIndex >= citedRange[0] && cell.cpIndex < citedRange[1] : false;
              const inExpected = expectedRange
                ? cell.cpIndex >= expectedRange[0] && cell.cpIndex < expectedRange[1]
                : false;

              let borderBg = "border-slate-200 bg-slate-50/80";
              if (inCited && citedKind === "cited-wrong") {
                borderBg = "border-rose-400 bg-rose-50";
              } else if (inCited) {
                borderBg = "border-emerald-400 bg-emerald-50";
              } else if (inExpected) {
                borderBg = "border-emerald-400 border-dashed bg-emerald-50/50";
              } else if (cell.isAstral) {
                borderBg = "border-violet-300 bg-violet-50";
              } else if (cell.isCombining) {
                borderBg = "border-amber-300 bg-amber-50";
              }

              return (
                <div
                  key={cell.cpIndex}
                  title={`${cell.codePointHex} | CP ${cell.cpIndex} | UTF-16 ${cell.utf16Index} (${cell.utf16Units}u) | UTF-8 ${cell.utf8ByteOffset} (${cell.utf8Bytes}B)`}
                  className={`flex min-w-[42px] shrink-0 flex-col items-center rounded border px-1 py-1 font-mono ${borderBg}`}
                >
                  <span className="text-sm leading-tight text-slate-900">{cell.displayChar}</span>
                  <span className="text-[9px] text-slate-500">{cell.codePointHex}</span>
                  <span className="mt-0.5 text-[9.5px] font-bold text-slate-800">{cell.cpIndex}</span>
                  <span className="text-[9px] text-rose-600">{cell.utf16Index}</span>
                  <span className="text-[9px] text-indigo-600">{cell.utf8ByteOffset}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {subTab === "json" && (
        <pre className="thin-scroll max-h-[156px] overflow-auto bg-slate-900 p-3 font-mono text-[11px] leading-relaxed text-slate-100">
          {jsonPayload}
        </pre>
      )}
    </div>
  );
}
