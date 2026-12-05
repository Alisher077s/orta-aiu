"""Summarize local dependency and static security reports without printing secrets."""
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


def main():
    npm_summary("npm-audit.json", "npm audit (all dependencies)")
    npm_summary("npm-audit-runtime.json", "npm audit (production dependencies)")
    pip_summary()
    bandit_summary()
    print("\nFindings require review; audit tools do not prove the absence of vulnerabilities.")


if __name__ == "__main__":
    main()
