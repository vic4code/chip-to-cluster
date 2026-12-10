# Lab 01 · Memory Calculator

## Goal

When a customer asks "How many GPUs does a 70B model need?", you can estimate it with formulas in under 1 minute and clearly explain what each chunk of memory is.

## Interview skills covered

- Training memory: where the 16 bytes per parameter come from, and which chunk ZeRO-1/2/3 each saves
- Inference memory: weights + KV cache, and why long context eats memory
- GPU choice and TCO: how many fewer GPUs, and how much less cross-node traffic, you need with large-HBM cards

## Steps

```sh
python3 mem_calc.py                                  # Default: Llama-3 70B, computes both training and inference
python3 mem_calc.py --model llama3-70b --mode train --dp 8 --zero 1
python3 mem_calc.py --model llama3-70b --mode train --dp 8 --zero 3 --recompute full
python3 mem_calc.py --model llama3-70b --mode infer --weight-dtype fp8 --kv-dtype fp8 --context 32768 --batch 8
python3 mem_calc.py --help                           # Formulas and all parameters
```

No GPU or packages needed, only the Python standard library.

## Reference output (Apple Silicon Mac, Python 3.9, excerpt)

```
Model llama3-70b: 70.6 B parameters, 80 layers, hidden 8192, 64 heads / 8 KV heads

Training · DP=8 TP=1 PP=1 ZeRO-3 · seq 4096 · micro-batch 1 · recompute=selective
  weights            17.6 GB
  grads              17.6 GB
  optimizer         105.9 GB
  activations        91.3 GB
  total             232.5 GB per GPU
  fits with 10% headroom on: MI355X (288 GB)
  (model states without any sharding: 1,130 GB = 16 B x parameters)

Inference · weights bf16 · KV bf16 · 16 sequences x 8192 tokens · TP=1
  weights           141.2 GB
  kv_cache           42.9 GB
  total             184.1 GB per GPU
  fits with 10% headroom on: MI325X (256 GB), MI355X (288 GB)
  KV cache per token: 320 KiB (all layers, one sequence)
  H100    needs at least 3 GPU(s) at this load (10% headroom, before TP overheads)
  MI300X  needs at least 2 GPU(s) at this load (10% headroom, before TP overheads)
  MI355X  needs at least 1 GPU(s) at this load (10% headroom, before TP overheads)
```

(The actual output lists all 6 GPUs.)

## Check it by hand once (interviewers will ask you to do this on a whiteboard)

- **16 B/parameter:** BF16 weights 2 + BF16 gradients 2 + FP32 master weights 4 + Adam m and v at 4 each = 16. 70.6B × 16 B ≈ 1,130 GB.
- **ZeRO-3, DP=8:** 1,130 / 8 ≈ 141 GB (= 17.6 + 17.6 + 105.9).
- **KV cache per token:** 2 (K, V) × 80 layers × 8 KV heads × 128 head_dim × 2 B = 327,680 B = 320 KiB.
- **16 sequences × 8192 tokens:** 320 KiB × 131,072 ≈ 42.9 GB.

## How to say it in an interview

> "First I split it into four chunks: weights, gradients, optimizer state, and activations. Mixed-precision Adam takes 16 bytes per parameter, so a 70B model needs 1.1 TB just for model states. That means you have to shard it with ZeRO-3 or FSDP, and you squeeze activations down with selective recompute. For inference it's weights plus KV cache, and with GQA a 70B model only needs 320 KiB per token. I wrote a small calculator for this. After estimating, I check the real numbers with a profiler, and in practice it usually comes out a few GB higher because of runtime and communication buffers."

## Further exercises

1. Switch `--weight-dtype` to `fp8` or `fp4` and see which GPUs go from "doesn't fit" to "fits".
2. Add an MoE model to `MODELS` (total parameters vs active parameters) and think about which one matters for training memory and which for inference memory.
3. Compare against the memory estimator in the [Ultra-Scale Playbook](https://huggingface.co/spaces/nanotron/ultrascale-playbook). Where do they differ?
