# Lab 8: performance experiment — local server runtime

## Environment and method

The measurements were taken on the student's MacBook Air using an isolated Docker container bound to localhost:5174 and the same 24 synthetic projects. The primary ORTA container was stopped. Locust used read-only project list/detail, student dashboard, community state and health requests, with two synthetic authenticated sessions and a random 0.4–1.2 second think time. Each run included its initial ramp-up. Each series ran 5 (60 s), 20 (120 s), 50 (180 s) and 100 (180 s) virtual users in that order.

The baseline used the Vite development server. The second series used the prebuilt Worker through Wrangler's local runtime, not a deployed Cloudflare service. Both modes passed the HTTP functional checks; the built mode passed all 32 Python tests. See the CSV data files in [lab8-results](./lab8-results/).

## Results

| VUs | Runtime | Requests | Errors | Avg ms | P95 ms | RPS | Avg CPU % | Peak RAM MiB |
|---:|---|---:|---:|---:|---:|---:|---:|---:|
| 5 | Vite dev | 362 | 0 | 33.56 | 50.0 | 6.06 | 20.05 | 1308.67 |
| 20 | Vite dev | 2935 | 0 | 22.09 | 39.0 | 24.48 | 42.36 | 1679.36 |
| 50 | Vite dev | 10922 | 0 | 20.59 | 43.0 | 60.72 | 77.46 | 1899.52 |
| 100 | Vite dev | 21134 | 0 | 53.42 | 170.0 | 117.39 | 136.22 | 2257.92 |
| 5 | Built Worker | 363 | 0 | 22.99 | 47.0 | 6.06 | 20.43 | 587.9 |
| 20 | Built Worker | 2919 | 0 | 18.75 | 39.0 | 24.38 | 46.47 | 1052.67 |
| 50 | Built Worker | 10911 | 0 | 20.57 | 56.0 | 60.67 | 87.67 | 1710.08 |
| 100 | Built Worker | 19689 | 0 | 113.9 | 420.0 | 109.48 | 177.22 | 2598.91 |


## Interpretation and decision

- Both runs experienced zero failed requests. These are results for an educational local workload, not a guarantee of production capacity.
- At 5 VUs the built Worker reduced peak memory by 55.1%; at 20 VUs it reduced peak memory by 37.3%.
- At 100 VUs, the built Worker increased P95 from 170 to 420 ms, increased average response time from 53.42 to 113.9 ms, raised mean CPU from 136.22% to 177.22%, and reduced throughput from 117.39 to 109.48 req/s. Docker CPU percentages can exceed 100% on multicore systems.
- Therefore the built Worker is retained as an optional local runtime, but Vite mode remains the default in this test environment. A smaller RAM footprint under light load does not justify the observed tail-latency regression at 100 VUs.
- The runs were sequential and not repeated enough to establish statistical confidence. The measurements identify a useful candidate for further profiling; they do not by themselves identify the cause of the regression.

## Reproduce

The default test runtime uses Vite. Use `ORTA_RUN_BUILT=1 docker compose -f compose.lab.yaml -p orta-lab8 up --build -d --wait` for the optional built Worker. Run `python scripts/lab8-run-load.py --label <new-label> --scenario all` using the prepared Lab 8 Python environment and fixture. Prior reports are preserved.

## Follow-up: batch database reads in Vite mode

After the runtime experiment, the Vite configuration was retained and the application reduced separate database round trips. The student dashboard uses one batch of five SQL reads, the admin dashboard one batch of eight, the paginated project list one batch of two, and the community state batches six related reads. The health probe checks both tables in one SQL statement. Session lookups explicitly select safe profile fields instead of fetching password hashes or avatar payloads.

All 214 Node tests and all 32 Python HTTP tests passed before the follow-up load run. Two 180-second scenarios were repeated on the same local test data and workload. The follow-up was run in order 50 then 100 users (without the baseline's preceding 5- and 20-user stages), so the 50-user comparison may include different warm-up effects.

| VUs | Metric | Baseline Vite | Batched Vite |
|---:|---|---:|---:|
| 50 | Requests | 10922 | 10914 |
| 50 | Avg latency (ms) | 20.59 | 23.07 |
| 50 | P95 (ms) | 43 | 46 |
| 50 | Req/s | 60.72 | 60.69 |
| 50 | Avg CPU (%) | 77.46 | 76.42 |
| 50 | Peak RAM (MiB) | 1899.52 | 1838.08 |
| 100 | Requests | 21134 | 21730 |
| 100 | Avg latency (ms) | 53.42 | 29.31 |
| 100 | P95 (ms) | 170 | 77 |
| 100 | P99 (ms) | 370 | 150 |
| 100 | Req/s | 117.39 | 120.82 |
| 100 | Avg CPU (%) | 136.22 | 115.16 |
| 100 | Peak RAM (MiB) | 2257.92 | 2116.61 |

Both follow-up scenarios had zero failed requests. At 100 users the observed mean latency was 45.1% lower, P95 was 54.7% lower, throughput was 2.9% higher and mean CPU was 15.5% lower. At 50 users mean latency was approximately 12% higher, while CPU and peak RAM were slightly lower. These are measurements from a single local run per scenario; further repeats are required for statistical confidence. The batched implementation is retained because it reduces round trips, maintains access controls and produced a substantially better observed result at the higher load.

Raw summary: [DB batch run CSV](./lab8-results/db-batched.csv).
