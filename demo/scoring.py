"""Separate scoring of slice validity, evidence correctness, and abstention.

A receipt can pass every structural invariant (valid source digest, valid
code-point bounds, exact verbatim substring) and STILL fail evidence scoring
when it quotes the wrong clause or irrelevant text.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Any

from demo.receipt import ReceiptVerification, SpanVerification


@dataclass(frozen=True)
class CaseResult:
    case_id: str
    title: str
    category: str
    source_id: str
    question: str
    arm: str
    mode: str
    model: str | None
    version: str | None
    expected_outcome: str
    outcome: str
    case_passed: bool
    identity_valid: bool
    identity_error: str | None
    valid_span: bool | None
    right_evidence: bool | None
    abstained: bool
    right_abstention: bool | None
    end_to_end_ms: float | None
    provider_latency_ms: float | None
    tool_calls: int | None
    input_uncached_tokens: int | None
    input_cached_tokens: int | None
    output_tokens: int | None
    selector_tokens: int | None
    measured_cost: float | None
    request_id: str | None
    error: str | None
    expected_spans: list[dict[str, Any]]
    label_notes: str
    receipt: dict[str, Any]

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


def _span_matches_expected(span: SpanVerification, expected: dict[str, Any]) -> bool:
    """Return True if a verified span matches the expected evidence clause.

    Matches when:
    1. `span.valid_slice` is True and `span.source_id == expected["source_id"]`.
    2. Either exact `(start, end)` match, OR the span lies wholly within the
       labelled `acceptable_clause_[start, end]` AND overlaps the exact target
       answer span `[expected.start, expected.end)`.
       This allows live extraction of slightly tighter/wider phrasing within the
       right clause while strictly rejecting verbatim quotes from any other clause.
    """
    if not span.valid_slice:
        return False
    if span.source_id != expected["source_id"]:
        return False
    exp_start = int(expected["start"])
    exp_end = int(expected["end"])
    if span.start == exp_start and span.end == exp_end:
        return True
    clause_start = int(expected.get("acceptable_clause_start", exp_start))
    clause_end = int(expected.get("acceptable_clause_end", exp_end))
    within_clause = clause_start <= span.start and span.end <= clause_end
    overlaps_target = max(span.start, exp_start) < min(span.end, exp_end)
    return within_clause and overlaps_target


def score_case(
    case_input: dict[str, Any],
    label: dict[str, Any],
    verification: ReceiptVerification,
    *,
    arm: str,
    mode: str,
    model: str | None,
    version: str | None,
    end_to_end_ms: float | None = None,
    provider_latency_ms: float | None = None,
    tool_calls: int | None = None,
    input_uncached_tokens: int | None = None,
    input_cached_tokens: int | None = None,
    output_tokens: int | None = None,
    selector_tokens: int | None = None,
    measured_cost: float | None = None,
    request_id: str | None = None,
    error: str | None = None,
) -> CaseResult:
    """Evaluate a verified receipt against separate ground-truth labels."""
    expected_outcome = str(label["expected_outcome"])
    expected_spans = list(label.get("expected_spans") or [])
    label_notes = str(label.get("notes", ""))

    right_evidence: bool | None = None
    right_abstention: bool | None = None
    case_passed = False

    if error is not None or verification.status == "error":
        outcome = "error"
        right_evidence = False if expected_outcome == "answer" else None
        right_abstention = False if expected_outcome == "abstain" else None
        case_passed = False
    elif not verification.identity_valid:
        outcome = "identity_mismatch"
        right_evidence = False if expected_outcome == "answer" else None
        right_abstention = False if expected_outcome == "abstain" else None
        case_passed = False
    elif expected_outcome == "abstain":
        if verification.abstained:
            outcome = "correct_abstention"
            right_abstention = True
            right_evidence = None
            case_passed = True
        else:
            outcome = "false_positive_citation"
            right_abstention = False
            right_evidence = False
            case_passed = False
    elif expected_outcome == "answer":
        if verification.abstained:
            outcome = "missed_answer"
            right_evidence = False
            right_abstention = False
            case_passed = False
        elif not verification.valid_slice:
            outcome = "invalid_slice"
            right_evidence = False
            right_abstention = None
            case_passed = False
        else:
            matched = any(
                _span_matches_expected(sp, exp)
                for sp in verification.spans
                for exp in expected_spans
            )
            if matched:
                outcome = "correct_citation"
                right_evidence = True
                right_abstention = None
                case_passed = True
            else:
                outcome = "valid_slice_wrong_evidence"
                right_evidence = False
                right_abstention = None
                case_passed = False
    else:
        raise ValueError(f"Unknown expected_outcome: {expected_outcome!r}")

    return CaseResult(
        case_id=str(case_input["case_id"]),
        title=str(case_input["title"]),
        category=str(case_input["category"]),
        source_id=str(case_input["source_id"]),
        question=str(case_input["question"]),
        arm=arm,
        mode=mode,
        model=model,
        version=version,
        expected_outcome=expected_outcome,
        outcome=outcome,
        case_passed=case_passed,
        identity_valid=verification.identity_valid,
        identity_error=verification.identity_error,
        valid_span=verification.valid_slice,
        right_evidence=right_evidence,
        abstained=verification.abstained,
        right_abstention=right_abstention,
        end_to_end_ms=end_to_end_ms,
        provider_latency_ms=provider_latency_ms,
        tool_calls=tool_calls,
        input_uncached_tokens=input_uncached_tokens,
        input_cached_tokens=input_cached_tokens,
        output_tokens=output_tokens,
        selector_tokens=selector_tokens,
        measured_cost=measured_cost,
        request_id=request_id,
        error=error,
        expected_spans=expected_spans,
        label_notes=label_notes,
        receipt=verification.to_dict(),
    )


def summarize_results(results: list[CaseResult]) -> dict[str, Any]:
    """Compute separate aggregate metrics across slice validity, recall, abstention, and JS drift."""
    total = len(results)
    answerable = [r for r in results if r.expected_outcome == "answer"]
    unanswerable = [r for r in results if r.expected_outcome == "abstain"]

    identity_valid_count = sum(1 for r in results if r.identity_valid)
    cited = [r for r in results if r.valid_span is not None]
    valid_slice_count = sum(1 for r in cited if r.valid_span is True)
    valid_slice_wrong_evidence = sum(1 for r in results if r.outcome == "valid_slice_wrong_evidence")
    identity_mismatch_count = sum(1 for r in results if r.outcome == "identity_mismatch")

    answerable_correct = sum(1 for r in answerable if r.right_evidence is True)
    false_abstentions = sum(1 for r in answerable if r.abstained)
    unanswerable_correct = sum(1 for r in unanswerable if r.right_abstention is True)
    overall_passed = sum(1 for r in results if r.case_passed)
    errors = sum(1 for r in results if r.outcome == "error")

    valid_spans_checked = 0
    naive_js_failures = 0
    for r in results:
        for sp in r.receipt.get("spans", []):
            if sp.get("valid_slice"):
                valid_spans_checked += 1
                if sp.get("naive_js_matches") is False:
                    naive_js_failures += 1

    measured_tokens = [r.input_uncached_tokens for r in results if r.input_uncached_tokens is not None]
    measured_costs = [r.measured_cost for r in results if r.measured_cost is not None]
    total_input_tokens = sum(measured_tokens) if measured_tokens else None
    total_cost_usd = round(sum(measured_costs), 9) if measured_costs else None
    tokens_per_success = (
        round(total_input_tokens / overall_passed, 2)
        if total_input_tokens is not None and overall_passed > 0
        else None
    )

    return {
        "total_cases": total,
        "answerable_cases": len(answerable),
        "unanswerable_cases": len(unanswerable),
        "identity_valid_count": identity_valid_count,
        "identity_mismatch_count": identity_mismatch_count,
        "cited_cases": len(cited),
        "valid_slice_count": valid_slice_count,
        "valid_slice_wrong_evidence_count": valid_slice_wrong_evidence,
        "answerable_correct_count": answerable_correct,
        "answerable_recall": round(answerable_correct / len(answerable), 4) if answerable else None,
        "false_abstention_count": false_abstentions,
        "unanswerable_correct_abstention_count": unanswerable_correct,
        "abstention_accuracy": (
            round(unanswerable_correct / len(unanswerable), 4) if unanswerable else None
        ),
        "overall_passed_count": overall_passed,
        "error_count": errors,
        "valid_spans_checked": valid_spans_checked,
        "naive_js_utf16_failure_count": naive_js_failures,
        "total_input_tokens": total_input_tokens,
        "total_cost_usd": total_cost_usd,
        "tokens_per_success": tokens_per_success,
    }
