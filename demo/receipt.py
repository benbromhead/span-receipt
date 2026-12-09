"""Unicode code-point evidence receipt verification and UTF-16 drift comparison.

Coordinate contract:
- Span offsets [start, end) are half-open Unicode code-point indices into the
  exact submitted text (identical to Python `str` slicing `text[start:end]`).
- No silent Unicode normalization (NFD/NFC) and no silent line-ending conversion
  (CRLF/LF) is ever performed before slicing or hashing.
- 1-based line and column ranges are derived directly from the exact submitted
  text, treating CRLF (`\\r\\n`) as a single line break while preserving its two
  code-point offsets.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass
import hashlib
from typing import Any


def compute_text_sha256(text: str) -> str:
    """Return the lowercase hex SHA-256 digest of the UTF-8 encoded submitted text."""
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def codepoint_to_utf16_offset(text: str, cp_index: int) -> int:
    """Convert a valid Unicode code-point index into a UTF-16 code-unit offset."""
    if cp_index < 0 or cp_index > len(text):
        raise ValueError(f"Code-point index {cp_index} out of bounds for length {len(text)}")
    return len(text[:cp_index].encode("utf-16-le")) // 2


def naive_js_utf16_slice(text: str, start: int, end: int) -> tuple[str, bool]:
    """Simulate JS `String.prototype.slice(start, end)` using raw code-point indices.

    Returns `(sliced_text, split_surrogate)`. If the UTF-16 code-unit slice cuts
    through a surrogate pair, `split_surrogate` is True and the lone surrogate is
    rendered as U+FFFD (matching browser rendering of unpaired surrogates).
    """
    raw_u16 = text.encode("utf-16-le")
    total_units = len(raw_u16) // 2
    s = max(0, min(start, total_units))
    e = max(0, min(end, total_units))
    if e <= s:
        return "", False
    chunk = raw_u16[s * 2 : e * 2]
    try:
        return chunk.decode("utf-16-le", errors="strict"), False
    except UnicodeDecodeError:
        return chunk.decode("utf-16-le", errors="replace"), True


def _line_col_at(text: str, target_idx: int) -> tuple[int, int]:
    """Compute 1-based (line, col) for code-point index `target_idx` in `text`.

    CRLF (`\\r\\n`) counts as a single line break without mutating offsets.
    """
    line = 1
    col = 1
    i = 0
    while i < target_idx:
        ch = text[i]
        if ch == "\r":
            if i + 1 < len(text) and text[i + 1] == "\n":
                if i + 1 == target_idx:
                    # target_idx points directly at the \n of a \r\n pair
                    return line, col + 1
                line += 1
                col = 1
                i += 2
                continue
            line += 1
            col = 1
            i += 1
        elif ch == "\n":
            line += 1
            col = 1
            i += 1
        else:
            col += 1
            i += 1
    return line, col


def derive_line_range(text: str, start: int, end: int) -> dict[str, int]:
    """Derive 1-based inclusive line/column range for half-open span [start, end)."""
    if not (0 <= start < end <= len(text)):
        raise ValueError(f"Invalid half-open span [{start}, {end}) for len={len(text)}")
    start_line, start_col = _line_col_at(text, start)
    end_line, end_col = _line_col_at(text, end - 1)
    return {
        "start_line": start_line,
        "start_col": start_col,
        "end_line": end_line,
        "end_col": end_col,
    }


@dataclass(frozen=True)
class SourceDocument:
    source_id: str
    name: str
    version: str
    line_ending_mode: str
    unicode_normalization: str
    text: str
    text_sha256: str

    def verify_self_digest(self) -> bool:
        return compute_text_sha256(self.text) == self.text_sha256


@dataclass(frozen=True)
class SpanVerification:
    source_id: str
    start: int
    end: int
    claimed_text: str
    actual_slice: str | None
    score: float | None
    bounds_valid: bool
    verbatim_match: bool
    valid_slice: bool
    error: str | None
    line_range: dict[str, int] | None
    utf16_start: int | None
    utf16_end: int | None
    utf16_drift_start: int | None
    naive_js_slice: str | None
    naive_js_matches: bool | None
    naive_js_split_surrogate: bool | None

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass(frozen=True)
class ReceiptVerification:
    source_id: str
    claimed_sha256: str
    actual_sha256: str | None
    status: str
    confidence: float | None
    identity_valid: bool
    identity_error: str | None
    abstained: bool
    valid_slice: bool | None
    spans: list[SpanVerification]

    def to_dict(self) -> dict[str, Any]:
        data = asdict(self)
        data["spans"] = [s.to_dict() for s in self.spans]
        return data


def _is_int(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def verify_receipt(
    receipt: dict[str, Any],
    sources_by_id: dict[str, SourceDocument],
    expected_source_id: str | None = None,
) -> ReceiptVerification:
    """Verify source identity, SHA-256 digest, and every span slice invariant."""
    source_id = str(receipt.get("source_id", ""))
    claimed_sha256 = str(receipt.get("text_sha256", ""))
    status = str(receipt.get("status", "unknown"))
    confidence = receipt.get("confidence")
    raw_spans = list(receipt.get("spans") or [])

    source = sources_by_id.get(source_id)
    actual_sha256 = compute_text_sha256(source.text) if source is not None else None

    identity_valid = True
    identity_error: str | None = None

    if source is None:
        identity_valid = False
        identity_error = "unknown_source_id"
    elif expected_source_id is not None and source_id != expected_source_id:
        identity_valid = False
        identity_error = "source_id_mismatch"
    elif claimed_sha256 != actual_sha256:
        identity_valid = False
        identity_error = "source_digest_mismatch"

    abstained = len(raw_spans) == 0 and status in {"empty", "insufficient"}

    verified_spans: list[SpanVerification] = []
    for raw in raw_spans:
        span_src_id = str(raw.get("source_id", source_id))
        start = raw.get("start")
        end = raw.get("end")
        claimed_text = str(raw.get("text", ""))
        span_score = raw.get("score")

        if not identity_valid or source is None:
            verified_spans.append(
                SpanVerification(
                    source_id=span_src_id,
                    start=start if _is_int(start) else -1,
                    end=end if _is_int(end) else -1,
                    claimed_text=claimed_text,
                    actual_slice=None,
                    score=span_score,
                    bounds_valid=False,
                    verbatim_match=False,
                    valid_slice=False,
                    error=identity_error or "identity_mismatch",
                    line_range=None,
                    utf16_start=None,
                    utf16_end=None,
                    utf16_drift_start=None,
                    naive_js_slice=None,
                    naive_js_matches=None,
                    naive_js_split_surrogate=None,
                )
            )
            continue

        if span_src_id != source_id:
            verified_spans.append(
                SpanVerification(
                    source_id=span_src_id,
                    start=start if _is_int(start) else -1,
                    end=end if _is_int(end) else -1,
                    claimed_text=claimed_text,
                    actual_slice=None,
                    score=span_score,
                    bounds_valid=False,
                    verbatim_match=False,
                    valid_slice=False,
                    error="span_source_id_mismatch",
                    line_range=None,
                    utf16_start=None,
                    utf16_end=None,
                    utf16_drift_start=None,
                    naive_js_slice=None,
                    naive_js_matches=None,
                    naive_js_split_surrogate=None,
                )
            )
            continue

        if not (_is_int(start) and _is_int(end)):
            verified_spans.append(
                SpanVerification(
                    source_id=span_src_id,
                    start=-1,
                    end=-1,
                    claimed_text=claimed_text,
                    actual_slice=None,
                    score=span_score,
                    bounds_valid=False,
                    verbatim_match=False,
                    valid_slice=False,
                    error="non_integer_offsets",
                    line_range=None,
                    utf16_start=None,
                    utf16_end=None,
                    utf16_drift_start=None,
                    naive_js_slice=None,
                    naive_js_matches=None,
                    naive_js_split_surrogate=None,
                )
            )
            continue

        bounds_valid = 0 <= start < end <= len(source.text)
        if not bounds_valid:
            verified_spans.append(
                SpanVerification(
                    source_id=span_src_id,
                    start=start,
                    end=end,
                    claimed_text=claimed_text,
                    actual_slice=None,
                    score=span_score,
                    bounds_valid=False,
                    verbatim_match=False,
                    valid_slice=False,
                    error="offset_out_of_bounds",
                    line_range=None,
                    utf16_start=None,
                    utf16_end=None,
                    utf16_drift_start=None,
                    naive_js_slice=None,
                    naive_js_matches=None,
                    naive_js_split_surrogate=None,
                )
            )
            continue

        actual_slice = source.text[start:end]
        verbatim_match = actual_slice == claimed_text
        line_range = derive_line_range(source.text, start, end)
        utf16_start = codepoint_to_utf16_offset(source.text, start)
        utf16_end = codepoint_to_utf16_offset(source.text, end)
        naive_slice, split_surrogate = naive_js_utf16_slice(source.text, start, end)
        naive_matches = (naive_slice == actual_slice) and (not split_surrogate)

        verified_spans.append(
            SpanVerification(
                source_id=span_src_id,
                start=start,
                end=end,
                claimed_text=claimed_text,
                actual_slice=actual_slice,
                score=span_score,
                bounds_valid=True,
                verbatim_match=verbatim_match,
                valid_slice=verbatim_match,
                error=None if verbatim_match else "span_text_mismatch",
                line_range=line_range,
                utf16_start=utf16_start,
                utf16_end=utf16_end,
                utf16_drift_start=utf16_start - start,
                naive_js_slice=naive_slice,
                naive_js_matches=naive_matches,
                naive_js_split_surrogate=split_surrogate,
            )
        )

    valid_slice: bool | None
    if not identity_valid:
        valid_slice = False
    elif len(verified_spans) == 0:
        valid_slice = None if abstained else False
    else:
        valid_slice = all(sp.valid_slice for sp in verified_spans)

    return ReceiptVerification(
        source_id=source_id,
        claimed_sha256=claimed_sha256,
        actual_sha256=actual_sha256,
        status=status,
        confidence=confidence,
        identity_valid=identity_valid,
        identity_error=identity_error,
        abstained=abstained,
        valid_slice=valid_slice,
        spans=verified_spans,
    )
