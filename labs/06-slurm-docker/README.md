# Lab 06 · Docker 裡的 Slurm 叢集

## 目標

在自己電腦上用 3 個容器搭一個迷你 Slurm 叢集（1 個 controller + 2 個運算節點），練習 HPC 客戶每天在做的事：送多節點工作、看佇列、工作被搶占後從 checkpoint 接續、把壞掉的節點下線。

## 對應的面試技能

- `sbatch` / `srun` / `squeue` / `sinfo` / `scontrol`
- 多節點 PyTorch：`MASTER_ADDR`、rendezvous、每個 rank 怎麼拿到編號
- 容錯：`--requeue`、`--signal`、原子寫入 checkpoint、`SLURM_RESTART_COUNT`
- 維運：節點健康檢查失敗時 drain、修好後 resume

## 檔案

| 檔案 | 用途 |
| --- | --- |
| `Dockerfile`、`entrypoint.sh` | Debian trixie + Slurm 24.11 + munge + CPU 版 PyTorch |
| `slurm.conf`、`cgroup.conf` | 2 個節點 `c[1-2]`、`select/cons_tres`；註解說明真實 GPU 叢集要改哪些設定 |
| `cluster.sh` | `up` 建立、`shell` 進 controller、`down` 全部刪除 |
| `allreduce.sbatch` | 2 節點 × 2 rank，用 torchrun 跑 Lab 05 的 all-reduce |
| `train.sbatch`、`train_ckpt.py` | 2 節點 DDP 訓練，每 10 步存 checkpoint，可被 requeue 後接續 |

整個 repo 掛在每個容器的 `/work`，模擬叢集的共用檔案系統。輸出寫到 `out/`（已 git-ignore）。

## 步驟

```sh
./cluster.sh up          # 第一次要 build image，幾分鐘
./cluster.sh shell       # 進到 controller，以下指令都在這裡打
sinfo                    # 兩個節點 idle

# 1. 多節點 all-reduce
sbatch allreduce.sbatch
squeue                   # 看工作狀態
cat out/allreduce-*.out

# 2. 搶占與接續：送出訓練，跑到一半送 SIGUSR1（等同時間快到時 Slurm 的預告）
sbatch train.sbatch      # 記下 job id，例如 2
sleep 25; scancel --signal=USR1 2
squeue                   # 狀態變成 PD (BeginTime)：被 requeue 的工作約 2 分鐘後才會重新開始
cat out/train-2.out      # 最後會看到 resumed from step N 與 training finished

# 3. 節點維運
scontrol update nodename=c2 state=drain reason="dcgm diag failed (demo)"
sinfo -R                 # 看下線原因
sbatch allreduce.sbatch; squeue    # 要 2 個節點的工作會卡在 PD
scontrol update nodename=c2 state=resume

exit
./cluster.sh down        # 練習完一定要關
```

## 參考輸出（Apple Silicon Mac，Docker）

送出前故意放了一個舊的 `ckpt.pt`，第一次執行（restart count 0）會先刪掉它從 step 0 開始；跑到 step 30 後送 SIGUSR1：

```
start · job 1 · restart count 0 · nodes c[1-2]
step   10  loss 7.014  (4 ranks, rank 0 on c1)
step   20  loss 7.049  (4 ranks, rank 0 on c1)
step   30  loss 6.955  (4 ranks, rank 0 on c1)
SIGUSR1: checkpoint saved at step 31, requeueing the job
start · job 1 · restart count 1 · nodes c[1-2]
resumed from step 31 (/work/labs/06-slurm-docker/out/ckpt.pt)
step   40  loss 6.873  (4 ranks, rank 0 on c1)
...
step  120  loss 5.707  (4 ranks, rank 0 on c1)
training finished
```

（Slurm 自己的 `srun:`、`slurmstepd:` 訊息已省略，例如 `*** JOB 1 ON c1 CANCELLED ... DUE TO JOB REQUEUE ***`。）

Drain 練習時，等待中的工作原因會顯示 `(Nodes required for job are DOWN, DRAINED or reserved for jobs in higher priority partitions)`；resume 之後立刻開始執行。

## 兩個常被問的細節

- **為什麼 `train.sbatch` 不用 torchrun？** `--signal=USR1@60` 的訊號會送到 srun 啟動的行程。如果中間隔一層 torchrun，訊號會打到 launcher 而不是訓練行程。所以這裡讓 srun 每個 rank 起一個 task，程式自己把 `SLURM_PROCID`、`SLURM_NTASKS`、`SLURM_LOCALID` 對應成 `RANK`、`WORLD_SIZE`、`LOCAL_RANK`。all-reduce 那支不需要訊號，就用 torchrun 示範另一種寫法。
- **checkpoint 為什麼先寫 `.tmp` 再 `os.replace`？** 寫到一半被砍掉時，舊的 checkpoint 還是完整的。rename 在同一個檔案系統上是原子操作。
- **checkpoint 裡存了什麼？** 模型、optimizer、步數，以及每個 rank 的資料抽樣狀態（generator state），接續後不會重看已訓練過的 batch。重新 `sbatch`（restart count 為 0）會先刪掉舊 checkpoint 從頭開始；只有被 requeue 的那次會接續。

## 跟真實 GPU 叢集的差別

本 lab 為了在 Docker 裡跑，關掉了 cgroup 與 task affinity（`CgroupPlugin=disabled`、`TaskPlugin=task/none`）。真實叢集會用：

- `GresTypes=gpu` 與 `gres.conf`（AMD 用 `AutoDetect=rsmi`，NVIDIA 用 `AutoDetect=nvml`）、`--gpus-per-node=8`
- `TaskPlugin=task/cgroup,task/affinity` 把 rank 綁到靠近 GPU 與網卡的 CPU 核心（NUMA）
- 健康檢查（例如 NHC、DCGM 或 AMD 的 RVS / AGFHC）失敗時自動 drain
- 容器：Pyxis + Enroot，或 Apptainer

## 面試時怎麼講

> 「我在 Docker 裡搭過 Slurm 叢集練習。多節點訓練用 `scontrol show hostnames` 拿第一個節點當 `MASTER_ADDR`；長時間訓練一定開 `--requeue` 和 `--signal=USR1@60`，收到訊號就原子寫入 checkpoint 再 `scontrol requeue`，重啟後從 checkpoint 接續。節點健康檢查失敗就 drain，讓排程器不再派工作給它，修好再 resume。」

## 延伸練習

1. 把 `--every` 改大，算算看被搶占時平均會浪費多少步（Young 公式：最佳間隔 ≈ √(2 × 存檔時間 × MTBF)）。
2. 在 `slurm.conf` 加第二個 partition，限制最長執行時間，送一個超時的工作看會發生什麼。
3. 開 `AccountingStorageType` 接 slurmdbd，用 `sacct` 看工作歷史。
