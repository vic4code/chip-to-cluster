// One line per pictured step. Variant lines take their inputs from the scene's own controls.
const lessonTraces = {
  cpu: [
    "dispatch(A)        # B is ready",
    "block(A, reply); dispatch(B)",
    "wake(A); dispatch(A) when CPU is free",
  ],
  "context-switch": [
    "run(A.registers, A.pc)",
    "save(A); restore(B)",
    "save(B); restore(A)",
  ],
  openbot: [
    "client.send(prompt)",
    "tool_call = model.plan(prompt)",
    "wake(worker); wait_for_cpu()",
    "result = tool.run(arguments)",
    "client.send(result)",
    "for chunk in stream: display(chunk)",
    "finish_display()",
  ],
  gpu: [
    "request = network.receive()",
    "tokens = tokenize(request.prompt)",
    "runtime.enqueue(tokens)",
    "prefill(prompt); decode_tokens()",
    "stream(output_tokens)",
  ],
  stack: [
    "out = matmul(a, b)",
    "stream.enqueue(kernel)",
    "submit(queue, kernel)",
    "device.execute(kernel)",
    "wait_for_completion(); read(out)",
    c => c.vendor === "amd" ? "kernel_module = amdgpu" : "compare_module(nvidia, nvdriver)",
  ],
  "memory-precision": [
    c => `fits = 12 GB ≤ ${c.mem} GB`,
    c => `ideal_time = 4 GB / ${c.bw} GB/s`,
    c => c.fmt === "int4" ? "storage = 2 B packed + 2 B scale" : "storage = 4 × 2 B",
    "sum = dot(weights, x, accum=FP32)",
    c => c.part === "split" ? "instances = partition(device, 3)" : "instances = [whole_device]",
  ],
  "prefill-decode": [
    "prompt = tokenize(input)",
    "logits, kv = prefill(prompt)",
    "first = select(logits.last)",
    "next, kv = decode(first, kv)",
    "next, kv = decode(next, kv)",
    c => `compare_bottlenecks(batch=${c.batch})`,
  ],
  "gpu-links": [
    "own_hbm = HBM[rank]",
    "local_value = own_hbm.read()",
    c => c.vendor === "amd" ? "RCCL.all_reduce(SUM)" : "NCCL.all_reduce(SUM)",
    "received = exchange(local_value)",
    "own_hbm.store(local_value + received)",
    "speedup = time_one / time_two",
  ],
  "ai-software-stack": [
    c => c.vendor === "amd" ? "out = transformer_block(x)  # PyTorch / Primus" : "out = transformer_block(x)  # PyTorch / NeMo",
    c => c.vendor === "amd" ? "aiter.fused_attn_moe(x)     # CK / Triton" : "te.fused_attn_gemm(x)       # CUTLASS / Triton",
    c => c.vendor === "amd" ? "hipblaslt_gemm(); rccl.all_reduce()" : "cublaslt_gemm(); nccl.all_reduce()",
    c => c.vendor === "amd" ? "hipStream.enqueue(kernel)   # ROCr → amdgpu" : "cudaStream.enqueue(kernel)  # libcuda → nvidia.ko",
    c => c.vendor === "amd" ? "matrix_cores.run(HBM); xGMI.sync()" : "tensor_cores.run(HBM); nvlink.sync()",
  ],
  "model-parallelism": [
    c => c.dpMode === "fsdp" ? "fsdp.all_gather(W); backward(); reduce_scatter(g)" : "ddp.forward(batch_shard); all_reduce(grads)",
    c => c.vendor === "amd" ? "y = row_gemm(col_gemm(x, W0)); rccl.all_reduce(y)" : "y = row_gemm(col_gemm(x, W0)); nccl.all_reduce(y)",
    "stage0.send(act) → stage1.recv(act)  # micro-batches",
    "ring_attn.step(q_shard, kv_chunk); pass_kv_next()",
    c => c.vendor === "amd" ? "router.all_to_all(tokens, backend=RCCL_rocSHMEM)" : "router.all_to_all(tokens, backend=DeepEP_NVSHMEM)",
  ],
  "training-optimization": [
    "state = weights + grads + adam_fp32 + acts  # OOM on 1 GPU",
    c => c.vendor === "amd" ? "shard(TP=xGMI, PP=nodes, DP=FSDP)" : "shard(TP=NVLink, PP=nodes, DP=FSDP)",
    c => c.vendor === "amd" ? "dispatch_moe(CP, EP, backend=RCCL_rocSHMEM)" : "dispatch_moe(CP, EP, backend=DeepEP_NVSHMEM)",
    c => c.prec === "lowp"
      ? (c.vendor === "amd" ? "primus_turbo.gemm(FP8_MXFP4, master=FP32)" : "te.gemm(FP8_NVFP4, master=FP32)")
      : "amp.gemm(BF16, master=FP32)",
    c => c.vendor === "amd" ? "primus_safe.orchestrate(pretrain, rl, recover)" : "nemo.orchestrate(pretrain, nemo_rl)",
  ],
  "inference-optimization": [
    c => c.qfmt === "nvfp4"
      ? (c.vendor === "amd" ? "quark.requantize_online(NVFP4 → MXFP4)" : "modelopt.quantize(NVFP4, block=16, scale=E4M3)")
      : (c.vendor === "amd" ? "quark.quantize(MXFP4, block=32, scale=E8M0)" : "modelopt.quantize(MXFP4, block=32, scale=E8M0)"),
    c => c.vendor === "amd" ? "sglang.load(aiter_ck_fused, hip_graph=True)" : "trt_llm.build(fused_mla_moe, cuda_graph=True)",
    c => c.vendor === "amd" ? "batch.add_inflight(); radix_kv.reuse_prefix()" : "batch.add_inflight(); paged_kv.reuse_prefix()",
    c => c.vendor === "amd" ? "kv = prefill_pool.run(p); mooncake.send(kv, decode)" : "kv = prefill_pool.run(p); nixl.send(kv, decode)",
    c => c.vendor === "amd" ? "router.send_warm_kv(); spec_decode.verify()" : "dynamo.route_warm_kv(); eagle3.verify()",
  ],
  "gpu-packages": [
    "capacity = 8 * 24  # GB: MI300X HBM3 stacks × size",
    "capacity = 8 * 36  # GB: MI355X HBM3E stacks × size",
    "nvswitch.any_to_any(8)  |  xgmi.full_mesh(8, links=7)",
    "rack.scale_up_domain(gpus=72)  # NVL72 | Helios",
  ],
  "slurm-cluster": [
    "sbatch --nodes=2 --gpus-per-node=8 --ntasks-per-node=8 train.sh",
    c => c.vendor === "amd" ? "gres.conf: AutoDetect=rsmi; select/cons_tres" : "gres.conf: AutoDetect=nvml; select/cons_tres",
    c => c.vendor === "amd" ? "srun apptainer exec --rocm pytorch.sif python train.py" : "srun --container-image=nvcr.io#nvidia/pytorch:<tag> python train.py",
    c => c.vendor === "amd" ? "rccl.all_reduce(grads)  # xGMI + RoCEv2 RDMA" : "nccl.all_reduce(grads)  # NVLink + InfiniBand RDMA",
    c => c.vendor === "amd" ? "rvs -c $RVS_CONF/gst_single.conf || scontrol update nodename=$HOST state=drain reason=rvs" : "dcgmi diag -r 2 || scontrol update nodename=$HOST state=drain reason=dcgm",
  ],
  "cluster-optimization": [
    c => c.bind === "bad" ? "srun python train.py  # unbound: crosses sockets" : "srun --cpu-bind=map_ldom:0*4,1*4 python train.py",
    "nic[k] = rail[k]  # GPU k → NIC k → leaf k",
    c => c.vendor === "amd" ? "srun --mpi=pmix all_reduce_perf -b 8 -e 8G -g 1  # rccl-tests MPI=1" : "srun --mpi=pmix all_reduce_perf -b 8 -e 8G -g 1  # nccl-tests MPI=1",
    "DDP(model, bucket_cap_mb=25)  # all-reduce overlaps backward",
    "ckpt_every = sqrt(2 * ckpt_min * mtbf_min)  # ≈ 44 min (illustrative)",
  ],
};
