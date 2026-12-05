// HIP port of reduce_sum.cu after hipify-perl plus the manual warp-size fixes.
// Build on AMD: hipcc -O3 --offload-arch=gfx942 reduce_sum.hip.cpp -o reduce_sum   (gfx942 = MI300X, gfx950 = MI355X)
#include <cstdio>
#include <cstdlib>
#include <hip/hip_runtime.h>

#define CHECK(call) do { hipError_t e = (call); if (e != hipSuccess) { \
  printf("HIP error %s at %s:%d\n", hipGetErrorString(e), __FILE__, __LINE__); exit(1); } } while (0)

// Portable version: no warp-size assumption, 64-bit lane masks as HIP requires.
// The *_sync warp built-ins are on by default from ROCm 7.0; on older ROCm versions compile with
// -DHIP_ENABLE_WARP_SYNC_BUILTINS.
constexpr unsigned long long kAllLanes = ~0ull;

__global__ void reduce_sum(const float* in, float* out, int n) {
  __shared__ float warp_sums[1024 / 32];        // enough slots for any warp size >= 32
  float v = 0.f;
  for (int i = blockIdx.x * blockDim.x + threadIdx.x; i < n; i += gridDim.x * blockDim.x) v += in[i];
  for (int offset = warpSize / 2; offset > 0; offset >>= 1)   // 32 lanes on NVIDIA, 64 on AMD CDNA
    v += __shfl_down_sync(kAllLanes, v, offset);
  int lane = threadIdx.x % warpSize, warp = threadIdx.x / warpSize;
  if (lane == 0) warp_sums[warp] = v;
  __syncthreads();
  int warps = (blockDim.x + warpSize - 1) / warpSize;
  if (warp == 0) {
    v = (lane < warps) ? warp_sums[lane] : 0.f;
    for (int offset = warpSize / 2; offset > 0; offset >>= 1) v += __shfl_down_sync(kAllLanes, v, offset);
    if (lane == 0) atomicAdd(out, v);
  }
}

int main() {
  const int n = 1 << 24;
  float *h = (float*)malloc(n * sizeof(float)), *d_in, *d_out, result = 0.f;
  for (int i = 0; i < n; ++i) h[i] = 1.0f;                   // expected sum = n
  CHECK(hipMalloc(&d_in, n * sizeof(float)));
  CHECK(hipMalloc(&d_out, sizeof(float)));
  CHECK(hipMemcpy(d_in, h, n * sizeof(float), hipMemcpyHostToDevice));
  CHECK(hipMemset(d_out, 0, sizeof(float)));
  hipEvent_t start, stop;
  CHECK(hipEventCreate(&start)); CHECK(hipEventCreate(&stop));
  CHECK(hipEventRecord(start));
  reduce_sum<<<1024, 256>>>(d_in, d_out, n);
  CHECK(hipEventRecord(stop)); CHECK(hipEventSynchronize(stop));
  float ms = 0.f; CHECK(hipEventElapsedTime(&ms, start, stop));
  CHECK(hipMemcpy(&result, d_out, sizeof(float), hipMemcpyDeviceToHost));
  printf("sum = %.0f (expected %d) %s · %.3f ms · %.0f GB/s\n", result, n,
         result == (float)n ? "OK" : "WRONG", ms, n * sizeof(float) / ms / 1e6);
  hipFree(d_in); hipFree(d_out); free(h);
  return result == (float)n ? 0 : 1;
}
