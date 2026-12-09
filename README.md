# span-receipt

**Will a cited quote actually highlight the right words in your app—and fail when a model quotes the wrong clause?**

`span-receipt` is a zero-dependency Python verifier and browser inspector for verifiable citation highlighting. When an app highlights AI citations inside real-world text containing emojis, accented letters, or Windows CRLF line endings, naive JavaScript slicing quietly highlights the wrong words—and even an exact highlight can still point at the wrong clause. `span-receipt` checks three things independently: the document hasn't changed (SHA-256), the citation highlights the exact intended words across tricky Unicode, and the highlighted clause actually answers the question.

**Live Static Demo:** [https://benbromhead.github.io/span-receipt/](https://benbromhead.github.io/span-receipt/) — browse the archived live `osp-gen1` run (2026-12-09), switch to the offline synthetic fixture replay, or test your own tricky text in the interactive highlighting playground directly in your browser (no backend or API key required).

## How `osp-gen1` is used

1. **Input:** Real-world text with tricky characters—emojis, accented letters (`Café`), curly quotes, Windows CRLF line endings, and literal `<script>` tags—is sent verbatim alongside one question per case, with no silent text rewriting.
2. **`osp-gen1` extraction (`POST /v1/extract`):** Each question makes one call (8 calls total) and returns exact character positions pointing into the submitted text so your app highlights the right words, or `status: "insufficient"` with zero spans when the document doesn't contain the answer.
3. **3-check verified highlight:** The local verifier checks three things independently: (a) the source document matches its SHA-256 fingerprint, (b) the cited quote highlights the exact words in both Python and browser UIs (showing where naive JS UTF-16 `text.slice()` breaks), and (c) the quote comes from the right clause rather than a verbatim-but-irrelevant decoy.

## Measured `osp-gen1` performance (2026-12-09)

Measured run of `python -m demo unicode --mode live` against Lanius `osp-gen1` (full output in [`examples/live_osp_gen1_output.txt`](examples/live_osp_gen1_output.txt), raw JSON in [`examples/live_osp_gen1_report.json`](examples/live_osp_gen1_report.json), and static inspector in [`examples/live_osp_gen1_inspector.html`](examples/live_osp_gen1_inspector.html)):

| Metric | Measured Value (`2026-12-09`) |
| --- | --- |
| Endpoint & calls | `POST /v1/extract` · **8 calls** (1 per highlighting test case) |
| Overall accuracy | **8/8** passed (100%) · **8/8** source document identity verified |
| Verified highlights & abstention | **7/7** exact highlights (0 wrong-clause traps) · **1/1** correct abstention (`status=insufficient`, 0 spans) |
| Naive JS highlight bugs caught | **8/8** live highlights shifted under naive JS UTF-16 `text.slice()` (`+1` to `+3` code units) |
| Billed input tokens | **1,062 tokens** (`132.75` tokens per pass) |
| Measured cost | **$0.000032 USD** (`$3.186e-05` exact) |
| Provider compute latency (`latency_ms`) | **7.1 ms** avg (`5.8–8.7 ms` across 8 calls) |
| End-to-end client latency | **784.7 ms** avg (`733.0–834.4 ms`, **6.28 s** total across 8 calls) |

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

## Why Citation Highlighting Breaks

- **Code points vs. JS UTF-16:** Citations use Unicode code-point positions (`[start, end)` matching Python `text[start:end]`), so emojis and accented text never shift highlights off by a few characters in browser UIs.
- **No silent text rewriting:** Accented combining marks (`Cafe\u0301`) and Windows `\r\n` line endings are verified verbatim without silent NFC conversion or newline stripping.
- **Exact highlight ≠ right answer:** Source identity, verbatim highlight matching, and right-clause relevance are checked separately so quoting the wrong section still fails clearly.

## License

- Code: MIT ([`LICENSE`](LICENSE))
- Synthetic fixtures & examples: CC0 1.0 Universal ([`DATA_LICENSE.md`](DATA_LICENSE.md))
