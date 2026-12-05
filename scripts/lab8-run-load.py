"""Run the four required local Lab 8 load scenarios and sample Docker resources."""
import argparse
import csv
import html
import json
import re
import statistics
import subprocess
import sys
import threading
import time
from datetime import datetime, timezone
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parents[1]
BASE = "http://localhost:5174"
COMPOSE = ["docker", "compose", "-f", "compose.lab.yaml", "-p", "orta-lab8"]
SCENARIOS = {5: 60, 20: 120, 50: 180, 100: 180}
METRIC_FIELDS = [
    "users", "duration_seconds", "requests", "failures", "error_percent",
    "average_ms", "p95_ms", "p99_ms", "requests_per_second",
    "cpu_average_percent", "cpu_peak_percent", "ram_average_mib",
    "ram_peak_mib", "resource_samples", "resource_sample_errors", "locust_exit_code",
]


def command(args):
    return subprocess.run(args, cwd=ROOT, check=True, capture_output=True, text=True, timeout=15).stdout.strip()


def iso_now():
    return datetime.now(timezone.utc).isoformat()


def to_mib(text):
    match = re.fullmatch(r"\s*([\d.]+)\s*([kKmMgGtT]i?[bB]|[bB])\s*", text)
    if not match:
        raise ValueError("Unrecognized Docker memory unit")
    value, unit = float(match[1]), match[2].lower()
    scales = {
        "b": 1, "kb": 1000, "kib": 1024, "mb": 1000**2, "mib": 1024**2,
        "gb": 1000**3, "gib": 1024**3, "tb": 1000**4, "tib": 1024**4,
    }
    return value * scales[unit] / 1024**2


def percent(text):
    return float(text.rstrip("%"))


def docker_sample(container_id, elapsed):
    output = command(["docker", "stats", "--no-stream", "--format", "{{json .}}", container_id])
    data = json.loads(output.splitlines()[-1])
    used, limit = data["MemUsage"].split("/", 1)
    return {
        "utc": iso_now(),
        "elapsed_seconds": round(elapsed, 2),
        "cpu_percent": percent(data["CPUPerc"]),
        "ram_mib": round(to_mib(used), 2),
        "ram_limit_mib": round(to_mib(limit), 2),
        "ram_percent": percent(data["MemPerc"]),
    }


def monitor(container_id, output, stop, samples, errors):
    start = time.monotonic()
    fields = ["utc", "elapsed_seconds", "cpu_percent", "ram_mib", "ram_limit_mib", "ram_percent"]
    next_message = 0
    with output.open("w", encoding="utf-8", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=fields)
        writer.writeheader()
        while not stop.is_set():
            elapsed = time.monotonic() - start
            try:
                row = docker_sample(container_id, elapsed)
                writer.writerow(row)
                stream.flush()
                samples.append(row)
                if elapsed >= next_message:
                    print(f"  {elapsed:5.0f}s | CPU {row['cpu_percent']:.1f}% | RAM {row['ram_mib']:.1f} MiB", flush=True)
                    next_message = elapsed + 15
            except (subprocess.SubprocessError, OSError, ValueError, KeyError, IndexError):
                errors.append("sample unavailable")
            stop.wait(3)


def locust_aggregate(path):
    with path.open(encoding="utf-8", newline="") as stream:
        row = next((r for r in csv.DictReader(stream) if r["Name"] == "Aggregated"), None)
    if row is None:
        raise RuntimeError(f"Missing aggregate row in {path.name}")
    count = int(row["Request Count"])
    failure = int(row["Failure Count"])
    if not count:
        raise RuntimeError("Locust did not execute any requests")
    return {
        "requests": count,
        "failures": failure,
        "error_percent": round(failure / count * 100, 3),
        "average_ms": round(float(row["Average Response Time"]), 2),
        "p95_ms": float(row["95%"]),
        "p99_ms": float(row["99%"]),
        "requests_per_second": round(float(row["Requests/s"]), 2),
    }


def summarize_resources(samples, errors):
    if not samples:
        raise RuntimeError("No valid Docker resource samples were captured")
    return {
        "cpu_average_percent": round(statistics.mean(r["cpu_percent"] for r in samples), 2),
        "cpu_peak_percent": round(max(r["cpu_percent"] for r in samples), 2),
        "ram_average_mib": round(statistics.mean(r["ram_mib"] for r in samples), 2),
        "ram_peak_mib": round(max(r["ram_mib"] for r in samples), 2),
        "resource_samples": len(samples),
        "resource_sample_errors": len(errors),
    }


def run_scenario(label_dir, container_id, users):
    seconds = SCENARIOS[users]
    output = label_dir / f"users-{users:03d}"
    summary_path = output / "summary.json"
    if summary_path.exists():
        print(f"Scenario {users}: completed report already exists; preserving it.")
        return json.loads(summary_path.read_text(encoding="utf-8"))
    if output.exists():
        raise RuntimeError(f"Partial results exist in {output}. Choose a different label.")
    output.mkdir(parents=True, exist_ok=False)
    prefix = output / "locust"
    print(f"\n=== {users} virtual users | {seconds}s ===", flush=True)
    argv = [
        sys.executable, "-m", "locust", "-f", str(ROOT / "tests/load/locustfile.py"),
        "--headless", "--host", BASE, "-u", str(users), "-r", str(users),
        "-t", f"{seconds}s", "--stop-timeout", "5", "--only-summary",
        "--csv", str(prefix), "--csv-full-history", "--html", str(output / "locust.html"),
    ]
    stop = threading.Event()
    samples, sample_errors = [], []
    started = iso_now()
    thread = threading.Thread(
        target=monitor, args=(container_id, output / "docker-resources.csv", stop, samples, sample_errors),
        daemon=True,
    )
    with (output / "locust.log").open("w", encoding="utf-8") as log:
        thread.start()
        try:
            proc = subprocess.Popen(argv, cwd=ROOT, stdout=log, stderr=subprocess.STDOUT)
            try:
                exit_code = proc.wait(timeout=seconds + 90)
            except (KeyboardInterrupt, subprocess.TimeoutExpired):
                proc.terminate()
                proc.wait(timeout=10)
                raise
        finally:
            stop.set()
            thread.join(timeout=20)

    summary = {
        "users": users,
        "duration_seconds": seconds,
        **locust_aggregate(output / "locust_stats.csv"),
        **summarize_resources(samples, sample_errors),
        "locust_exit_code": exit_code,
    }
    summary_path.write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    (output / "metadata.json").write_text(json.dumps({
        "started_utc": started, "finished_utc": iso_now(), "git_commit": command(["git", "rev-parse", "HEAD"]),
        "host": BASE, "scope": "read-only requests using two local synthetic accounts, random 0.4-1.2s think time",
        "spawn_rate_users_per_second": users, "duration_includes_ramp": True,
    }, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(summary, indent=2), flush=True)
    return summary


def write_summary(label_dir):
    rows = [
        json.loads(path.read_text(encoding="utf-8"))
        for path in sorted(label_dir.glob("users-*/summary.json"))
    ]
    if not rows:
        raise RuntimeError("No completed load scenarios")
    with (label_dir / "summary.csv").open("w", encoding="utf-8", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=METRIC_FIELDS)
        writer.writeheader()
        writer.writerows(rows)

    labels = {
        "users": "Users", "duration_seconds": "Time (s)", "requests": "Requests",
        "failures": "Failures", "error_percent": "Errors (%)", "average_ms": "Avg (ms)",
        "p95_ms": "P95 (ms)", "p99_ms": "P99 (ms)", "requests_per_second": "Req/s",
        "cpu_average_percent": "Avg CPU (%)", "cpu_peak_percent": "Peak CPU (%)",
        "ram_average_mib": "Avg RAM (MiB)", "ram_peak_mib": "Peak RAM (MiB)",
        "resource_samples": "Samples", "resource_sample_errors": "Sample errors", "locust_exit_code": "Exit code",
    }
    table_header = "".join(f"<th>{html.escape(labels[k])}</th>" for k in METRIC_FIELDS)
    table_rows = "".join(
        "<tr>" + "".join(f"<td>{html.escape(str(row[k]))}</td>" for k in METRIC_FIELDS) + "</tr>"
        for row in rows
    )
    chart_specs = [
        ("average_ms", "Mean response time (ms)"), ("p95_ms", "P95 response time (ms)"),
        ("requests_per_second", "Throughput (requests/s)"), ("cpu_peak_percent", "Peak container CPU (%)"),
        ("ram_peak_mib", "Peak container RAM (MiB)"), ("error_percent", "Failed requests (%)"),
    ]
    charts = []
    for key, name in chart_specs:
        maximum = max(1, max(row[key] for row in rows))
        bars = "".join(
            f"<div class='bar-row'><span>{row['users']} users</span><div class='track'>"
            f"<div class='bar' style='width:{row[key]/maximum*100:.3f}%'></div></div>"
            f"<b>{row[key]}</b></div>"
            for row in rows
        )
        charts.append(f"<section><h2>{html.escape(name)}</h2>{bars}</section>")
    page = f"""<!doctype html><html lang="en"><meta charset="utf-8"><title>ORTA Lab 8 Load Results</title>
<style>body{{font:15px system-ui,sans-serif;background:#f5f2fa;color:#211b35;padding:30px}}h1{{margin-bottom:5px}}
section{{background:white;border:1px solid #e4ddec;border-radius:14px;padding:20px}}.grid{{display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:16px}}
h2{{font-size:17px}}.bar-row{{display:grid;grid-template-columns:88px 1fr 66px;align-items:center;gap:10px;margin:12px 0}}.track{{background:#eeeaf4;height:16px;border-radius:5px;overflow:hidden}}.bar{{height:100%;background:#7050c9}}b{{text-align:right}}table{{border-collapse:collapse;width:100%;font-size:13px;background:white;margin:20px 0}}th,td{{padding:9px;border:1px solid #e4ddec;text-align:center}}th{{background:#eee8f7}}.scroll{{overflow:auto}}</style>
<h1>ORTA AIU — Laboratory 8 performance results</h1><p>Measured Locust and Docker data • {html.escape(label_dir.name)} • isolated localhost:5174</p>
<div class="scroll"><table><thead><tr>{table_header}</tr></thead><tbody>{table_rows}</tbody></table></div>
<div class="grid">{''.join(charts)}</div><p>CPU is Docker's multicore utilization; it may exceed 100%. Reports include ramp-up time and sampled memory usage.</p></html>"""
    (label_dir / "summary.html").write_text(page, encoding="utf-8")
    print(f"\nSummary saved: {label_dir / 'summary.csv'}")
    print(f"Charts: {label_dir / 'summary.html'}")
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--label", default="baseline", help="Run identifier; existing results are preserved")
    parser.add_argument("--scenario", choices=["all", "5", "20", "50", "100"], default="all")
    args = parser.parse_args()
    if not re.fullmatch(r"[a-zA-Z0-9_-]{1,40}", args.label):
        parser.error("Use a simple alphanumeric report label")
    session = requests.Session()
    session.trust_env = False
    try:
        response = session.get(BASE + "/api/health", timeout=5)
        if response.status_code != 200 or response.json().get("database") != "ready":
            raise RuntimeError("Local test service is not ready")
    finally:
        session.close()
    container = command(COMPOSE + ["ps", "-q", "app"])
    if not container or "\n" in container:
        raise RuntimeError("Expected exactly one isolated Lab 8 app container")
    label_dir = ROOT / ".lab8" / "reports" / "load" / args.label
    label_dir.mkdir(parents=True, exist_ok=True)
    selected = list(SCENARIOS) if args.scenario == "all" else [int(args.scenario)]
    for users in selected:
        run_scenario(label_dir, container, users)
    rows = write_summary(label_dir)
    if any(row["failures"] or row["locust_exit_code"] for row in rows):
        print("Some requests or runs failed. Reports have been retained for analysis.")
        return 1
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (RuntimeError, OSError, subprocess.SubprocessError, requests.RequestException) as error:
        print(f"Load run could not complete: {error}", file=sys.stderr)
        sys.exit(2)
