# Lab 8: continuous integration

The [GitHub Actions workflow](../.github/workflows/lab8-ci.yml) runs on pushes to any branch, pull requests and manual dispatch. It uses GitHub-hosted Ubuntu runners with Node.js 24 and Python 3.12. The two independent jobs are:

1. **TypeScript, lint, Node tests and build** — install from the committed npm lockfile, check TypeScript/ESLint, execute the system and database tests, build all application environments and enforce npm security thresholds (fail on high/critical findings across all dependencies or moderate and above in production dependencies).
2. **Docker REST integration and security tests** — install the pinned Python test requirements, generate disposable synthetic credentials, build and start the loopback-only Lab 8 environment, wait for health, seed four synthetic accounts, run the real HTTP tests and scan Docker logs for checked secrets. A passing pytest JUnit XML report is retained as a workflow artifact for 14 days.

The workflow needs only read access to repository contents. Checkout credentials are not persisted, no real Claude key or production account is required, and the workflow never deploys the site. Its Docker volumes belong to the ephemeral runner, and are removed during cleanup. **Do not use the CI cleanup command to remove data from your normal local project.**

## Evidence and failure/recovery demonstration

Record the first successful run from the repository's Actions tab. After the initial success, demonstrate the test gate on a temporary branch: introduce a deliberately incorrect default dashboard period, commit and push it, wait for the existing Node contract test to fail, and save the failing run. Then correct or revert that code change on the same branch, push again, and save the successful run. Do not merge the deliberate failure into main. The actual application behavior and production data do not need to be changed for the demonstration.

The hosted run status, duration and test output must be captured from GitHub Actions after the workflow is pushed; a local pass is not evidence of a completed hosted run.

## Observed hosted results — 2026-12-06 (Asia/Almaty)

| Run | Branch | Commit | Result | Duration |
|---|---|---|---|---:|
| [#1, original validation](https://github.com/Alisher077s/orta-aiu/actions/runs/47556939501) | main | c472103 | Success | 2m 14s |
| [#2, deliberately introduced regression](https://github.com/Alisher077s/orta-aiu/actions/runs/47557437296) | lab8-ci-demonstration | 049922b | Failure | 2m 41s |
| [#3, reverted regression](https://github.com/Alisher077s/orta-aiu/actions/runs/47557701797) | lab8-ci-demonstration | 1485322 | Success | 2m 37s |

The demonstration changed `dashboardPeriod(null)` in `lib/server/dashboard.ts` from 30 to 7. The existing [Node test step](https://github.com/Alisher077s/orta-aiu/actions/runs/47557437296/job/145790795837) reported 214 tests, 213 passing, one failing, with `7 !== 30` and exit code 1. The build and audit steps in that job were skipped after the test failure. No test expectation was weakened.

The regression was reverted on the same demonstration branch. GitHub Actions automatically ran again and both jobs completed successfully. The main branch was never changed by the intentional regression; the fixed demonstration branch has the same source tree as main at the original CI commit.
