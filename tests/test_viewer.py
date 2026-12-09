"""Unit tests for the HTTP-free static HTML inspector and JS slice parity."""

from __future__ import annotations

import json
import re
import shutil
import subprocess

import pytest

from demo.runner import run_unicode_audit
from demo.viewer import render_static_html


def test_static_html_is_offline_safe_and_never_uses_innerhtml() -> None:
    report = run_unicode_audit(mode="fixture")
    html = render_static_html(report)

    assert html.startswith("<!DOCTYPE html>")
    assert "SYNTHETIC FIXTURE REPLAY" in html
    assert "live not run" in html

    # No external HTTP/HTTPS assets or CDN dependencies
    assert "http://" not in html
    assert "https://" not in html

    # Source rendering strictly uses text nodes, never innerHTML
    assert "innerHTML" not in html
    assert "createTextNode" in html

    # Literal <script> inside doc-crlf-memo must not break out of JSON script block
    match = re.search(
        r'<script id="span-receipt-data" type="application/json">\s*(.*?)\s*</script>',
        html,
        flags=re.DOTALL,
    )
    assert match is not None
    raw_block = match.group(1)
    assert "</script>" not in raw_block
    parsed = json.loads(raw_block.replace("<\\/", "</"))
    assert parsed["fixture_id"] == "span-receipt-unicode-v1"
    assert len(parsed["cases"]) == 8


@pytest.mark.skipif(shutil.which("node") is None, reason="Node.js not installed in PATH")
def test_node_js_matches_python_codepoint_and_utf16_drift_predictions() -> None:
    """Verify real JS V8 engine matches Array.from slicing and fails naive text.slice."""
    report = run_unicode_audit(mode="fixture")
    js_script = r"""
const report = JSON.parse(require("fs").readFileSync(0, "utf8"));
const byId = Object.fromEntries(report.sources.map(s => [s.source_id, s.text]));
let checked = 0;
let naiveFailures = 0;
for (const c of report.cases) {
  if (c.valid_span !== true) continue;
  const text = byId[c.source_id];
  for (const sp of c.receipt.spans) {
    checked++;
    const cpSlice = Array.from(text).slice(sp.start, sp.end).join("");
    if (cpSlice !== sp.actual_slice) {
      throw new Error(`Array.from mismatch on ${c.case_id}: ${cpSlice} !== ${sp.actual_slice}`);
    }
    const naiveSlice = text.slice(sp.start, sp.end);
    if (naiveSlice !== sp.naive_js_slice) {
      throw new Error(`Naive UTF-16 simulation mismatch on ${c.case_id}: ${naiveSlice} !== ${sp.naive_js_slice}`);
    }
    if (naiveSlice !== sp.actual_slice) {
      naiveFailures++;
    }
  }
}
console.log(JSON.stringify({ checked, naiveFailures }));
"""
    proc = subprocess.run(
        ["node", "-e", js_script],
        input=json.dumps(report),
        text=True,
        capture_output=True,
        check=True,
    )
    out = json.loads(proc.stdout)
    assert out["checked"] == 5
    assert out["naiveFailures"] == 5
