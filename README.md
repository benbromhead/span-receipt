# span-receipt

A zero-dependency Python verifier and static browser inspector for exact Unicode text-span citations. It checks three properties independently: source identity (SHA-256 digest), structural slice validity (half-open Unicode code-point offsets), and evidence correctness (rejecting valid verbatim quotes pulled from the wrong clause).

**Live Static Demo:** [https://benbromhead.github.io/span-receipt/](https://benbromhead.github.io/span-receipt/) — browse the archived live `osp-gen1` run (2026-12-09), switch to the offline synthetic fixture replay, or experiment in the interactive Unicode offset playground directly in your browser (no backend or API key required).

## Live `osp-gen1` Run (2026-12-09)

Measured run of `python -m demo unicode --mode live` against the Lanius API (`POST /v1/extract`, 8 calls — one per Unicode test case; full output in [`examples/live_osp_gen1_output.txt`](examples/live_osp_gen1_output.txt), JSON in [`examples/live_osp_gen1_report.json`](examples/live_osp_gen1_report.json), and static inspector in [`examples/live_osp_gen1_inspector.html`](examples/live_osp_gen1_inspector.html)):

| Metric | Live `osp-gen1` Result |
| --- | --- |
| Overall passed | **8/8** (100%) |
| Source identity (SHA-256 verified) | **8/8** (0 mismatches) |
| Structural code-point slice valid (cited) | **7/7** (0 wrong-clause traps) |
| Answerable recall | **7/7** (0 false abstentions) |
| Unanswerable abstention (`case-07`) | **1/1** (`status=insufficient`, 0 spans) |
| Naive JS UTF-16 failures on live spans | **8/8** valid spans drifted in UTF-16 |
| Billed input tokens / total cost | **1,062 tokens** (`132.75` tok/pass) · **$0.000032 USD** |
| Latency (8 calls) | **8.7ms** avg provider (`7.7–9.9ms`) · **914ms** avg end-to-end (`7.31s` total) |

## Sample Output (Offline Synthetic Fixture Replay)

Excerpt from `python -m demo unicode --mode fixture` (full output in [`examples/fixture_replay.txt`](examples/fixture_replay.txt), JSON in [`examples/fixture_report.json`](examples/fixture_report.json), and single-file viewer in [`examples/inspector.html`](examples/inspector.html); synthetic fixtures, live API not run):

```text
span-receipt :: unicode :: SYNTHETIC FIXTURE REPLAY (live not run)

CASE ID                        ID   SLICE EVID  ABST  JS_OK VERDICT
----------------------------------------------------------------------------------------------
case-01-astral-emoji           YES  YES   YES   NO    NO    PASS correct_citation
case-02-combining-mark         YES  YES   YES   NO    NO    PASS correct_citation
case-03-typographic-punct      YES  YES   YES   NO    NO    PASS correct_citation
case-04-crlf-and-html          YES  YES   YES   NO    NO    PASS correct_citation
case-05-wrong-clause-verbatim  YES  YES   NO    NO    NO    FAIL valid_slice_wrong_evidence
case-06-digest-mismatch        NO   NO    NO    NO    n/a   FAIL identity_mismatch
case-07-correct-abstention     YES  n/a   n/a   YES   n/a   PASS correct_abstention
case-08-false-abstention       YES  n/a   NO    YES   n/a   FAIL missed_answer

Key Comparisons (Code-Point vs Naive JS UTF-16 & Failure Modes):
  - case-01-astral-emoji [87:108 L2:C43-L2:C63, UTF-16 drift +2]:
      Python code-point : '45-minute canary hold'
      Naive JS UTF-16   : 'a 45-minute canary ho' (MISMATCH)
  - case-05-wrong-clause-verbatim [278:294 L4:C51-L4:C66, UTF-16 drift +3]:
      Python code-point : '14 calendar days'
      [RED VERDICT]     : Valid verbatim slice, but WRONG CLAUSE (expected '30 calendar days')
```

## Quickstart

Requires Python 3.11+ (stdlib only at runtime; `pytest` for tests). Default `--mode fixture` runs completely offline.

```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -e ".[dev]"

# Run the offline verifier and optionally regenerate the static HTML inspector
python -m demo unicode --mode fixture --html-out /tmp/inspector.html --json-out /tmp/report.json

# Run the test suite
python -m pytest -q
```

Open [`examples/inspector.html`](examples/inspector.html) directly in a browser via `file://` to inspect highlighted spans, UTF-16 drift, and literal HTML escaping without a server.

### Optional Live Mode

To run the same questions against the [Lanius API](https://api.lanius.ai/docs) (`POST /v1/extract`), set `LANIUS_API_KEY` and pass `--mode live`:

```bash
export LANIUS_API_KEY="your-key-here"
python -m demo unicode --mode live --max-calls 8 --json-out /tmp/live_report.json --html-out /tmp/live_inspector.html
```

If `LANIUS_API_KEY` is unset, `--mode live` exits with an error instead of falling back to fixture data.

### Web Workbench

Serve the static bundle or run the Vite dev server locally (Node.js 22+):

```bash
# Serve the prebuilt static bundle
python3 -m http.server 8000 --directory web/dist

# Or develop / rebuild from source
cd web && npm ci && npm run dev
```

## Coordinate Policy

- **Half-open Unicode code points:** `[start, end)` indexes Python `str` code points directly (`0 <= start < end <= len(text)` and `text[start:end] == span.text`).
- **No silent normalization:** NFD combining marks (`Cafe\u0301`) and Windows `\r\n` line endings are verified verbatim without silent NFC conversion or line-ending rewrites.
- **Separated verdicts:** Source digest match, structural slice match, and clause-level evidence correctness are scored independently.

## License

- Code: MIT ([`LICENSE`](LICENSE))
- Synthetic fixtures & examples: CC0 1.0 Universal ([`DATA_LICENSE.md`](DATA_LICENSE.md))
