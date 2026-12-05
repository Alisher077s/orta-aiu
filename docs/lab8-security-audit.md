# Lab 8: dependency and static security audit

## Scope and method

On 2026-12-05, the ORTA AIU local repository was checked with npm audit (all dependencies and production dependencies separately), pip-audit in the isolated Lab 8 Python environment, and Bandit against Python scripts and tests. The npm production-only report reflects npm's dependency classification; the full report remains relevant because local development and the Docker test runtime also use development dependencies. Raw local reports remain in ignored `.lab8/reports/`; no credentials or raw session values are included here.

## Observed vulnerability counts

| Scope | Stage | Total | Critical | High | Moderate | Low |
|---|---|---:|---:|---:|---:|---:|
| npm all | Initial | 35 | 3 | 14 | 17 | 1 |
| npm all | Compatible audit fix | 18 | 2 | 10 | 6 | 0 |
| npm all | Targeted upgrades | 8 | 0 | 0 | 8 | 0 |
| npm production | Initial | 6 | 1 | 3 | 2 | 0 |
| npm production | Compatible audit fix | 3 | 1 | 2 | 0 | 0 |
| npm production | Targeted upgrades | 0 | 0 | 0 | 0 | 0 |

The first step used `npm audit fix` without force. Targeted upgrades then updated Next.js to 16.5.0; React, React DOM and React Server DOM Webpack to 19.3.1; Zod to 4.6.7; the Miniflare Sharp override to 0.35.6; and the related Vite, Vinext and Cloudflare development stack. Peer-dependency resolution discovered that Wrangler 4.171.0 required Workers Types 5 rather than 4. The matching 5.20261203.1 version was installed instead of bypassing npm's compatibility checks.

The full npm audit count fell by 27 of 35 (77.1%). No critical or high findings remained in either npm report, and npm reported zero findings in its production-only scope.

Python pip was upgraded in `.lab8/venv` from 24.0 to 26.3. The initial pip-audit output listed 12 entries corresponding to six unique advisory IDs, all associated with pip. The follow-up listed 61 dependencies, no findings and no skipped packages.

## Residual findings and limitations

The final full npm report still lists eight moderate package findings grouped into two dependency chains:
- Drizzle Kit → esbuild-kit loader/core utilities → esbuild ([advisory](https://github.com/advisories/GHSA-67mh-4wv8-2f99)).
- Vinext → @vercel/og → satori → fflate ([advisory](https://github.com/advisories/GHSA-px8p-9vwx-vf98)).

The audit tool's suggested forced fixes would downgrade Drizzle Kit to 0.18.1 and Vinext to 0.2.1, outside the current dependency ranges. Those breaking changes were not applied. The remaining dependencies should be monitored and reevaluated when compatible fixes are available. The isolated Lab 8 server uses a localhost-only host port and synthetic data; this does not remove the upstream risks.

Bandit returned seven low-severity findings, zero medium/high findings and no scan errors. The findings were reviewed rather than suppressed:

| Finding | Count | Review |
|---|---:|---|
| B404 / B603 | 3 | Load harness imports subprocess and executes argument lists for Docker/Locust; no shell interpolation is used. |
| B105 | 1 | Deliberately invalid synthetic password in a negative authentication test. |
| B311 | 3 | Non-cryptographic random selection of existing synthetic sessions, pages and project IDs for load simulation, not secret generation. |

## Regression checks

After the targeted upgrades, TypeScript checking, all 214 Node tests and the framework build succeeded. The build emitted upstream chunk/sourcemap warnings but completed. The isolated Docker image rebuilt, the container became healthy, and all 32 Python HTTP integration/security tests passed.

## Reproduction

Run `npm audit --json` and `npm audit --omit=dev --json`, capturing the initial, intermediate and final reports with the filenames expected by `scripts/lab8-audit-summary.py --comparison`. Use `pip-audit --local --format json` in the Lab 8 virtual environment for the Python scan, and `bandit -r scripts tests/lab8 tests/load -s B101 -f json` for the static scan. The B101 exclusion permits assertions in the automated test suites. Audits can return a nonzero exit status when findings exist.

These results are point-in-time findings from the specified tools. They do not establish that ORTA AIU is free of vulnerabilities or ready for unrestricted public deployment.
