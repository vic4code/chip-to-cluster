// Sum of a large array with a warp-shuffle reduction - written the way much CUDA code is written:
// it silently assumes 32 threads per warp. Build on NVIDIA: nvcc -O3 reduce_sum.cu -o reduce_sum
#include <cstdio>
#include <cstdlib>
#include <cuda_runtime.h>

#define CHECK(call) do { cudaError_t e = (call); if (e != cudaSuccess) { \
  printf("CUDA error %s at %s:%d\n", cudaGetErrorString(e), __FILE__, __LINE__); exit(1); } } while (0)

__global__ void reduce_sum(const float* in, float* out, int n) {
  __shared__ float warp_sums[32];               // assumes at most 1024 / 32 = 32 warps per block
  float v = 0.f;
  for (int i = blockIdx.x * blockDim.x + threadIdx.x; i < n; i += gridDim.x * blockDim.x) v += in[i];
  for (int offset = 16; offset > 0; offset >>= 1)            // assumes warp size 32
    v += __shfl_down_sync(0xffffffff, v, offset);            // 32-bit lane mask
  int lane = threadIdx.x % 32, warp = threadIdx.x / 32;      // assumes warp size 32
  if (lane == 0) warp_sums[warp] = v;
  __syncthreads();
  if (warp == 0) {
    v = (lane < blockDim.x / 32) ? warp_sums[lane] : 0.f;
    for (int offset = 16; offset > 0; offset >>= 1) v += __shfl_down_sync(0xffffffff, v, offset);
    if (lane == 0) atomicAdd(out, v);
  }
}

int main() {
  const int n = 1 << 24;
  float *h = (float*)malloc(n * sizeof(float)), *d_in, *d_out, result = 0.f;
  for (int i = 0; i < n; ++i) h[i] = 1.0f;                   // expected sum = n
  CHECK(cudaMalloc(&d_in, n * sizeof(float)));
  CHECK(cudaMalloc(&d_out, sizeof(float)));
  CHECK(cudaMemcpy(d_in, h, n * sizeof(float), cudaMemcpyHostToDevice));
  CHECK(cudaMemset(d_out, 0, sizeof(float)));
  cudaEvent_t start, stop;
  CHECK(cudaEventCreate(&start)); CHECK(cudaEventCreate(&stop));
  CHECK(cudaEventRecord(start));
  reduce_sum<<<1024, 256>>>(d_in, d_out, n);
  CHECK(cudaEventRecord(stop)); CHECK(cudaEventSynchronize(stop));
  float ms = 0.f; CHECK(cudaEventElapsedTime(&ms, start, stop));
  CHECK(cudaMemcpy(&result, d_out, sizeof(float), cudaMemcpyDeviceToHost));
  printf("sum = %.0f (expected %d) %s · %.3f ms · %.0f GB/s\n", result, n,
         result == (float)n ? "OK" : "WRONG", ms, n * sizeof(float) / ms / 1e6);
  cudaFree(d_in); cudaFree(d_out); free(h);
  return result == (float)n ? 0 : 1;
}
