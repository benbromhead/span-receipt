"""Unit tests for separating slice validity, evidence correctness, and abstention."""

from __future__ import annotations

from demo.runner import load_fixtures, run_unicode_audit


def test_inputs_are_separated_from_labels() -> None:
    _, cases, labels, _ = load_fixtures()
    assert len(cases) == 8
    for case in cases:
        assert "expected_outcome" not in case
        assert "expected_spans" not in case
        assert case["case_id"] in labels


def test_fixture_replay_separates_all_verdict_dimensions() -> None:
    report = run_unicode_audit(mode="fixture")
    assert report["live_run"] is False
    assert "SYNTHETIC FIXTURE REPLAY" in report["label"]

    by_id = {c["case_id"]: c for c in report["cases"]}

    # 1. Astral, combining-mark, typographic, and CRLF cases all match Python code points
    #    and visibly break naive JS UTF-16 indexing
    for cid in (
        "case-01-astral-emoji",
        "case-02-combining-mark",
        "case-03-typographic-punct",
        "case-04-crlf-and-html",
    ):
        c = by_id[cid]
        assert c["identity_valid"] is True
        assert c["valid_span"] is True
        assert c["right_evidence"] is True
        assert c["case_passed"] is True
        assert c["outcome"] == "correct_citation"
        sp = c["receipt"]["spans"][0]
        assert sp["actual_slice"] == sp["claimed_text"]
        assert sp["naive_js_matches"] is False
        assert sp["utf16_drift_start"] >= 1

    # 2. Valid verbatim quote from the WRONG clause: valid slice PASS, evidence FAIL!
    wrong_clause = by_id["case-05-wrong-clause-verbatim"]
    assert wrong_clause["identity_valid"] is True
    assert wrong_clause["valid_span"] is True
    assert wrong_clause["right_evidence"] is False
    assert wrong_clause["abstained"] is False
    assert wrong_clause["case_passed"] is False
    assert wrong_clause["outcome"] == "valid_slice_wrong_evidence"
    assert wrong_clause["receipt"]["spans"][0]["actual_slice"] == "14 calendar days"

    # 3. Source digest mismatch rejected
    bad_digest = by_id["case-06-digest-mismatch"]
    assert bad_digest["identity_valid"] is False
    assert bad_digest["identity_error"] == "source_digest_mismatch"
    assert bad_digest["valid_span"] is False
    assert bad_digest["right_evidence"] is False
    assert bad_digest["case_passed"] is False
    assert bad_digest["outcome"] == "identity_mismatch"

    # 4. Correct abstention on unanswerable question
    good_abstain = by_id["case-07-correct-abstention"]
    assert good_abstain["identity_valid"] is True
    assert good_abstain["valid_span"] is None
    assert good_abstain["abstained"] is True
    assert good_abstain["right_abstention"] is True
    assert good_abstain["right_evidence"] is None
    assert good_abstain["case_passed"] is True
    assert good_abstain["outcome"] == "correct_abstention"

    # 5. False abstention on answerable question fails recall (never rewarded)
    bad_abstain = by_id["case-08-false-abstention"]
    assert bad_abstain["identity_valid"] is True
    assert bad_abstain["valid_span"] is None
    assert bad_abstain["abstained"] is True
    assert bad_abstain["right_abstention"] is False
    assert bad_abstain["right_evidence"] is False
    assert bad_abstain["case_passed"] is False
    assert bad_abstain["outcome"] == "missed_answer"

    # Summary checks
    s = report["summary"]
    assert s["total_cases"] == 8
    assert s["overall_passed_count"] == 5
    assert s["valid_slice_count"] == 5
    assert s["valid_slice_wrong_evidence_count"] == 1
    assert s["identity_mismatch_count"] == 1
    assert s["false_abstention_count"] == 1
    assert s["naive_js_utf16_failure_count"] == 5
    assert s["total_input_tokens"] is None
    assert s["total_cost_usd"] is None


def test_case_records_include_common_metric_fields_with_null_missing_data() -> None:
    report = run_unicode_audit(mode="fixture")
    required_keys = {
        "case_id",
        "arm",
        "mode",
        "model",
        "version",
        "outcome",
        "valid_span",
        "right_evidence",
        "abstained",
        "end_to_end_ms",
        "tool_calls",
        "input_uncached_tokens",
        "input_cached_tokens",
        "output_tokens",
        "selector_tokens",
        "measured_cost",
    }
    for case in report["cases"]:
        assert required_keys.issubset(case.keys())
        assert case["mode"] == "fixture"
        assert case["input_uncached_tokens"] is None
        assert case["input_cached_tokens"] is None
        assert case["output_tokens"] is None
        assert case["selector_tokens"] is None
        assert case["measured_cost"] is None
