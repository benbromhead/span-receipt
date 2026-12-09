"""HTTP-free static HTML inspector for span-receipt reports.

Security & rendering guarantees:
- Zero external network requests, fonts, CDNs, or servers (opens directly via file://).
- Source text and span quotes are rendered strictly via DOM Text nodes
  (`document.createTextNode` / `element.textContent`) and never via `innerHTML`.
- Embedded JSON escapes `</`, U+2028, and U+2029 to prevent `<script>` breakout.
"""

from __future__ import annotations

import json
from typing import Any


def _safe_json_for_script_tag(payload: dict[str, Any]) -> str:
    raw = json.dumps(payload, indent=2, ensure_ascii=False)
    return (
        raw.replace("</", "<\\/")
        .replace("<!--", "<\\!--")
        .replace("\u2028", "\\u2028")
        .replace("\u2029", "\\u2029")
    )


def render_static_html(report: dict[str, Any]) -> str:
    """Render a self-contained static HTML inspector for a span-receipt report."""
    embedded_json = _safe_json_for_script_tag(report)
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>span-receipt — Falsifiable Citation Inspector</title>
<style>
  :root {{
    --bg: #f8fafc;
    --panel: #ffffff;
    --border: #cbd5e1;
    --text: #0f172a;
    --muted: #475569;
    --ok-bg: #dcfce7;
    --ok-border: #16a34a;
    --ok-text: #14532d;
    --fail-bg: #fee2e2;
    --fail-border: #dc2626;
    --fail-text: #7f1d1d;
    --warn-bg: #fef3c7;
    --warn-border: #d97706;
    --warn-text: #78350f;
    --neutral-bg: #e2e8f0;
    --neutral-border: #64748b;
    --neutral-text: #1e293b;
    --hl-cp: #bbf7d0;
    --hl-js: #fecaca;
    --hl-exp: #dbeafe;
  }}
  * {{ box-sizing: border-box; }}
  body {{
    margin: 0;
    font-family: ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
    background: var(--bg);
    color: var(--text);
    line-height: 1.45;
  }}
  header {{
    background: #0f172a;
    color: #f8fafc;
    padding: 14px 20px;
    border-bottom: 3px solid #334155;
  }}
  header h1 {{
    margin: 0 0 4px 0;
    font-size: 1.2rem;
    letter-spacing: 0.01em;
  }}
  .banner {{
    display: inline-block;
    margin-top: 6px;
    padding: 3px 9px;
    border-radius: 4px;
    font-size: 0.82rem;
    font-weight: 700;
    background: var(--warn-bg);
    color: var(--warn-text);
    border: 1px solid var(--warn-border);
  }}
  .banner.live {{
    background: #dbeafe;
    color: #1e3a8a;
    border-color: #2563eb;
  }}
  .summary-strip {{
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    padding: 12px 20px;
    background: var(--panel);
    border-bottom: 1px solid var(--border);
    font-size: 0.86rem;
  }}
  .metric-pill {{
    padding: 4px 10px;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--bg);
  }}
  .layout {{
    display: grid;
    grid-template-columns: 310px 1fr;
    min-height: calc(100vh - 135px);
  }}
  @media (max-width: 860px) {{
    .layout {{ grid-template-columns: 1fr; }}
  }}
  nav.case-list {{
    border-right: 1px solid var(--border);
    background: var(--panel);
    padding: 12px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }}
  .case-btn {{
    text-align: left;
    padding: 10px;
    border-radius: 6px;
    border: 1px solid var(--border);
    background: var(--bg);
    cursor: pointer;
    color: var(--text);
  }}
  .case-btn.active {{
    border-color: #0f172a;
    box-shadow: 0 0 0 2px #0f172a22;
    background: #ffffff;
  }}
  .case-btn .cid {{
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 0.78rem;
    color: var(--muted);
  }}
  .case-btn .ctitle {{
    font-weight: 600;
    font-size: 0.88rem;
    margin: 2px 0 4px 0;
  }}
  .badge {{
    display: inline-block;
    font-size: 0.72rem;
    font-weight: 700;
    padding: 2px 6px;
    border-radius: 4px;
    border: 1px solid transparent;
  }}
  .badge.ok {{ background: var(--ok-bg); color: var(--ok-text); border-color: var(--ok-border); }}
  .badge.fail {{ background: var(--fail-bg); color: var(--fail-text); border-color: var(--fail-border); }}
  .badge.neutral {{ background: var(--neutral-bg); color: var(--neutral-text); border-color: var(--neutral-border); }}
  main {{
    padding: 18px 22px;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }}
  .card {{
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 14px 16px;
  }}
  .card h2 {{
    margin: 0 0 8px 0;
    font-size: 1rem;
  }}
  .verdict-grid {{
    display: grid;
    gap: 8px;
  }}
  .verdict-row {{
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    padding: 10px 12px;
    border-radius: 6px;
    border: 1px solid var(--border);
    font-size: 0.9rem;
  }}
  .verdict-row.ok {{ background: var(--ok-bg); border-color: var(--ok-border); color: var(--ok-text); }}
  .verdict-row.fail {{ background: var(--fail-bg); border-color: var(--fail-border); color: var(--fail-text); }}
  .verdict-row.neutral {{ background: var(--neutral-bg); border-color: var(--neutral-border); color: var(--neutral-text); }}
  .controls {{
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }}
  .toggle-btn {{
    padding: 6px 11px;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--bg);
    color: var(--text);
    cursor: pointer;
    font-size: 0.85rem;
    font-weight: 600;
  }}
  .toggle-btn.active {{
    background: #0f172a;
    color: #ffffff;
    border-color: #0f172a;
  }}
  .source-box {{
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 0.86rem;
    white-space: pre-wrap;
    word-break: break-word;
    background: #f1f5f9;
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 12px;
    line-height: 1.55;
  }}
  mark.cp {{
    background: var(--hl-cp);
    color: #052e16;
    padding: 1px 2px;
    border-radius: 3px;
    border: 1px solid #16a34a;
  }}
  mark.js-wrong {{
    background: var(--hl-js);
    color: #7f1d1d;
    padding: 1px 2px;
    border-radius: 3px;
    border: 1px solid #dc2626;
  }}
  mark.expected {{
    background: var(--hl-exp);
    color: #1e3a8a;
    padding: 1px 2px;
    border-radius: 3px;
    border: 1px dashed #2563eb;
  }}
  .compare-grid {{
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
  }}
  @media (max-width: 980px) {{
    .compare-grid {{ grid-template-columns: 1fr; }}
  }}
  .mono {{
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 0.83rem;
  }}
  .kv-table {{
    width: 100%;
    border-collapse: collapse;
    font-size: 0.85rem;
  }}
  .kv-table th, .kv-table td {{
    text-align: left;
    padding: 6px 8px;
    border-bottom: 1px solid var(--border);
    vertical-align: top;
  }}
  .kv-table th {{
    width: 210px;
    color: var(--muted);
    font-weight: 600;
  }}
  pre.json-dump {{
    margin: 0;
    max-height: 440px;
    overflow: auto;
    background: #0f172a;
    color: #e2e8f0;
    padding: 12px;
    border-radius: 6px;
    font-size: 0.8rem;
  }}
</style>
</head>
<body>
<header>
  <h1>span-receipt — Falsifiable Unicode Span Inspector</h1>
  <div id="run-banner" class="banner"></div>
</header>

<section id="summary-strip" class="summary-strip"></section>

<div class="layout">
  <nav id="case-list" class="case-list" aria-label="Evaluation Cases"></nav>
  <main id="detail-root"></main>
</div>

<script id="span-receipt-data" type="application/json">
{embedded_json}
</script>
<script>
(function () {{
  "use strict";

  const report = JSON.parse(document.getElementById("span-receipt-data").textContent);
  const sourcesById = Object.create(null);
  for (const src of report.sources || []) {{
    sourcesById[src.source_id] = src;
  }}

  let selectedIndex = 0;
  let viewMode = "highlight";   // "highlight" | "raw"
  let indexMode = "compare";    // "codepoint" | "naive_js" | "compare"

  function el(tag, className, text) {{
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }}

  function clearNode(node) {{
    while (node.firstChild) {{
      node.removeChild(node.firstChild);
    }}
  }}

  // Code-point-aware slicing: matches Python str[start:end] exactly.
  function sliceByCodePoints(text, start, end) {{
    const cps = Array.from(text);
    return {{
      before: cps.slice(0, start).join(""),
      match: cps.slice(start, end).join(""),
      after: cps.slice(end).join(""),
    }};
  }}

  // Naive JS UTF-16 code-unit slicing: breaks after any astral character (surrogate pair).
  function sliceByNaiveUtf16(text, start, end) {{
    return {{
      before: text.slice(0, start),
      match: text.slice(start, end),
      after: text.slice(end),
    }};
  }}

  function appendHighlightedText(container, parts, markClass) {{
    container.appendChild(document.createTextNode(parts.before));
    const mark = el("mark", markClass, parts.match);
    container.appendChild(mark);
    container.appendChild(document.createTextNode(parts.after));
  }}

  function renderBannerAndSummary() {{
    const banner = document.getElementById("run-banner");
    if (report.live_run) {{
      banner.className = "banner live";
      banner.textContent = "LIVE RUN — model: " + (report.model || "unknown") + " (" + report.generated_at + ")";
    }} else {{
      banner.className = "banner";
      banner.textContent = "SYNTHETIC FIXTURE REPLAY — live not run (offline deterministic fixture)";
    }}

    const s = report.summary;
    const strip = document.getElementById("summary-strip");
    clearNode(strip);
    const pills = [
      "Cases passed: " + s.overall_passed_count + "/" + s.total_cases,
      "Valid slices (cited): " + s.valid_slice_count + "/" + s.cited_cases,
      "Valid slice, WRONG evidence: " + s.valid_slice_wrong_evidence_count,
      "Identity mismatches rejected: " + s.identity_mismatch_count,
      "Answerable recall: " + s.answerable_correct_count + "/" + s.answerable_cases,
      "Abstention accuracy: " + s.unanswerable_correct_abstention_count + "/" + s.unanswerable_cases,
      "Naive JS UTF-16 failures: " + s.naive_js_utf16_failure_count + "/" + s.valid_spans_checked,
    ];
    for (const p of pills) {{
      strip.appendChild(el("div", "metric-pill", p));
    }}
  }}

  function outcomeBadgeSpec(c) {{
    if (c.case_passed) {{
      return {{ cls: "ok", label: "PASS · " + c.outcome }};
    }}
    return {{ cls: "fail", label: "FAIL · " + c.outcome }};
  }}

  function renderCaseList() {{
    const nav = document.getElementById("case-list");
    clearNode(nav);
    report.cases.forEach((c, idx) => {{
      const btn = el("button", "case-btn" + (idx === selectedIndex ? " active" : ""));
      btn.type = "button";
      btn.addEventListener("click", () => {{
        selectedIndex = idx;
        renderCaseList();
        renderDetail();
      }});
      btn.appendChild(el("div", "cid", c.case_id));
      btn.appendChild(el("div", "ctitle", c.title));
      const spec = outcomeBadgeSpec(c);
      btn.appendChild(el("span", "badge " + spec.cls, spec.label));
      nav.appendChild(btn);
    }});
  }}

  function makeVerdictRow(label, statusClass, detailText) {{
    const row = el("div", "verdict-row " + statusClass);
    const left = el("strong", null, label);
    const right = el("span", null, detailText);
    row.appendChild(left);
    row.appendChild(right);
    return row;
  }}

  function renderDetail() {{
    const root = document.getElementById("detail-root");
    clearNode(root);
    const c = report.cases[selectedIndex];
    const src = sourcesById[c.source_id];
    const receipt = c.receipt;

    // 1. Header & Question
    const headerCard = el("section", "card");
    headerCard.appendChild(el("h2", null, c.case_id + " — " + c.title));
    const qTable = el("table", "kv-table");
    const rows = [
      ["Question", c.question],
      ["Source", c.source_id + (src ? " (" + src.name + ", v" + src.version + ", " + src.line_ending_mode + ", normalization=" + src.unicode_normalization + ")" : "")],
      ["Expected outcome", c.expected_outcome],
      ["Rubric note", c.label_notes],
    ];
    for (const [k, v] of rows) {{
      const tr = el("tr");
      tr.appendChild(el("th", null, k));
      tr.appendChild(el("td", null, v));
      qTable.appendChild(tr);
    }}
    headerCard.appendChild(qTable);
    root.appendChild(headerCard);

    // 2. Separate Verdict Rows (Identity vs Slice Validity vs Evidence/Abstention)
    const verdictCard = el("section", "card");
    verdictCard.appendChild(el("h2", null, "Separate Verification Verdicts"));
    const vGrid = el("div", "verdict-grid");

    // Row 1: Identity
    if (c.identity_valid) {{
      vGrid.appendChild(
        makeVerdictRow(
          "1. Source Identity & SHA-256 Digest",
          "ok",
          "PASS — source_id and text_sha256 match (" + receipt.claimed_sha256.slice(0, 12) + "…)"
        )
      );
    }} else {{
      vGrid.appendChild(
        makeVerdictRow(
          "1. Source Identity & SHA-256 Digest",
          "fail",
          "REJECTED (" + (c.identity_error || "mismatch") + ") — claimed " + receipt.claimed_sha256.slice(0, 12) + "… vs actual " + (receipt.actual_sha256 ? receipt.actual_sha256.slice(0, 12) + "…" : "missing")
        )
      );
    }}

    // Row 2: Slice Validity
    if (c.valid_span === true) {{
      vGrid.appendChild(
        makeVerdictRow(
          "2. Structural Slice Validity (code-point offsets)",
          "ok",
          "PASS — 0 <= start < end <= len(text) and text[start:end] == span.text"
        )
      );
    }} else if (c.valid_span === null) {{
      vGrid.appendChild(
        makeVerdictRow(
          "2. Structural Slice Validity (code-point offsets)",
          "neutral",
          "N/A — receipt abstained with 0 spans (status=" + receipt.status + ")"
        )
      );
    }} else {{
      vGrid.appendChild(
        makeVerdictRow(
          "2. Structural Slice Validity (code-point offsets)",
          "fail",
          "FAIL — span offsets rejected (" + (c.identity_error || (receipt.spans[0] && receipt.spans[0].error) || "invalid") + ")"
        )
      );
    }}

    // Row 3: Answer / Evidence Correctness (explicitly separate red row when valid slice fails scoring!)
    if (c.outcome === "valid_slice_wrong_evidence") {{
      vGrid.appendChild(
        makeVerdictRow(
          "3. Evidence / Answer Correctness",
          "fail",
          "FAIL (VALID SLICE, WRONG EVIDENCE) — verbatim substring exists in source, but quotes the wrong clause!"
        )
      );
    }} else if (c.outcome === "correct_citation") {{
      vGrid.appendChild(
        makeVerdictRow(
          "3. Evidence / Answer Correctness",
          "ok",
          "PASS — verified span answers the question from the right clause"
        )
      );
    }} else if (c.outcome === "correct_abstention") {{
      vGrid.appendChild(
        makeVerdictRow(
          "3. Abstention Correctness",
          "ok",
          "PASS — unanswerable question abstained cleanly without fabricating a citation"
        )
      );
    }} else if (c.outcome === "missed_answer") {{
      vGrid.appendChild(
        makeVerdictRow(
          "3. Evidence / Recall Correctness",
          "fail",
          "FAIL (FALSE ABSTENTION) — answer is present in source; abstaining loses recall"
        )
      );
    }} else {{
      vGrid.appendChild(
        makeVerdictRow(
          "3. Evidence / Answer Correctness",
          "fail",
          "FAIL — outcome=" + c.outcome
        )
      );
    }}

    verdictCard.appendChild(vGrid);
    root.appendChild(verdictCard);

    // 3. Interactive Controls
    const ctrlCard = el("section", "card");
    const ctrls = el("div", "controls");

    const btnHighlight = el("button", "toggle-btn" + (viewMode === "highlight" ? " active" : ""), "Highlighted Source");
    btnHighlight.type = "button";
    btnHighlight.addEventListener("click", () => {{ viewMode = "highlight"; renderDetail(); }});

    const btnRaw = el("button", "toggle-btn" + (viewMode === "raw" ? " active" : ""), "Raw Offsets & Receipt JSON");
    btnRaw.type = "button";
    btnRaw.addEventListener("click", () => {{ viewMode = "raw"; renderDetail(); }});

    ctrls.appendChild(btnHighlight);
    ctrls.appendChild(btnRaw);

    if (viewMode === "highlight") {{
      ctrls.appendChild(el("span", "mono", " | Indexer: "));
      for (const [key, label] of [
        ["compare", "Side-by-side (Code-point vs Naive JS UTF-16)"],
        ["codepoint", "Code-point only (Python / Array.from)"],
        ["naive_js", "Naive JS UTF-16 only (String.slice)"],
      ]) {{
        const b = el("button", "toggle-btn" + (indexMode === key ? " active" : ""), label);
        b.type = "button";
        b.addEventListener("click", () => {{ indexMode = key; renderDetail(); }});
        ctrls.appendChild(b);
      }}
    }}

    ctrlCard.appendChild(ctrls);
    root.appendChild(ctrlCard);

    // 4. Main Content Panel (Highlighted vs Raw JSON)
    const viewCard = el("section", "card");
    if (viewMode === "raw") {{
      viewCard.appendChild(el("h2", null, "Raw Offsets & Full Receipt JSON"));
      const pre = el("pre", "json-dump", JSON.stringify(c, null, 2));
      viewCard.appendChild(pre);
    }} else {{
      viewCard.appendChild(el("h2", null, "Source Text Inspection (rendered strictly as text)"));
      const firstSpan = receipt.spans && receipt.spans.length > 0 ? receipt.spans[0] : null;
      if (!src) {{
        viewCard.appendChild(el("p", null, "Source document unavailable."));
      }} else if (!firstSpan || !c.identity_valid || !firstSpan.bounds_valid) {{
        const note = !c.identity_valid
          ? "Highlight suppressed: receipt failed source identity verification (" + c.identity_error + ")."
          : (c.abstained ? "No span highlighted: receipt abstained." : "No valid span offsets to highlight.");
        viewCard.appendChild(el("p", null, note));
        const box = el("div", "source-box");
        box.appendChild(document.createTextNode(src.text));
        viewCard.appendChild(box);
      }} else {{
        const start = firstSpan.start;
        const end = firstSpan.end;
        const cpParts = sliceByCodePoints(src.text, start, end);
        const jsParts = sliceByNaiveUtf16(src.text, start, end);
        const jsMatches = jsParts.match === firstSpan.claimed_text;

        const metaTable = el("table", "kv-table");
        const lr = firstSpan.line_range;
        const lineStr = lr ? ("L" + lr.start_line + ":C" + lr.start_col + " – L" + lr.end_line + ":C" + lr.end_col) : "n/a";
        const metaRows = [
          ["Code-point offsets [start, end)", "[" + start + ", " + end + ")  |  Line range: " + lineStr],
          ["True UTF-16 offsets [u16_s, u16_e)", "[" + firstSpan.utf16_start + ", " + firstSpan.utf16_end + ")  |  Drift at start: +" + firstSpan.utf16_drift_start + " UTF-16 unit(s)"],
          ["Code-point slice (Array.from)", JSON.stringify(cpParts.match) + "  (matches Python: " + (cpParts.match === firstSpan.actual_slice) + ")"],
          ["Naive JS text.slice(start, end)", JSON.stringify(jsParts.match) + "  (matches expected quote: " + jsMatches + ")"],
        ];
        for (const [k, v] of metaRows) {{
          const tr = el("tr");
          tr.appendChild(el("th", null, k));
          tr.appendChild(el("td", "mono", v));
          metaTable.appendChild(tr);
        }}
        viewCard.appendChild(metaTable);

        if (indexMode === "compare") {{
          const grid = el("div", "compare-grid");
          const leftPane = el("div");
          leftPane.appendChild(el("h3", null, "Code-point-aware highlight (Array.from)"));
          const cpBox = el("div", "source-box");
          appendHighlightedText(cpBox, cpParts, "cp");
          leftPane.appendChild(cpBox);

          const rightPane = el("div");
          rightPane.appendChild(el("h3", null, "Naive JS UTF-16 highlight (text.slice)"));
          const jsBox = el("div", "source-box");
          appendHighlightedText(jsBox, jsParts, jsMatches ? "cp" : "js-wrong");
          rightPane.appendChild(jsBox);

          grid.appendChild(leftPane);
          grid.appendChild(rightPane);
          viewCard.appendChild(grid);
        }} else if (indexMode === "codepoint") {{
          const cpBox = el("div", "source-box");
          appendHighlightedText(cpBox, cpParts, "cp");
          viewCard.appendChild(cpBox);
        }} else {{
          const jsBox = el("div", "source-box");
          appendHighlightedText(jsBox, jsParts, jsMatches ? "cp" : "js-wrong");
          viewCard.appendChild(jsBox);
        }}
      }}

      // Also display expected span location when case failed on evidence or missed answer
      if (src && c.expected_spans && c.expected_spans.length > 0 && !c.case_passed) {{
        const exp = c.expected_spans[0];
        viewCard.appendChild(el("h3", null, "Expected Evidence Location (from separate labels.json)"));
        const expBox = el("div", "source-box");
        const expParts = sliceByCodePoints(src.text, exp.start, exp.end);
        appendHighlightedText(expBox, expParts, "expected");
        viewCard.appendChild(expBox);
      }}
    }}

    root.appendChild(viewCard);
  }}

  renderBannerAndSummary();
  renderCaseList();
  renderDetail();
}})();
</script>
</body>
</html>
"""
