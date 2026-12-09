# Data License and Fixture Provenance

All synthetic fixture documents, questions, hand-labelled ground truth cases, and
synthetic fixture replay receipts in `fixtures/` and `examples/` are original
synthetic works created specifically for this repository.

## License (CC0 1.0 Universal)

To the extent possible under law, the author has waived all copyright and
related or neighboring rights to the original synthetic fixture files in
`fixtures/` and synthetic replay artifacts in `examples/` under the
**CC0 1.0 Universal (Public Domain Dedication)** license:

- SPDX identifier: `CC0-1.0`
- Full legal text: https://creativecommons.org/publicdomain/zero/1.0/legalcode

## Provenance

| Path | Origin | Third-party data | License |
| --- | --- | --- | --- |
| `fixtures/sources.json` | Original synthetic technical release notes and operations memo authored for Unicode, combining-mark, typographic punctuation, and CRLF offset testing | None | CC0-1.0 |
| `fixtures/inputs.json` | Original synthetic evaluation questions (separated from expected labels) | None | CC0-1.0 |
| `fixtures/labels.json` | Original hand-labelled expected spans and abstention labels | None | CC0-1.0 |
| `fixtures/synthetic_receipts.json` | Original synthetic fixture replay receipts (not model output) | None | CC0-1.0 |
| `examples/*` | Captured outputs generated offline from the synthetic fixtures above | None | CC0-1.0 |

No customer data, proprietary text, scraped third-party corpora, or credentials
are included in this repository.
