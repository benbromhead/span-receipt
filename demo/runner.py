"""Fixture loader, runner, terminal formatter, and artifact writer."""

from __future__ import annotations

from datetime import datetime, timezone
import json
from pathlib import Path
from typing import Any

from demo import __version__
from demo.live import DEFAULT_EFFORT, DEFAULT_MAX_CALLS, DEFAULT_MODEL, extract_live, resolve_live_config
from demo.receipt import SourceDocument, verify_receipt
from demo.scoring import CaseResult, score_case, summarize_results
from demo.viewer import render_static_html


def default_fixtures_dir() -> Path:
    pkg_adjacent = Path(__file__).resolve().parent.parent / "fixtures"
    if pkg_adjacent.is_dir():
        return pkg_adjacent
    cwd_fixtures = Path.cwd() / "fixtures"
    if cwd_fixtures.is_dir():
        return cwd_fixtures
    return pkg_adjacent


def load_fixtures(
    fixtures_dir: Path | None = None,
) -> tuple[dict[str, SourceDocument], list[dict[str, Any]], dict[str, dict[str, Any]], dict[str, Any]]:
    """Load sources, separated inputs, separated labels, and synthetic fixture receipts."""
    root = fixtures_dir or default_fixtures_dir()
    sources_raw = json.loads((root / "sources.json").read_text(encoding="utf-8"))
    inputs_raw = json.loads((root / "inputs.json").read_text(encoding="utf-8"))
    labels_raw = json.loads((root / "labels.json").read_text(encoding="utf-8"))
    receipts_raw = json.loads((root / "synthetic_receipts.json").read_text(encoding="utf-8"))

    sources_by_id: dict[str, SourceDocument] = {}
    for item in sources_raw["sources"]:
        doc = SourceDocument(
            source_id=item["source_id"],
            name=item["name"],
            version=item["version"],
            line_ending_mode=item["line_ending_mode"],
            unicode_normalization=item["unicode_normalization"],
            text=item["text"],
            text_sha256=item["text_sha256"],
        )
        if not doc.verify_self_digest():
            raise ValueError(f"Fixture integrity error: {doc.source_id} SHA-256 mismatch")
        sources_by_id[doc.source_id] = doc

    return sources_by_id, list(inputs_raw["cases"]), dict(labels_raw["labels"]), receipts_raw


def run_unicode_audit(
    *,
    mode: str = "fixture",
    fixtures_dir: Path | None = None,
    model: str = DEFAULT_MODEL,
    effort: str = DEFAULT_EFFORT,
    max_calls: int = DEFAULT_MAX_CALLS,
    api_base: str | None = None,
) -> dict[str, Any]:
    """Execute the Unicode span-receipt evaluation in offline fixture or explicit live mode."""
    if mode not in {"fixture", "live"}:
        raise ValueError(f"Unsupported mode: {mode!r} (expected 'fixture' or 'live')")

    sources_by_id, cases, labels_by_id, synthetic_bundle = load_fixtures(fixtures_dir)
    results: list[CaseResult] = []

    if mode == "fixture":
        receipts_map = synthetic_bundle["receipts"]
        for case in cases:
            cid = case["case_id"]
            label = labels_by_id[cid]
            receipt = receipts_map[cid]
            verification = verify_receipt(
                receipt,
                sources_by_id,
                expected_source_id=case["source_id"],
            )
            results.append(
                score_case(
                    case,
                    label,
                    verification,
                    arm="codepoint-verifier",
                    mode="fixture",
                    model=None,
                    version=__version__,
                )
            )
        report_label = "SYNTHETIC FIXTURE REPLAY (live not run)"
        live_run = False
        used_model: str | None = None
    else:
        api_key, resolved_base = resolve_live_config(
            num_requests=len(cases),
            max_calls=max_calls,
            api_base=api_base,
        )
        for case in cases:
            cid = case["case_id"]
            label = labels_by_id[cid]
            source = sources_by_id[case["source_id"]]
            live_resp = extract_live(
                api_key=api_key,
                api_base=resolved_base,
                source=source,
                question=case["question"],
                model=model,
                effort=effort,
            )
            verification = verify_receipt(
                live_resp.receipt,
                sources_by_id,
                expected_source_id=case["source_id"],
            )
            results.append(
                score_case(
                    case,
                    label,
                    verification,
                    arm="lanius-live",
                    mode="live",
                    model=live_resp.model,
                    version=__version__,
                    end_to_end_ms=live_resp.end_to_end_ms,
                    provider_latency_ms=live_resp.provider_latency_ms,
                    tool_calls=1,
                    input_uncached_tokens=live_resp.input_uncached_tokens,
                    measured_cost=live_resp.measured_cost_usd,
                    request_id=live_resp.request_id,
                    error=live_resp.error,
                )
            )
        report_label = f"LIVE RUN (Lanius {model})"
        live_run = True
        used_model = model

    summary = summarize_results(results)
    generated_at = (
        "deterministic-fixture"
        if mode == "fixture"
        else datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    )

    return {
        "schema_version": "1.0",
        "fixture_id": "span-receipt-unicode-v1",
        "suite": "unicode",
        "mode": mode,
        "live_run": live_run,
        "label": report_label,
        "model": used_model,
        "tool_version": __version__,
        "generated_at": generated_at,
        "summary": summary,
        "sources": [
            {
                "source_id": doc.source_id,
                "name": doc.name,
                "version": doc.version,
                "line_ending_mode": doc.line_ending_mode,
                "unicode_normalization": doc.unicode_normalization,
                "text_sha256": doc.text_sha256,
                "codepoint_length": len(doc.text),
                "utf16_unit_length": len(doc.text.encode("utf-16-le")) // 2,
                "text": doc.text,
            }
            for doc in sources_by_id.values()
        ],
        "cases": [r.to_dict() for r in results],
    }


def _yn(val: bool | None) -> str:
    if val is True:
        return "YES"
    if val is False:
        return "NO"
    return "n/a"


def format_terminal_report(report: dict[str, Any]) -> str:
    """Format a crisp, auditable plain-text terminal report."""
    lines: list[str] = []
    lines.append("=" * 94)
    lines.append(f"span-receipt :: {report['suite']} :: {report['label']}")
    lines.append("=" * 94)
    if not report["live_run"]:
        lines.append(
            "NOTE: Offline synthetic fixture replay — live not run. "
            "Metrics below demonstrate verifier behavior, not live model accuracy."
        )
    else:
        lines.append(
            f"NOTE: Live API run against Lanius ({report['model']}) at {report['generated_at']}."
        )
    lines.append("")

    header = (
        f"{'CASE ID':<30} {'ID':<4} {'SLICE':<5} {'EVID':<5} "
        f"{'ABST':<5} {'JS_OK':<5} {'VERDICT':<28}"
    )
    lines.append(header)
    lines.append("-" * 94)

    for c in report["cases"]:
        spans = c["receipt"].get("spans") or []
        js_ok: bool | None = None
        if spans and c["valid_span"] is True:
            js_ok = all(sp.get("naive_js_matches") is True for sp in spans)
        verdict = ("PASS " if c["case_passed"] else "FAIL ") + c["outcome"]
        lines.append(
            f"{c['case_id']:<30} "
            f"{_yn(c['identity_valid']):<4} "
            f"{_yn(c['valid_span']):<5} "
            f"{_yn(c['right_evidence']):<5} "
            f"{_yn(c['abstained']):<5} "
            f"{_yn(js_ok):<5} "
            f"{verdict:<28}"
        )

    lines.append("-" * 94)
    lines.append("Key Comparisons (Code-Point vs Naive JS UTF-16 & Failure Modes):")
    for c in report["cases"]:
        spans = c["receipt"].get("spans") or []
        if c["valid_span"] is True and spans:
            sp = spans[0]
            lr = sp["line_range"]
            loc = f"L{lr['start_line']}:C{lr['start_col']}-L{lr['end_line']}:C{lr['end_col']}"
            lines.append(
                f"  - {c['case_id']} [{sp['start']}:{sp['end']} {loc}, UTF-16 drift +{sp['utf16_drift_start']}]:"
            )
            lines.append(f"      Python code-point : {sp['actual_slice']!r}")
            lines.append(
                f"      Naive JS UTF-16   : {sp['naive_js_slice']!r} "
                f"({'MATCH' if sp['naive_js_matches'] else 'MISMATCH'})"
            )
            if c["outcome"] == "valid_slice_wrong_evidence":
                exp_text = c["expected_spans"][0]["text"]
                lines.append(
                    f"      [RED VERDICT]     : Valid verbatim slice, but WRONG CLAUSE "
                    f"(expected {exp_text!r})"
                )
        elif c["outcome"] == "identity_mismatch":
            lines.append(
                f"  - {c['case_id']}: REJECTED before slicing ({c['identity_error']}: "
                f"claimed {c['receipt']['claimed_sha256'][:12]}... != "
                f"actual {c['receipt']['actual_sha256'][:12]}...)"
            )
        elif c["outcome"] == "correct_abstention":
            lines.append(f"  - {c['case_id']}: Correct abstention (status={c['receipt']['status']}, 0 spans)")
        elif c["outcome"] == "missed_answer":
            exp_text = c["expected_spans"][0]["text"]
            lines.append(
                f"  - {c['case_id']}: [RECALL FAIL] False abstention; expected {exp_text!r}"
            )
        elif c["outcome"] == "error":
            lines.append(f"  - {c['case_id']}: [ERROR] {c['error']}")

    s = report["summary"]
    lines.append("")
    lines.append("Summary:")
    lines.append(
        f"  Overall passed           : {s['overall_passed_count']}/{s['total_cases']} "
        f"(identity valid: {s['identity_valid_count']}/{s['total_cases']}, "
        f"identity rejected: {s['identity_mismatch_count']})"
    )
    lines.append(
        f"  Valid slices (cited)     : {s['valid_slice_count']}/{s['cited_cases']} "
        f"(valid-but-wrong-evidence: {s['valid_slice_wrong_evidence_count']})"
    )
    lines.append(
        f"  Answerable recall        : {s['answerable_correct_count']}/{s['answerable_cases']} "
        f"(false abstentions: {s['false_abstention_count']})"
    )
    lines.append(
        f"  Unanswerable abstention  : {s['unanswerable_correct_abstention_count']}/{s['unanswerable_cases']}"
    )
    lines.append(
        f"  Naive JS UTF-16 failures : {s['naive_js_utf16_failure_count']}/{s['valid_spans_checked']} "
        f"valid code-point spans"
    )
    if report["live_run"]:
        lines.append(
            f"  Measured billing         : input_tokens={s['total_input_tokens']}, "
            f"cost_usd={s['total_cost_usd']}, tokens_per_success={s['tokens_per_success']}"
        )
    else:
        lines.append("  Live API status          : live not run")
    return "\n".join(lines) + "\n"


def write_outputs(
    report: dict[str, Any],
    *,
    json_out: Path | None = None,
    html_out: Path | None = None,
) -> None:
    if json_out is not None:
        json_out.parent.mkdir(parents=True, exist_ok=True)
        json_out.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    if html_out is not None:
        html_out.parent.mkdir(parents=True, exist_ok=True)
        html_out.write_text(render_static_html(report), encoding="utf-8")
