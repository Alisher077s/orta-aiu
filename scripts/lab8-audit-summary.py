"""Summarize local dependency and static security reports without printing secrets."""
import argparse
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REPORTS = ROOT / ".lab8" / "reports"


def read_report(name):
    path = REPORTS / name
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        print(f"{name}: missing or invalid report")
        return None
    return data


def npm_summary(name, label):
    data = read_report(name)
    if not isinstance(data, dict):
        return
    if "error" in data or "metadata" not in data:
        print(f"{label}: registry did not complete an audit")
        return
    print(f"\n{label}")
    print(data["metadata"].get("vulnerabilities", {}))
    for package, result in sorted(data.get("vulnerabilities", {}).items()):
        direct = "direct" if result.get("isDirect") else "transitive"
        fix = result.get("fixAvailable")
        print(f"  {package}: {result.get('severity')} ({direct}), fix available: {bool(fix)}")


def pip_summary():
    data = read_report("pip-audit.json")
    if not isinstance(data, dict) or "dependencies" not in data:
        return
    dependencies = data["dependencies"]
    count = sum(len(package.get("vulns", [])) for package in dependencies)
    skipped = sum("skip_reason" in package for package in dependencies)
    print(f"\nPython dependencies: {len(dependencies)} checked/listed, {count} advisories, {skipped} skipped")
    for package in dependencies:
        for vuln in package.get("vulns", []):
            fixes = ", ".join(vuln.get("fix_versions", [])) or "none listed"
            print(f"  {package.get('name')} {package.get('version')}: {vuln.get('id')}, fixes: {fixes}")


def bandit_summary():
    data = read_report("bandit.json")
    if not isinstance(data, dict) or "results" not in data:
        return
    results = data["results"]
    print(f"\nBandit: {len(results)} findings, {len(data.get('errors', []))} scan errors")
    for severity in ("HIGH", "MEDIUM", "LOW"):
        print(f"  {severity}: {sum(r.get('issue_severity') == severity for r in results)}")
    for result in results:
        # Only metadata is printed; no source snippets or secret values.
        print(f"  {result.get('filename')}:{result.get('line_number')} {result.get('test_id')} {result.get('issue_severity')}")


def comparison():
    print("ORTA AIU | Lab 8 dependency security audit")
    print(f"{'Scope / stage':<30} {'Total':>5} {'Critical':>8} {'High':>5} {'Moderate':>8} {'Low':>5}")
    print("-" * 68)
    complete = True
    for suffix, stage in (("", "baseline"), ("-after", "compatible"), ("-final", "targeted")):
        for scope, filename in (("All", "npm-audit"), ("Production", "npm-audit-runtime")):
            data = read_report(f"{filename}{suffix}.json")
            metadata = data.get("metadata", {}) if isinstance(data, dict) else {}
            counts = metadata.get("vulnerabilities", {})
            keys = ("total", "critical", "high", "moderate", "low")
            if not isinstance(counts, dict) or not all(isinstance(counts.get(k), int) for k in keys):
                print(f"{scope} / {stage}: audit unavailable")
                complete = False
                continue
            values = [counts[k] for k in keys]
            print(f"{scope + ' / ' + stage:<30} {values[0]:>5} {values[1]:>8} {values[2]:>5} {values[3]:>8} {values[4]:>5}")
    print()
    for name, stage in (("pip-audit.json", "baseline"), ("pip-audit-after.json", "updated")):
        data = read_report(name)
        dependencies = data.get("dependencies") if isinstance(data, dict) else None
        if not isinstance(dependencies, list):
            complete = False
            continue
        advisories = [v for p in dependencies for v in p.get("vulns", [])]
        unique = {v["id"] for v in advisories if "id" in v}
        skipped = sum("skip_reason" in p for p in dependencies)
        pip = next((p.get("version") for p in dependencies if p.get("name") == "pip"), "unknown")
        print(f"Python / {stage}: pip {pip}, {len(set(unique))} unique advisory IDs, {len(advisories)} entries, {skipped} skipped")
    data = read_report("bandit.json")
    if isinstance(data, dict) and isinstance(data.get("results"), list):
        results = data["results"]
        levels = ", ".join(f"{severity}={sum(r.get('issue_severity') == severity for r in results)}"
                           for severity in ("HIGH", "MEDIUM", "LOW"))
        print(f"Bandit: {levels}, scan errors={len(data.get('errors', []))}")
    else:
        complete = False
    print("Audit reports are point-in-time findings, not a security guarantee.")
    return 0 if complete else 1


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--comparison", action="store_true", help="Compare saved baseline and follow-up audits.")
    if parser.parse_args().comparison:
        return comparison()
    npm_summary("npm-audit.json", "npm audit (all dependencies)")
    npm_summary("npm-audit-runtime.json", "npm audit (production dependencies)")
    pip_summary()
    bandit_summary()
    print("\nFindings require review; audit tools do not prove the absence of vulnerabilities.")


if __name__ == "__main__":
    raise SystemExit(main())
