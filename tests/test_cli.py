"""CLI and live-mode guardrail tests (offline, zero network calls)."""

from __future__ import annotations

import io
import json
import os
from pathlib import Path
import subprocess
import sys
from unittest import mock
import urllib.error

from demo.live import extract_live
from demo.runner import load_fixtures


def test_cli_fixture_mode_runs_offline_and_writes_outputs(tmp_path: Path) -> None:
    json_out = tmp_path / "report.json"
    html_out = tmp_path / "inspector.html"
    env = {k: v for k, v in os.environ.items() if k != "LANIUS_API_KEY"}

    proc = subprocess.run(
        [
            sys.executable,
            "-m",
            "demo",
            "unicode",
            "--mode",
            "fixture",
            "--json-out",
            str(json_out),
            "--html-out",
            str(html_out),
        ],
        env=env,
        capture_output=True,
        text=True,
        check=False,
    )
    assert proc.returncode == 0, proc.stderr
    assert "SYNTHETIC FIXTURE REPLAY" in proc.stdout
    assert "live not run" in proc.stdout
    assert "valid_slice_wrong_evidence" in proc.stdout
    assert "identity_mismatch" in proc.stdout
    assert json_out.exists()
    assert html_out.exists()

    parsed = json.loads(json_out.read_text(encoding="utf-8"))
    assert parsed["mode"] == "fixture"
    assert parsed["live_run"] is False


def test_cli_live_mode_fails_cleanly_without_api_key_and_never_falls_back() -> None:
    env = {k: v for k, v in os.environ.items() if k != "LANIUS_API_KEY"}
    proc = subprocess.run(
        [sys.executable, "-m", "demo", "unicode", "--mode", "live"],
        env=env,
        capture_output=True,
        text=True,
        check=False,
    )
    assert proc.returncode == 2
    assert "LANIUS_API_KEY" in proc.stderr
    assert "SYNTHETIC FIXTURE REPLAY" not in proc.stdout
    assert "SYNTHETIC FIXTURE REPLAY" not in proc.stderr


def test_cli_live_mode_enforces_max_calls_and_never_leaks_key() -> None:
    fake_secret = "sk_lanius_super_secret_do_not_leak_999"
    env = dict(os.environ)
    env["LANIUS_API_KEY"] = fake_secret
    proc = subprocess.run(
        [
            sys.executable,
            "-m",
            "demo",
            "unicode",
            "--mode",
            "live",
            "--max-calls",
            "2",
        ],
        env=env,
        capture_output=True,
        text=True,
        check=False,
    )
    assert proc.returncode == 2
    assert "--max-calls=2" in proc.stderr
    assert fake_secret not in proc.stdout
    assert fake_secret not in proc.stderr


def test_extract_live_request_shape_and_billing_parsing_mocked() -> None:
    sources, _, _, _ = load_fixtures()
    doc = sources["doc-unicode-release"]
    target = "45-minute canary hold"
    start = doc.text.index(target)
    end = start + len(target)

    mock_response_body = json.dumps(
        {
            "request_id": "req_test_123",
            "model": "osp-gen1",
            "lane": "short",
            "status": "answered",
            "uncertain": False,
            "confidence": 0.99,
            "spans": [
                {
                    "source_id": doc.source_id,
                    "start": start,
                    "end": end,
                    "text": target,
                    "score": 0.99,
                }
            ],
            "diagnostics": {"latency_ms": 42.5, "windows": 1, "windows_left_out": 0},
            "billing": {
                "input_tokens": 120,
                "nano_usd_per_token": 30,
                "amount_nano_usd": 3600,
                "price_version": "osp-gen1-v1",
                "status": "settled",
            },
        }
    ).encode("utf-8")

    captured_req = {}

    class _FakeResp:
        def __enter__(self) -> _FakeResp:
            return self

        def __exit__(self, *args: object) -> None:
            return None

        def read(self) -> bytes:
            return mock_response_body

    def _fake_urlopen(req, timeout=30.0):
        captured_req["url"] = req.full_url
        captured_req["headers"] = dict(req.header_items())
        captured_req["body"] = json.loads(req.data.decode("utf-8"))
        return _FakeResp()

    with mock.patch("urllib.request.urlopen", side_effect=_fake_urlopen):
        res = extract_live(
            api_key="test-key-secret",
            api_base="https://api.lanius.ai",
            source=doc,
            question="How long is the canary hold?",
        )

    assert captured_req["url"] == "https://api.lanius.ai/v1/extract"
    assert captured_req["headers"]["Authorization"] == "Bearer test-key-secret"
    assert captured_req["body"]["model"] == "osp-gen1"
    assert captured_req["body"]["sources"][0]["source_id"] == doc.source_id
    assert res.error is None
    assert res.request_id == "req_test_123"
    assert res.provider_latency_ms == 42.5
    assert res.input_uncached_tokens == 120
    assert res.measured_cost_usd == 0.0000036


def test_extract_live_redacts_secret_on_http_error() -> None:
    sources, _, _, _ = load_fixtures()
    doc = sources["doc-unicode-release"]
    secret = "sk_secret_token_xyz"

    err_payload = json.dumps(
        {
            "request_id": "req_err_401",
            "error": {"code": "unauthorized", "message": f"bad token {secret}"},
        }
    ).encode("utf-8")
    http_err = urllib.error.HTTPError(
        url="https://api.lanius.ai/v1/extract",
        code=401,
        msg="Unauthorized",
        hdrs=None,
        fp=io.BytesIO(err_payload),
    )

    with mock.patch("urllib.request.urlopen", side_effect=http_err):
        res = extract_live(
            api_key=secret,
            api_base="https://api.lanius.ai",
            source=doc,
            question="test?",
        )

    assert res.error is not None
    assert "401" in res.error
    assert secret not in res.error
    assert "[REDACTED]" in res.error
