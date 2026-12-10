# Lab 08 · Inference Benchmark: TTFT, TPOT, and Concurrency

## Goal

Measure the TTFT, TPOT, and total throughput of an OpenAI-compatible inference service (vLLM, SGLang, etc.) at different concurrency levels, and find "the maximum throughput that still meets the SLA" (goodput).

## Interview skills covered

- Precise definitions of inference metrics, so you can state them clearly in a POC report
- Why higher concurrency gives more total throughput but makes each user slower (continuous batching)
- Notes §8.2 Q1, Q4, Q9 (inference POC, long context, comparing against a competitor's peak numbers)

## Steps

**No GPU: use the fake server to understand the metrics**

```sh
python3 fake_server.py --port 8000 &
python3 bench_client.py --model fake --concurrency 1,4,16,32 --requests 32 --max-tokens 64
kill %1
```

The fake server simulates continuous batching: a fixed 50 ms prefill, then one token per step, and the more requests in the batch, the slower each step. The numbers are synthetic by design and don't represent any real GPU.

**With a GPU: real vLLM**

```sh
pip install vllm                      # On AMD, use the official ROCm vLLM container
vllm serve Qwen/Qwen2.5-0.5B-Instruct --port 8000 &
python3 bench_client.py --model Qwen/Qwen2.5-0.5B-Instruct --concurrency 1,4,16,64 --requests 64 --max-tokens 128
# Official tool, for cross-checking
vllm bench serve --model Qwen/Qwen2.5-0.5B-Instruct --dataset-name random \
  --random-input-len 512 --random-output-len 128 --max-concurrency 16 --num-prompts 64
```

> **Verification status:** The fake-server version has been run on a Mac; the vLLM version needs a GPU and has not been run in this repo. For `vllm bench serve` parameters, the [vLLM docs](https://docs.vllm.ai/en/latest/cli/bench/serve.html) are authoritative.

## Reference output (fake server, Apple Silicon Mac)

| Concurrency | TTFT p50 | TPOT p50 | Total throughput |
| --- | --- | --- | --- |
| 1 | 70 ms | 14.7 ms | 60 tok/s |
| 4 | 78 ms | 21.8 ms | 168 tok/s |
| 16 | 105 ms | 47.0 ms | 324 tok/s |
| 32 | 140 ms | 79.4 ms | 387 tok/s |

How to read it: if the SLA is TPOT p99 < 50 ms, this "server's" goodput is about 324 tok/s at concurrency 16 (TPOT p99 was 48.9 ms in that run), not the 387 at concurrency 32. p50 / p99 use inclusive percentiles, so they never extrapolate a tail value larger than the actual samples.

## Metric definitions (use these directly in reports)

- **TTFT** (time to first token): request sent → first token received. Includes queueing and prefill; this is the one to watch with long prompts.
- **TPOT** (time per output token): the average gap between tokens after the first one = (end − first token) / (token count − 1). It sets the "typing speed" the user sees.
- **E2E latency**: time for the whole request ≈ TTFT + TPOT × (output length − 1).
- **Throughput**: total output tokens across all requests / wall-clock time.
- **Goodput**: counts only requests that meet the SLA, or the maximum throughput within the SLA. This is the number to use in comparisons for a customer.

Use `ignore_eos` to force every request to generate a fixed length; otherwise the model stopping early makes the results incomparable.

## How to say it in an interview

> "For an inference benchmark I fix the input and output lengths, sweep concurrency from 1 until the SLA breaks, and report TTFT and TPOT at p50 and p99. Total throughput rises with concurrency, but TPOT gets worse, so you take the maximum within the SLA as the goodput. When comparing against a competitor, it has to be the same model, same precision, same input/output distribution, and same SLA, otherwise the numbers mean nothing."

## Further exercises

1. Change `--input-words` from 512 to 4096. How does TTFT change? Which phase is compute-bound?
2. On vLLM, compare goodput across different `--max-num-seqs` values.
3. Plot p99 as well: a good-looking average doesn't mean good tail latency.
