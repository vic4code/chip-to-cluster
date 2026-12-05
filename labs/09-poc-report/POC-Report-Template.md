# POC Report: <workload> on <platform>

> One-page template. Replace every `<...>`. Keep raw logs and scripts in an appendix so the customer can reproduce each number.

## 1. Summary (read this first)

| Item | Result |
| --- | --- |
| Goal agreed with the customer | <e.g. serve model X at TTFT p99 < 1 s and TPOT p99 < 50 ms> |
| Outcome | <met / partly met / not met> |
| Goodput at the SLA | <tok/s per server> vs baseline <tok/s per server> |
| Cost per 1M output tokens | <USD> vs baseline <USD> (method in section 5) |
| Accuracy vs reference | <metric, delta, pass/fail threshold> |
| Open issues | <ticket IDs and owners> |

## 2. Success criteria (written before testing)

- Model and precision: <model, BF16 / FP8 / MXFP4>
- Traffic: <input length distribution, output length, concurrency or request rate>
- SLA: <TTFT p99, TPOT p99, error rate>
- Accuracy gate: <benchmark or customer golden set, allowed drop>

## 3. Environment

| | Candidate | Baseline |
| --- | --- | --- |
| Server and GPUs | <model, count, HBM> | <...> |
| CPU, memory, network | <...> | <...> |
| Driver / ROCm or CUDA version | <...> | <...> |
| Framework and engine version | <PyTorch, vLLM / SGLang, container tag> | <...> |
| Key settings | <TP, max batch, KV dtype, flags> | <...> |

## 4. Method and results

1. **Sanity check:** GEMM TFLOPS and memory bandwidth vs spec (`labs/02-microbench`), <% of peak>.
2. **Collectives:** all-reduce busbw (`rccl-tests` / `nccl-tests` or `labs/05-distributed`), <GB/s> vs link speed.
3. **Workload sweep:** concurrency 1 → SLA break (`labs/08-inference-bench` or `vllm bench serve`).

| Concurrency | TTFT p50 / p99 (ms) | TPOT p50 / p99 (ms) | Throughput (tok/s) | Meets SLA |
| --- | --- | --- | --- | --- |
| <1> | | | | |
| <...> | | | | |

4. **Tuning log:** what changed, why, and the effect (one line each).
5. **Profiling evidence:** top kernels and the bottleneck (compute / memory / communication / idle), with the trace file name.

## 5. Cost model

- Inputs: CapEx per server, depreciation years, power kW, PUE, USD per kWh, utilization, measured goodput.
- Output of `labs/09-poc-report/tco.py`: cost per 1M tokens, tok/s per kW, servers needed for the peak demand.
- State every assumption and who provided it (bid desk, customer facility team).

## 6. Risks, open issues and next steps

| Issue | Impact | Workaround | Ticket | Owner | ETA |
| --- | --- | --- | --- | --- | --- |
| <missing fused op for X> | <-30% decode> | <Triton kernel> | <ID> | <team> | <date> |

## Appendix

- Exact commands, container tags, config files, raw benchmark logs, trace files.
