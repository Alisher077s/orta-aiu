# Lab 8: continuous integration

The [GitHub Actions workflow](../.github/workflows/lab8-ci.yml) runs on pushes to any branch, pull requests and manual dispatch. It uses GitHub-hosted Ubuntu runners with Node.js 24 and Python 3.12. The two independent jobs are:

1. **TypeScript, lint, Node tests and build** — install from the committed npm lockfile, check TypeScript/ESLint, execute the system and database tests, build all application environments and enforce npm security thresholds (fail on high/critical findings across all dependencies or moderate and above in production dependencies).
2. **Docker REST integration and security tests** — install the pinned Python test requirements, generate disposable synthetic credentials, build and start the loopback-only Lab 8 environment, wait for health, seed four synthetic accounts, run the real HTTP tests and scan Docker logs for checked secrets. A passing pytest JUnit XML report is retained as a workflow artifact for 14 days.

The workflow needs only read access to repository contents. Checkout credentials are not persisted, no real Claude key or production account is required, and the workflow never deploys the site. Its Docker volumes belong to the ephemeral runner, and are removed during cleanup. **Do not use the CI cleanup command to remove data from your normal local project.**

## Evidence and failure/recovery demonstration

Record the first successful run from the repository's Actions tab. After the initial success, demonstrate the test gate on a temporary branch: introduce a deliberately incorrect assertion in a test, commit and push it, wait for the Node test step to fail, and save the failing run. Then correct or revert that assertion on the same branch, push again, and save the successful run. Do not merge the deliberate failure into main. The actual application behavior and production data do not need to be changed for the demonstration.

The hosted run status, duration and test output must be captured from GitHub Actions after the workflow is pushed; a local pass is not evidence of a completed hosted run.
