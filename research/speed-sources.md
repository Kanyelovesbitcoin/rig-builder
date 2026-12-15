# Speed and bandwidth sources (checked 2026-12-14)

All pages were read through a summarising fetch tool, not raw HTML, so every number below was read from a model summary of the page. Where two fetches of the same thread overlapped, they agreed (RTX 3090 gpt-oss-20b 161.77 vs 161.95, RTX 4090 221.95 vs 225.22 with a different -ub, M2 Ultra 116.08 both times). Before shipping, spot check anything that surprises you against the thread.

## Benchmark sources (all in `src/data/benchmarks.json`)

| Source | URL | Used for | Exact or inferred |
|---|---|---|---|
| llama.cpp CUDA scoreboard (Llama 2 7B Q4_0, tg128) | https://github.com/ggml-org/llama.cpp/discussions/15013 | 3060 12GB 75.57, 3090 158.16, 4060 Ti 8GB 63.86, 4090 186.21, 5090 290.02, H100 267.81 | tok/s exact. The page was cut at 100k of 109k characters |
| llama.cpp Apple Silicon thread (Llama 2 7B, F16 / Q8_0 / Q4_0) | https://github.com/ggml-org/llama.cpp/discussions/4167 | M1 Max, M2 Ultra, M3 Max, M4 Pro, M4 Max | tok/s exact. Nov 2023 build, so a little low for current llama.cpp |
| llama.cpp ROCm / HIP thread | https://github.com/ggml-org/llama.cpp/discussions/15021 | RX 7900 XTX 167.11, Strix Halo 50.01 (also 7900 XT 116.15, 9070 XT 101.27, MI300X 232.92 not used) | exact |
| llama.cpp Vulkan scoreboard | https://github.com/ggml-org/llama.cpp/discussions/10879 | cross-check only (7900 XTX 182.63, 4090 187.97, 5090 263.63) | exact, not used as a point |
| llama.cpp gpt-oss guide and benchmarks | https://github.com/ggml-org/llama.cpp/discussions/15396 | gpt-oss-20b on 3090, 4090, 5090, M4 Max, M2 Ultra; gpt-oss-120b on M2 Ultra and RTX PRO 6000; offload runs for 3060 and 7900 XT; the "about 30 t/s on a 5090 with --n-cpu-moe 21" line | llama-bench numbers exact. The 7900 XT offload numbers and the 5090 30 t/s are user readings from a web UI ("about"), not llama-bench. Last 16k characters unread |
| DGX Spark llama.cpp thread | https://github.com/ggml-org/llama.cpp/discussions/16578 | gpt-oss-120b on DGX Spark: 45.87 (build 6816), 60.57 (build 6922, Fedora 43, kernel 6.17.1), tg32 | exact |
| Strix Halo llm-bench (lhl) | https://github.com/lhl/strix-halo-testing/blob/main/llm-bench/README.md | gpt-oss-120b 33.7, Qwen3 30B A3B UD-Q4_K_XL 78.0 (Vulkan AMDVLK), Llama 2 7B Q4_0 47.7 to 51.9 | exact. Mid 2025 builds. A Framework forum post quotes 54.84 for gpt-oss-120b on a newer Vulkan build (https://community.frame.work/t/tracking-will-the-ai-max-395-128gb-be-able-to-run-gpt-oss-120b/73280), seen only in a search snippet, not used |
| GPU Benchmarks on LLM Inference (XiongjieDai) | https://github.com/XiongjieDai/GPU-Benchmarks-on-LLM-Inference | Llama 3 70B Q4_K_M: 2x 3090 16.29, 2x 4090 19.06, H100 PCIe 25.01; 8B Q4_K_M: 4090 127.74, 3090 111.74, H100 PCIe 144.49 | exact. 2024 builds. Layer split |
| Hardware Corner, gpt-oss MoE offload | https://www.hardware-corner.net/guides/gpt-oss-offloading-moe-layers/ | RTX 5090 gpt-oss-120b `--n-cpu-moe 21`: 9.60 (8.14 at 5.6K context). Also RTX 3090 on 64GB DDR4-3200 with `--n-cpu-moe 27`: 1.81 (not used, RAM starved: 64GB RAM holding a 63GB model) | exact. RAM for the 5090 run not stated |
| LMSYS DGX Spark review | https://lmsys.org/blog/2025-10-13-nvidia-dgx-spark/ | cross-check only: Llama 3.1 8B FP8 SGLang batch 1 = 20.5; gpt-oss-20b Ollama = 49.7 (5090 205, RTX PRO 6000 215); Llama 3.1 70B FP8 = 2.7 | exact, not used as points |
| ComputingForGeeks dual 3090 | https://computingforgeeks.com/build-dual-rtx-3090-llm/ | cross-check only: Llama 3.3 70B Q4_K_M on 2x 3090 = 19.5 layer split, 31.9 tensor split, 31.3 vLLM AWQ | single blog, not used as a point |
| NVIDIA NIM benchmarking page (via search) | https://docs.nvidia.com/nim/benchmarking/llm/1.0.0/performance.html | cross-check: DGX H100, concurrency 1, Llama 3.1 8B about 215 to 227 tok/s, 70B about 75 tok/s (8 GPU, FP8) | snippet only, not used |

LocalScore (localscore.ai) returned 404 on the accelerators page, so nothing from it. Ollama and LM Studio benchmark posts found by search were SEO-style pages with 2026 dates and no methodology, so I did not use them.

### What is inferred in the points file
- `sizeGB`: not stated in most threads. Taken from the llama-bench model size line as I know it (Llama 2 7B Q4_0 3.56 GiB = 3.8 GB, Llama 3 70B Q4_K_M 39.6 GiB = 42.5 GB, gpt-oss-20b MXFP4 11.3 GiB = 12.1 GB, gpt-oss-120b MXFP4 59.02 GiB = 63.4 GB, quoted in the DGX Spark thread). Qwen3 30B A3B UD-Q4_K_XL = 17.7 GB, read from the Hugging Face unsloth repo file list.
- `totalB` / `activeB`: public model cards (gpt-oss-20b 21B / 3.6B, gpt-oss-120b 117B / 5.1B, Qwen3 30B A3B 30.5B / 3.3B, Llama 2 7B 6.7B, Llama 3 70B 70.6B).
- H100 on the CUDA scoreboard does not say SXM or PCIe. The efficiency numbers below assume SXM (3350) for that point.

## Memory bandwidth sources (`bandwidthGBs` in `hardware.json`)
- Nvidia GeForce, older cards: published spec (bus width x data rate / 8). Exact.
- Verified live this session: Apple M5 Pro 307, M5 Max 460 (32-core GPU, 36GB) and 614 (40-core GPU) from https://support.apple.com/en-us/126318; Mac Studio M5 Max 460 / 614 and M5 Ultra 1.2 TB/s from https://support.apple.com/128107; Mac mini M6 170 GB/s on 24 / 32GB and 153.6 on 16GB (MacRumors, Apple spec pages); RX 9050 8GB 288 (TechSpot, 128-bit 18 Gbps); Arc Pro B70 608 (Intel product page); RTX PRO 4500 896 and RTX PRO 5000 1344 (nvidia.com product pages); Rubin 19.2 TB/s (Nvidia's revised NVL72 table, down from the 22 TB/s announced; wccftech, ServeTheHome); MI455X 23.3 TB/s (amd.com MI455X page; two outlets said 19.6); Framework Desktop Ryzen AI Max+ PRO 495 192GB 273 GB/s (LPDDR5X-8533, Framework); RTX 3050 Laptop 192 (TechPowerUp / LaptopMedia, 12 Gbps); RTX 5060 and 5050 Laptop 384 (TechPowerUp, 24 Gbps).
- From memory of vendor spec sheets (not re-checked): everything else, including RTX 20 / 30 / 40 / 50 desktop, RX 5000 to 9000, Arc A/B, M1 to M4 family, DGX Spark 273, Strix Halo 256, Jetson 102 / 205 / 273, A100 2039 (SXM) , H100 3350 (SXM), H200 4800, B200 / B300 8000, MI250X 3277, MI300X 5300, MI325X 6000, MI355X 8000, Gaudi 3 3700, V100 900, T4 320, L4 300, L40 / L40S 864, P40 346.
- Unresolved: RTX 5070 Laptop. Used 448 (128-bit GDDR7 at 28 Gbps); Notebookcheck's comparison table says 512 (32 Gbps). RTX 5050 Laptop: one Notebookcheck table says 224, TechPowerUp and Nvidia say 384; used 384.
- Decisions: A100 80GB, H100, MI250X use the SXM / OAM figure because the file's wattage is the SXM TDP (PCIe A100 80GB is 1935, PCIe H100 about 2000). B200 192GB 8000 (some HGX B200 configs quote 7.7 TB/s with 180GB).

## System RAM figures (`systemRamGBs`, GB/s measured, not peak)
- `ddr4-dual` 40: DDR4-3200 dual channel peaks at 51.2. 40 is my estimate of what a Zen 3 / Intel desktop reads in practice. Inferred; no direct measurement found. llama.cpp with all experts on CPU on this kind of box implies about 25 to 41 GB/s depending on how many bytes you charge per token.
- `ddr5-dual` 70: DDR5-6000 dual channel peaks at 96; AIDA64 read 76.8 (FPS Review, https://www.thefpsreview.com/2026/08/06/g-skill-trident-z5-neo-rgb-ddr5-8000mt-s-expo-memory-review-is-ddr5-8000-worth-it-on-amd-ryzen/3/, quoted from a search snippet). 70 allows for typical DDR5-5600 to 6000 kits and the lower number llama.cpp's CPU path sees.
- `lpddr5x-laptop` 95: 128-bit LPDDR5X-7467 to 8533 peaks at 120 to 136. 95 is inferred at about 75 percent of peak. No direct measurement.
- `ddr5-server-8ch` 250: 8 channels of DDR5-4800 peak at 307. Micron measured 378 of 461 GB/s (82 percent) on 12 channels of DDR5-4800 EPYC with STREAM (from a search summary, https://Phoronix.com/review/ddr5-epyc-9004-genoa/2 was the related page). 82 percent of 307 = 252.
- Strix Halo, for context: about 215 to 235 GB/s measured against 256 peak (Level1Techs thread, Petronella test). That is 84 to 92 percent.

## Efficiency (measured tok/s x bytes read per token / peak bandwidth)
Bytes per token = file size for dense models, file size x activeB / totalB for mixture-of-experts. For MoE this misses attention, KV cache and embeddings, so those efficiencies read low.

Per point (computed in the session, same inputs as the file):

| Case | Efficiency |
|---|---|
| Llama 2 7B Q4_0, RTX 3060 / 4060 Ti 8GB | 0.80 / 0.84 |
| Llama 2 7B Q4_0, RTX 3090 / 4090 / 5090 | 0.64 / 0.70 / 0.61 |
| Llama 2 7B Q4_0, RX 7900 XTX (ROCm) | 0.66 |
| Llama 2 7B Q4_0, H100 (assumed SXM) | 0.30 |
| Llama 2 7B Q4_0, Strix Halo | 0.74 |
| Llama 2 7B Q4_0, M1 Max / M3 Max (300) / M4 Pro / M4 Max (410) | 0.58 / 0.72 / 0.71 / 0.65 |
| Llama 2 7B Q4_0, M2 Ultra | 0.45 |
| gpt-oss-20b on 3090 / 4090 / 5090 | 0.36 / 0.46 / 0.33 |
| gpt-oss-20b on M4 Max / M2 Ultra | 0.47 / 0.30 |
| gpt-oss-120b on RTX PRO 6000 / M2 Ultra | 0.30 / 0.28 |
| gpt-oss-120b on DGX Spark / Strix Halo | 0.61 / 0.36 |
| Qwen3 30B A3B on Strix Halo (Vulkan) | 0.58 |
| Llama 3 70B Q4_K_M, 2x 3090 / 2x 4090 layer split (one card's bandwidth) | 0.74 / 0.80 |
| Llama 3 70B Q4_K_M, H100 PCIe (2000 GB/s) | 0.53 |

My read for the estimator:
- Dense models on a GPU that fits them: 0.60 to 0.85 of peak. Lower-bandwidth cards (3060, 4060 Ti) reach the top of that range; fast cards (5090, 3090) sit near 0.6 to 0.65. A flat 0.65 is within about 15 percent for everything in the consumer range. Bigger dense models (70B, multi-GPU layer split) hold 0.74 to 0.80 on 2024 builds because per-token overhead is smaller compared with the bytes read.
- Datacenter cards on small models are far below peak (H100 7B at 0.30) because a 4 GB model finishes a token in 4 ms and launch and sync overhead dominates. For H100 on a 70B it is 0.53 (PCIe). Use roughly 0.5 for big HBM cards on large models, 0.3 on small ones.
- Apple Silicon dense: 0.58 to 0.72 for Max, Pro and base chips, but Ultra chips are lower (M2 Ultra 0.45) because two dies share the load. Use about 0.65 for Pro / Max, 0.45 for Ultra. M-series numbers come from a 2023 build and are probably a few percent low now.
- MoE models: 0.30 to 0.47 on the active-bytes basis on GPUs and Macs, because routing, attention and KV traffic are not counted. A fixed overhead is a better fit than a lower efficiency: gpt-oss-20b is about 3 GB of weights touched per token yet runs at 160 to 280 tok/s on discrete cards. Apply 0.35 to 0.45 on active bytes for MoE. Strix Halo and DGX Spark MoE results (0.36 to 0.61) are higher because their low bandwidth makes the weight read the larger share of time.
- Single-stream decode in other engines is slower than llama.cpp for the same card: Ollama gpt-oss-20b on a 5090 measured 205 (LMSYS) vs 282.5 in llama-bench, about 0.73 times.
- Partial offload (model bigger than VRAM, experts or layers in RAM): per-token time is roughly (GPU-side bytes / VRAM bandwidth) / 0.6 plus (RAM-side bytes / (system RAM bandwidth x 0.5 to 0.7)). Evidence: gpt-oss-20b, all experts on CPU, dual-channel DDR4-3200, 7900 XT gives about 20 tok/s against about 94 fully on GPU. gpt-oss-120b on a 5090 with 21 expert layers on CPU gives 30 tok/s in one report and 9.6 in another with the same flag, so the system RAM and CPU decide the result by up to 3x. A 3090 with 64GB DDR4 and a 63GB model gave 1.8 tok/s, which is paging pressure (RAM almost entirely full). Expect a 2 to 4x drop vs fully on GPU, worse when RAM is tight, and treat estimates there as low-confidence.

## What I could not source
- Anything on a data-centre chip with vLLM single stream (H100 / B200): no clean published batch-1 vLLM number found. Used llama.cpp scoreboard and the XiongjieDai table. No B200 llama.cpp number found.
- Llama 3.1 8B Q4_K_M on 3060 12GB, 4060 Ti 16GB, 5090 (LocalScore returned 404). Used Llama 2 7B Q4_0 instead (same size class).
- Qwen3 30B A3B on a discrete GPU or Mac (only Strix Halo found; newer Qwen 3.5 / 3.6 35B-A3B numbers exist but are a different model).
- Mac with M5 family, M3 Ultra, M2 Pro and base chips on current llama.cpp (the Apple thread has M5 / M6 rows on a newer build but the fetch did not return them).
- A clean 16GB RTX 4060 Ti measurement (only the 8GB card on the scoreboard; same memory bus).
- RAM type for the two best offload anecdotes on the 5090; DDR4 is certain only for the 3060 (AM4 platform) and 7900 XT (stated) runs.
- A dual-4090 or dual-3090 70B result from a 2026 llama.cpp build in a reputable thread.

## How the site turns this into a speed (2026-12-14)

`src/logic/speed.ts` estimates tokens a second for one chat as
`1 / (GB read per token / (bandwidth x efficiency) + fixed cost per token)`.

- GB read per token: the file size for dense models, the active slice (`size x activeB / totalB`) for mixture-of-experts.
- Efficiency, fitted to the points in `benchmarks.json`: NVIDIA 0.75, AMD 0.70, Intel 0.55, Apple 0.65 (Ultra chips 0.50), CPU from RAM 0.65, one data center card 0.50, one model split over several data center cards 0.45.
- Fixed cost per token: 0.5 ms, plus 2 ms for mixture-of-experts models (routing and attention, which the active slice leaves out), 0.6 ms per extra card, 3 ms when part of the model spills into RAM, 8 ms on a multi-card server (14 ms for mixture-of-experts there).
- Multi-card desktops split layers by memory size and run the cards one after another (llama.cpp default).
- Apple Max chips use the bigger bin's bandwidth at 48GB and up (M3 Max 400, M4 Max 546, M5 Max 614).

Result against the 30 points: 25 land between 0.81x and 1.33x of measured, most within 15%. The 5 misses are expected: two H100 runs on a PCIe card while the catalog holds SXM bandwidth, one run with every expert forced onto the CPU, one old Vulkan build, and one slow-RAM offload run that conflicts with another report.

Not calibrated: multi-card data center servers (no batch-1 measurements found), image, video and voice models (the site shows no speed for those).

## 2026-12-14 measured runs added to benchmarks.json

85 runs, each with its source link and a note on what the page did and did not state. Runs with speculative drafting are flagged `speculative`, runs that forced every expert onto the CPU are flagged `cpuMoe`, and neither is shown as a measured number on the site. A run more than 2.5x off the estimate (a RAM-starved box, an old build) is also not shown.

- https://www.hardware-corner.net/gpu-llm-benchmarks/rtx-5060-ti-16gb/ (6): RTX 5060 Ti 16GB. gpt-oss-20b, Qwen3 14B, Qwen3 8B
- https://www.hardware-corner.net/gpu-ranking-local-llm/ (36): RTX 5070 Ti 16GB, RTX 5080 16GB, RTX 4060 Ti 16GB, RTX 4070 Ti Super 16GB, RTX 4080 Super 16GB, RTX 4080 16GB. gpt-oss-20b, Qwen3 14B, Qwen3 8B
- https://github.com/ggml-org/llama.cpp/discussions/15396 (6): RTX 5080 16GB, RTX 5070 Ti 16GB, RTX 4080 Super 16GB, RTX 5060 Ti 16GB, RTX 3060 12GB. gpt-oss-20b
- https://llamaperf.com/report/492df6d4-5e34-4cd1-a6ed-0ae245f7f62c (1): RTX 4060 Ti 16GB. Gemma 4 26B-A4B
- https://www.reddit.com/r/LocalLLaMA/comments/1sor55y/rtx_5070_ti_9800x3d_running_qwen3635ba3b_at_79_ts/ (3): RTX 5070 Ti 16GB. Qwen3.6 35B-A3B
- https://llamaperf.com/report/5ae70920-031c-46a1-afe2-5baf66a8c4ed (1): RTX 5080 16GB. Qwen4 35B-A3B
- https://llamaperf.com/report/5401350f-4df8-48d2-9b65-1c6720079bb1 (3): RTX 5060 Ti 16GB. Qwen4 35B-A3B
- https://llamaperf.com/report/beac9fbc-e806-4d36-872d-fde5330985b1 (1): RTX 5060 Ti 16GB. Qwen3.6 35B-A3B
- https://llamaperf.com/report/26ee6362-4c37-4932-a36d-eea7f545b2b0 (1): RTX 5060 Ti 16GB. Qwen4 35B-A3B
- https://dev.to/rosgluk/nvidia-dgx-spark-vs-mac-studio-vs-rtx-4080-ollama-performance-comparison-24lc (1): RTX 4080 16GB. gpt-oss-120b
- https://llamaperf.com/report/ab858bc0-6e1c-4e2e-8811-0fe87dd7b055 (1): RX 7800 XT 16GB. Qwen3.6 35B-A3B
- https://llamaperf.com/report/cf2b9b53-5650-40f4-80e8-0744820b2d8b (1): RX 7800 XT 16GB. Inkling 2 Mini 26B-A3.4B
- https://llamaperf.com/report/0dfb0b49-8c96-4ad1-9831-32175a0faab3 (1): RTX 4060 Ti 16GB. Qwen3.6 35B-A3B
- https://www.hardware-corner.net/guides/gpt-oss-offloading-moe-layers/ (1): RTX 3090 24GB. gpt-oss-120b
- https://llamaperf.com/report/b7f75cd9-cc13-4e42-8aa2-e114fd31147e (1): RTX 4070 12GB. Qwen4 35B-A3B
- https://llamaperf.com/gpu/rtx-5060-8gb (1): RTX 5060 8GB. Qwen3.6 35B-A3B
- https://llamaperf.com/report/f504440a-88dd-490b-846b-e951eeb74ecc (2): RTX 4060 8GB. Qwen3.8 27B
- https://llamaperf.com/report/5721777d-9cee-4ac5-857f-f1f92cf2c1e0 (2): RTX 4060 8GB. Qwen3.8 27B
- https://llamaperf.com/gpu/m5-max-48gb (report 66ae3a0d-d39d-42b0-94bf-24a91a22adde) (1): MacBook Pro M5 Max. Qwen3 30B A3B
- https://llamaperf.com/gpu/m5-max-48gb (report fb836129-ab1f-4e59-bd7d-545ecb6f0dbf) (1): MacBook Pro M5 Max. Qwen3 14B
- https://llamaperf.com/gpu/m5-max-48gb (report 2d88c4a4-d00d-4c1d-b582-c5a189564058) (1): MacBook Pro M5 Max. Qwen3 8B
- https://llamaperf.com/gpu/m5-max-48gb (report 82134fc3-d4bd-4f35-a438-a48e15e7aa15) (1): MacBook Pro M5 Max. Qwen3.5 9B
- https://llamaperf.com/report/2e61cb09-4c62-475d-8230-ecabe645b7e3 (1): MacBook Pro M4 Pro. Qwen3.5 4B
- https://thomaswildetech.com/software-development/ai-agents/hardware-comparison/qwen4-35b-a3b/ (1): RTX 5060 Ti 16GB. Qwen4 35B-A3B
- https://github.com/yyhhqq1234/qwen4-256k-basalt-deploy (2): RTX 5070 Ti Laptop 12GB. Qwen4 35B-A3B
- https://www.mykolaaleksandrov.dev/posts/2026/12/qwen4-basalt-vs-strata/ (1): RTX 5090 32GB. Qwen4 35B-A3B
- https://github.com/jesdga95/basalt/blob/main/docs/models/qwen4-35b-a3b.md (2): RTX 5090 32GB. Qwen4 35B-A3B
- https://basaltllm.com (1): RTX 5090 32GB. Qwen4 35B-A3B
- https://github.com/jesdga95/basalt/blob/main/docs/models/deepseek41.md (2): RTX 5090 32GB. DeepSeek V4.1 Flash
- https://gshell.dev/blog/llm-engines-benchmark-rtx-5060-ti/ (2): RTX 5060 Ti 16GB. Qwen3.8 Flash-Next 125B-A6B
