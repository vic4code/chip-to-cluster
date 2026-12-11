#!/usr/bin/env python3
"""Measure TTFT, TPOT and throughput of any OpenAI-compatible server (vLLM, SGLang, TGI ...).

Standard library only, so it runs from a laptop against a GPU server. For the official tool use
`vllm bench serve`; this script exists so you can see exactly how each number is computed.

  python bench_client.py --url http://GPU_HOST:8000 --model Qwen/Qwen2.5-0.5B-Instruct \
      --concurrency 1,4,16 --requests 32 --max-tokens 128

Definitions (the same ones you quote in a POC report):
  TTFT  time to first token: request sent -> first streamed token (prefill + queueing)
  TPOT  time per output token after the first: (end - first token) / (tokens - 1)   (decode speed)
  E2E   whole request latency
  throughput  total output tokens / wall time across all concurrent requests
"""

import argparse
import json
import statistics
import threading
import time
import urllib.request


def one_request(url, model, prompt, max_tokens, results):
    body = json.dumps(
        {
            "model": model,
            "prompt": prompt,
            "max_tokens": max_tokens,
            "temperature": 0,
            "stream": True,
            "ignore_eos": True,  # ignore_eos: vLLM/SGLang extension
        }
    ).encode()
    req = urllib.request.Request(
        url + "/v1/completions", data=body, headers={"Content-Type": "application/json"}
    )
    t0 = time.perf_counter()
    first = None
    tokens = 0
    with urllib.request.urlopen(req, timeout=600) as resp:
        for raw in resp:  # server-sent events: "data: {...}\n\n"
            line = raw.decode().strip()
            if not line.startswith("data:"):
                continue
            data = line[5:].strip()
            if data == "[DONE]":
                break
            chunk = json.loads(data)
            if chunk["choices"][0].get("text"):
                tokens += 1  # one streamed chunk is roughly one token
                if first is None:
                    first = time.perf_counter()
    end = time.perf_counter()
    if tokens == 0:
        raise RuntimeError(
            "no tokens streamed"
        )  # count as a failure, not a 0-token sample
    results.append(
        {
            "ttft": first - t0,
            "e2e": end - t0,
            "tokens": tokens,
            "tpot": (end - first) / max(tokens - 1, 1),
        }
    )


def run_level(url, model, concurrency, n, prompt, max_tokens):
    results, errors, queue = [], [], list(range(n))
    lock = threading.Lock()

    def worker():
        while True:
            with lock:
                if not queue:
                    return
                queue.pop()
            try:
                one_request(url, model, prompt, max_tokens, results)
            except Exception as e:  # count failures instead of hiding them
                errors.append(repr(e))

    t0 = time.perf_counter()
    threads = [threading.Thread(target=worker) for _ in range(concurrency)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    wall = time.perf_counter() - t0
    if errors:
        print(
            f"{concurrency:>5}  {len(errors)} of {n} requests failed, e.g. {errors[0]}"
        )
    if not results:
        return

    # inclusive: percentiles stay within the observed values (no extrapolated tail)
    def p(key, q):
        if len(results) == 1:
            return results[0][key]
        values = [r[key] for r in results]
        return statistics.quantiles(values, n=100, method="inclusive")[q - 1]

    total_tokens = sum(r["tokens"] for r in results)
    print(
        f"{concurrency:>5}{p('ttft', 50) * 1e3:>10.0f}{p('ttft', 99) * 1e3:>10.0f}"
        f"{p('tpot', 50) * 1e3:>10.1f}{p('tpot', 99) * 1e3:>10.1f}{total_tokens / wall:>12.1f}"
    )


def main():
    ap = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    ap.add_argument("--url", default="http://localhost:8000")
    ap.add_argument("--model", required=True)
    ap.add_argument("--concurrency", default="1,4,16")
    ap.add_argument(
        "--requests", type=int, default=32, help="requests per concurrency level"
    )
    ap.add_argument(
        "--input-words",
        type=int,
        default=512,
        help="prompt length (words, roughly tokens)",
    )
    ap.add_argument("--max-tokens", type=int, default=128)
    args = ap.parse_args()
    prompt = " ".join(["benchmark"] * args.input_words)
    print(
        f"{args.url} · {args.model} · ~{args.input_words} input words · {args.max_tokens} output tokens"
    )
    print(
        f"{'conc':>5}{'TTFT p50':>10}{'TTFT p99':>10}{'TPOT p50':>10}{'TPOT p99':>10}{'tok/s total':>12}"
    )
    print(f"{'':>5}{'(ms)':>10}{'(ms)':>10}{'(ms)':>10}{'(ms)':>10}")
    for c in [int(x) for x in args.concurrency.split(",")]:
        run_level(
            args.url, args.model, c, max(args.requests, c), prompt, args.max_tokens
        )
    print(
        "Higher concurrency: total tok/s goes up (batching) while TPOT and TTFT get worse - "
        "pick the point that still meets the SLA."
    )


if __name__ == "__main__":
    main()
