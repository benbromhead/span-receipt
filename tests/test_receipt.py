"""Unit tests for Unicode code-point receipt invariants, CRLF handling, and UTF-16 drift."""

from __future__ import annotations

import pytest

from demo.receipt import (
    SourceDocument,
    codepoint_to_utf16_offset,
    compute_text_sha256,
    derive_line_range,
    naive_js_utf16_slice,
    verify_receipt,
)
from demo.runner import load_fixtures


def test_fixture_sources_have_valid_digests_and_unicode_features() -> None:
    sources, _, _, _ = load_fixtures()
    u_doc = sources["doc-unicode-release"]
    c_doc = sources["doc-crlf-memo"]

    assert u_doc.verify_self_digest()
    assert c_doc.verify_self_digest()

    # Astral characters present (UTF-16 code units exceed code-point length)
    assert len(u_doc.text.encode("utf-16-le")) // 2 > len(u_doc.text)
    assert len(c_doc.text.encode("utf-16-le")) // 2 > len(c_doc.text)

    # NFD combining mark present (e + U+0301, not normalized away)
    assert "e\u0301" in u_doc.text

    # Typographic punctuation present
    for ch in ("\u2014", "\u201c", "\u201d", "\u2026", "\u00a7", "\u20ac"):
        assert ch in u_doc.text

    # CRLF preserved verbatim
    assert "\r\n" in c_doc.text
    assert "<script>alert(\"xss\")</script>" in c_doc.text


def test_naive_js_utf16_fails_on_astral_prefix_and_detects_surrogate_split() -> None:
    text = "\U0001f680 Launch: 45-minute canary hold"
    target = "45-minute canary hold"
    start = text.index(target)
    end = start + len(target)

    assert text[start:end] == target
    assert codepoint_to_utf16_offset(text, start) == start + 1

    naive_slice, split = naive_js_utf16_slice(text, start, end)
    assert not split
    assert naive_slice != target
    assert naive_slice == " 45-minute canary hol"

    # Splitting inside a surrogate pair is detected explicitly
    surrogate_text = "\U0001f680abc"
    broken, was_split = naive_js_utf16_slice(surrogate_text, 0, 1)
    assert was_split is True
    assert broken == "\ufffd"


def test_crlf_line_ranges_preserve_offsets_and_count_single_break() -> None:
    text = "\U0001f6e1\ufe0f Header\r\nLine2: target\r\nLine3\r\n"
    start = text.index("target")
    end = start + len("target")
    lr = derive_line_range(text, start, end)
    assert lr == {"start_line": 2, "start_col": 8, "end_line": 2, "end_col": 13}


def test_verify_receipt_rejects_identity_and_span_violations() -> None:
    text = "alpha beta gamma"
    doc = SourceDocument(
        source_id="s1",
        name="s1.txt",
        version="1.0.0",
        line_ending_mode="LF",
        unicode_normalization="none",
        text=text,
        text_sha256=compute_text_sha256(text),
    )
    sources = {"s1": doc}

    # 1. Wrong digest
    v_digest = verify_receipt(
        {
            "source_id": "s1",
            "text_sha256": "f" * 64,
            "status": "answered",
            "spans": [{"source_id": "s1", "start": 0, "end": 5, "text": "alpha"}],
        },
        sources,
        expected_source_id="s1",
    )
    assert v_digest.identity_valid is False
    assert v_digest.identity_error == "source_digest_mismatch"
    assert v_digest.valid_slice is False

    # 2. Wrong source_id vs expected
    v_src = verify_receipt(
        {
            "source_id": "s1",
            "text_sha256": doc.text_sha256,
            "status": "answered",
            "spans": [{"source_id": "s1", "start": 0, "end": 5, "text": "alpha"}],
        },
        sources,
        expected_source_id="s2",
    )
    assert v_src.identity_valid is False
    assert v_src.identity_error == "source_id_mismatch"

    # 3. Unknown source_id
    v_unknown = verify_receipt(
        {
            "source_id": "missing",
            "text_sha256": doc.text_sha256,
            "status": "answered",
            "spans": [],
        },
        sources,
    )
    assert v_unknown.identity_valid is False
    assert v_unknown.identity_error == "unknown_source_id"

    # 4. Out-of-bounds offsets
    v_oob = verify_receipt(
        {
            "source_id": "s1",
            "text_sha256": doc.text_sha256,
            "status": "answered",
            "spans": [{"source_id": "s1", "start": 10, "end": 99, "text": "gamma"}],
        },
        sources,
    )
    assert v_oob.identity_valid is True
    assert v_oob.valid_slice is False
    assert v_oob.spans[0].error == "offset_out_of_bounds"

    # 5. Text mismatch at valid offsets
    v_text = verify_receipt(
        {
            "source_id": "s1",
            "text_sha256": doc.text_sha256,
            "status": "answered",
            "spans": [{"source_id": "s1", "start": 0, "end": 5, "text": "ALPHA"}],
        },
        sources,
    )
    assert v_text.valid_slice is False
    assert v_text.spans[0].error == "span_text_mismatch"

    # 6. Boolean offsets rejected
    v_bool = verify_receipt(
        {
            "source_id": "s1",
            "text_sha256": doc.text_sha256,
            "status": "answered",
            "spans": [{"source_id": "s1", "start": False, "end": True, "text": "a"}],
        },
        sources,
    )
    assert v_bool.valid_slice is False
    assert v_bool.spans[0].error == "non_integer_offsets"


def test_derive_line_range_rejects_empty_or_invalid_span() -> None:
    with pytest.raises(ValueError):
        derive_line_range("abc", 2, 2)
    with pytest.raises(ValueError):
        derive_line_range("abc", -1, 2)
    with pytest.raises(ValueError):
        derive_line_range("abc", 0, 5)
