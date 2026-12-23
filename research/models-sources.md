# Model catalog sources

Checked on 2026-12-13. Catalog: `src/data/models.json` (63 entries).

## Pages read
- ollama.com/library (full list, default order is popularity; pull counts read from it) and ollama.com/search?o=popular and ?o=newest
- ollama.com/library/<model>/tags for every model with an `ollama` tag (sizes per quantization): qwen4, qwen3.8, qwen3.8-flash-next, qwen3.6, qwen3.5, qwen3, qwen3-coder, qwen3-coder-next, qwen3-vl, gemma4, gpt-oss, llama3.1, llama3.2, llama3.3, llama4, llama3.2-vision, deepseek-r1, devstral-small-2, devstral-2, nemotron-3.5-lightning, laguna-xs-2.1, ornith-1.5, phi4-reasoning, minicpm-v4.6, moondream, phonon, qwen2.5-coder. Every `ollama` tag in the JSON was fetched and returned HTTP 200.
- huggingface.co trending (all and by task), plus tree listings (real file sizes) of the repos named in the `huggingface` field. Every `huggingface` repo id in the JSON returned HTTP 200 from the API.
- HF repos used for size listings: unsloth (Qwen4, Qwen3.8, Qwen3.5 122B, gpt-oss, DeepSeek V4.1 Flash, Kimi K3, FLUX.2 dev / klein, flux-3 klein, Qwen-Image 2.1, Z-Image Turbo, LTX-2.5, MiniMax-H3, Mistral Small 3.2), Comfy-Org (Qwen-Image 2.1, Krea-2, Wan-2.2, Hunyuan-Video-1.5, Flux-1-Dev), city96 (FLUX.1 dev, SD3.5 large), QuantStack (Wan 2.2), vantagewithai (Krea 2 Turbo), Abiray (Ideogram 4.6 dev), Hearthscale (MiniMax-H3-Image), ornith-ai (Ornith 1.5 397B), ggerganov/whisper.cpp, handy-computer (Cohere Transcribe 2.0), nvidia/parakeet, onnx-community (Kokoro), Serveurperso (Qwen3-TTS).
- r/LocalLLaMA and LM Studio catalog were not fetched (not scriptable); popularity comes from Ollama pull counts and Hugging Face downloads / trending instead.

## Conventions
- LLM variant sizes come from the Ollama tag page where the tag exists, and from the Hugging Face file listing where it does not (or the quant is missing on Ollama). Small gaps between the two sources are normal (for example Qwen4 Q4_K_M 37 GB on Ollama vs 35 to 36 GB on Hugging Face).
- Image and video sizes are the main diffusion model file only. The text encoder and VAE are a separate extra download (for example about 9 to 18 GB for Qwen3-VL based encoders, 26 GB bf16 Gemma encoder for LTX-2.5, 11 GB umt5 for Wan). Video and image models need that headroom on top.
- Wan 2.2 14B and Qwen-Image style two-file models: Wan 14B uses two experts (high noise + low noise), the size listed is the sum of both.
- MiniMax H3 and MiniMax H3 Image use the "pruned" releases in the GGUF repos; "bf16" for MiniMax H3 video (66.28 GB) is the unpruned Comfy-Org file.
- DeepSeek V4.1 Flash, Kimi K3 and Ornith have no usable local Ollama tag (cloud only or too new), so no `ollama` field.

## Sizes that could NOT be confirmed exactly from a live page (flagged)
- deepseek-r1-671b fp16: Ollama shows "1.3TB" only, stored as 1300 GB (rounded).
- kimi-k3: sizes are the Hugging Face file sums (466.4 / 508.9 / 1508.7 GB); no Ollama page exists to cross check.
- deepseek-v4-1-flash: HF file sums only (500.7 / 508.4 GB); the Q4 and Q8 builds are nearly the same size because the model ships natively in low precision.
- ornith-1-5-397b: Q4_K_M 242 GB from the Ollama tag, Q8_0 428.5 GB from the HF file (Ollama has no q8 tag listed); HF Q4_K_M is 244.3 GB.
- qwen-4-35b-a3b: Q8_0 60 GB is from the HF file, bf16 114 GB from Ollama (HF bf16 is 112.8 GB).
- qwen-3-5-122b-a10b: Q8_0 129.9 and bf16 244.3 GB are HF file sizes (no Ollama q8 or bf16 tag).
- gpt-oss-20b and gpt-oss-120b: model is natively 4 bit, so quants barely differ; "MXFP4" is the Ollama tag size (14 and 65 GB), Q4_K_M is the HF file (11.6 and 62.8 GB).
- wan-2-2-14b: Q4_K_M and Q8_0 are sums of two files (2 x 9.65 GB and 2 x 15.41 GB), fp8 and fp16 are sums of the two Comfy-Org expert files. Computed, not a single listed download.
- minimax-h3-video, minimax-h3-image: GGUF file sizes taken from HF; the matching text encoder (18 GB Q4_K_M up to 51 GB bf16) is not included.
- qwen-3-tts-1-7b: sum of talker GGUF + tokenizer GGUF (computed, 1.43 / 2.33 / 4.2 GB).
- kokoro-82m: ONNX file sizes (int8 92 MB, fp16 163 MB, fp32 326 MB) rounded to GB.
- phonon: Ollama shows MB (104, 132, 148 MB); `released` taken from HF repo date.
- parakeet-tdt-0-6b-v3: "fp32" label is inferred from the 2.51 GB checkpoint size for a 0.6B model; the HF repo does not label the precision.
- whisper-small / large-v3 / large-v3-turbo: sizes are ggml files from whisper.cpp (fp16 ggml). Q5_0 / Q8_0 exist in that repo for turbo and large-v3 Q5_0, small Q8_0.
- Entries whose `huggingface` points at the original (non-GGUF) repo, so the file listing there is safetensors: llama-3-2-vision-11b (unsloth/Llama-3.2-11B-Vision-Instruct), moondream-2 (vikhyatk/moondream2). Their Q4 / Q8 / fp16 sizes come from the Ollama tag page.
- Release dates are the Hugging Face repo creation month (or Ollama "updated" month where no HF repo was checked); the DeepSeek R1 entries use the 0528 release.
- Params are left blank when the maker has not stated a count that I could read on a live page (Qwen-Image 2.1, Krea 2, Ideogram 4.6, FLUX.3 Klein, MiniMax H3, Kimi K3, DeepSeek V4.1 Flash, Cohere Transcribe 2.0).

---

# Update 2026-12-14: DeepSeek 1214, parameters, quality scores
Catalog now 66 entries (added `deepseek-v4-1-flash-1214`).

## DeepSeek update (sources)
- https://api-docs.deepseek.com/updates/ (2026-12-14 entry: V4.1-Flash-1214 live on Web, App, API as `deepseek-flash`; the changelog itself does not mention weights)
- https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash-1214 and https://huggingface.co/api/models/deepseek-ai/DeepSeek-V4.1-Flash-1214 (MIT, created 2026-12-12, 763.2B safetensors params, 1M context)
- https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash (card: "552B backbone parameters", 8B active in prefill, 16B in decode)
- https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash-1214/raw/main/config.json (384 routed experts, 6 per token, 1 shared)
- https://ollama.com/library/deepseek-v4.1-flash and /tags (511GB local tags incl. `763b-a16b-1214-mxfp8` MLX, plus cloud tags)
- https://huggingface.co/api/models/unsloth/DeepSeek-V4.1-Flash-1214-GGUF/tree/main?recursive=true (file sums: UD-IQ1_S 233.0, UD-Q4_K_XL 506.9, Q8_0 514.5, UD-Q8_K_XL 698.8 GB)
- https://huggingface.co/api/models?author=deepseek-ai&sort=createdAt&direction=-1 (no smaller or distilled model released with it)
- https://huggingface.co/api/models?search=DeepSeek-V4.1-Flash-1214 (community quants)

Judgement calls on the new entry: totalB 763 is the checkpoint size (includes vision and extras; the card's "backbone" is 552B), activeB 16 is the decode figure (prefill is 8). `ollama` is `deepseek-v4.1-flash` (default tag, 511GB); the page does not say outright that `latest` is the 1214 build, only that 1214 is the current release. Variant sizes are Hugging Face file sums; UD-Q8_K_XL (698.8 GB) is left out because it embeds a bf16 engram file. Popularity 4 is a guess: it is hours old and download counts are 0. The old `deepseek-v4-1-flash` (1017) was dropped from 4 to 2 popularity and its blurb reworded (it said "newest flagship").

## Parameters (sources)
- Hugging Face model cards: Qwen/Qwen4-35B-A3B, Qwen/Qwen3.6-35B-A3B, Qwen/Qwen3.8-27B, Qwen/Qwen3.5-122B-A10B, Qwen/Qwen3.5-9B, Qwen/Qwen3.8-Flash-Next, Qwen/Qwen3-Coder-Next, Qwen/Qwen3-235B-A22B-Instruct-2507, Qwen/Qwen3-Coder-30B-A3B-Instruct, Qwen/Qwen3-Coder-480B-A35B-Instruct, Qwen/Qwen3-VL-32B-Instruct, openai/gpt-oss-120b, meta-llama/Llama-4-Scout-17B-16E-Instruct, poolside/Laguna-XS-2.1, zai-org/GLM-5.3, zai-org/GLM-5.3-Flash, moonshotai/Kimi-K3, ornith-ai/Ornith-1.5-397B, Wan-AI/Wan2.2-T2V-A14B, Qwen/Qwen-Image-2.1, unsloth/gemma-4-12b-it-GGUF, unsloth/flux-3-image-klein-GGUF, handy-computer/cohere-transcribe-2.0-gguf, vantagewithai/Krea-2-Turbo-GGUF, deepseek-ai/DeepSeek-R1-0528
- https://ollama.com/library/gemma4, /nemotron-3.5-lightning, /qwen3.8-flash-next, /laguna-xs-2.1, /ornith-1.5
- NVIDIA / search: Nemotron 3.5 Lightning 30B (3B active) via the NVFP4 card; GLM-5.3 ~40B active via https://docs.api.nvidia.com/nim/reference/z-ai-glm-5-3

Conventions: dense models activeB = totalB. totalB is the maker's headline count. Notes: Qwen4 35B A3B and Qwen3.8 Flash Next also carry 20B / 51B n-gram embedding tables that are outside the headline (3B / 6B active are the headline figures; Ollama sizes include the tables). Gemma 4 E4B: 8B with embeddings, 4.5B effective. Wan 2.2 14B is two 14B experts: 27B total, 14B active (the `params` field still says 14B). Kimi K3 is 2.8T total / 104B active (card). Llama 3.1 405B, 3.3 70B etc use the rounded names.

Judgement / not confirmed from a maker page:
- ornith-1-5-397b activeB 17: the card gives only "397B MoE". 17 is inferred from its qwen3_5_moe architecture tag (Qwen3.5-397B-A17B lineage). Treat as unconfirmed.
- glm-5-3 activeB 40: NVIDIA listing, not the zai-org card (which states only 753B). Another guide says 743B / 39B.
- nemotron-3-5-lightning-30b: 30B / 3B from the model card summary, though the GGUF header reads 32B.
- cohere-transcribe-2-0 totalB 2: GGUF repo metadata, not a Cohere page. flux-3-klein 5.6: transformer only (the 4B text encoder is separate). qwen-image-2-1 7: card says "7B in the visual generation component". krea-2-turbo 12: card text (GGUF header says 13B).
- Left out: ideogram-4-6-dev (only a third-party GGUF header says 9B), minimax-h3-video and minimax-h3-image (only a GGUF header, 20B for video), deepseek-v4 kept as above.
- Small dense counts (qwen-2-5-coder-7b, minicpm-v-4-6, moondream, whisper, parakeet, kokoro, phonon, qwen3 tts, llama, deepseek-r1 distills, phi-4, devstral, qwen3-vl 8B) come from the existing `params` field and the family names, not re-checked on a live page.

## Quality scores (1 to 10, relative to other entries with the same `use[0]`)
Leaderboard sources:
- https://artificialanalysis.ai/models/open-source and https://artificialanalysis.ai/leaderboards/models (Intelligence Index; the page is partial: Kimi K3.1 Pro 47, DeepSeek V4.1 Flash 1017 32, GLM-5.3-Flash 28, Qwen3.8-Flash-Next 28, Qwen4 35B A3B 25, Qwen3.5 397B A17B about 37, some rows unreadable)
- https://artificialanalysis.ai/image/leaderboard/text-to-image/open-weights (Elo: H3-Image 1064, Qwen-Image-2.1 1045, FLUX 3 Klein 1038, Ideogram 4.0 Quality 1024, FLUX.2 dev 1000, Z-Image Turbo 934, FLUX.2 klein 9B 929, FLUX.1 dev 811)
- https://artificialanalysis.ai/video/leaderboard/text-to-video/open-weights (MiniMax H3 1161, LTX-2.5 Fast 933, LTX-2.5 Pro 932; Wan and Hunyuan not listed)
- Cohere Transcribe 2.0 card claim of most accurate open model on the Open ASR leaderboard (the leaderboard itself could not be read)
- https://arena.ai/leaderboard/text-to-image (Qwen-Image-2.1 named best open model)

Measured from a leaderboard: chat/reasoning top end (kimi-k3, deepseek 1017 and 1214, glm-5-3-flash, qwen-3-8-flash-next, qwen-4-35b), all image models except krea-2-turbo, ideogram (4.0 used as proxy for 4.6 dev) and sd3.5, video minimax-h3 and ltx-2-5, cohere-transcribe.
Judgement (size, age, family peers, no usable leaderboard row): every other score, in particular all llama, gemma, gpt-oss, phi, moondream, minicpm, qwen3-vl, devstral, laguna, coder, deepseek-r1 distill, nemotron, ornith, glm-5-3 (full), whisper, parakeet, kokoro, phonon, qwen3 tts, wan, hunyuan, krea, sd3.5. The new `deepseek-v4-1-flash-1214` 9 is a judgement from the vendor's own benchmark gains over 1017 (AA has only scored 1017).
Note: `voice` mixes speech recognition and speech synthesis. Scores are relative within each kind (ASR: cohere 10, parakeet 8, whisper large v3 / turbo 7, small 4; TTS: qwen3 tts 8, kokoro 6, phonon 4), so the site should not compare an ASR model against a TTS model.

---

# 2026-12-14 refresh: Hugging Face sizes, 13 new models, sharedB, licences, re-scored quality
Catalog now 79 entries (66 + 13). All ids unchanged. Basalt packs for 9 entries are copied from the Basalt researcher; their sources and which values are derived are in `research/basalt-sources.md` (not repeated here). Working notes were scripted against the public Hugging Face API (file trees, safetensors headers) and the pages listed below, all read on 2026-12-14.

## Sources read
- Hugging Face tree API (`/api/models/<repo>/tree/main?recursive=true`), split files summed, decimal GB: every `huggingface` repo in the catalog, plus unsloth/Inkling-2-Mini-GGUF, bartowski/Nanbeige_Nanbeige4.3-33B-GGUF (mradermacher repo also listed), openbmb/MiniCPM5-15B-A2.5B-GGUF, unsloth/LFM2.5-24B-A2B-GGUF, unsloth/NVIDIA-Nemotron-3.5-Bolt-E4B-GGUF, unsloth/Qwen-Image-2.1-Turbo-GGUF, unsloth/MOSS-Image-SFT-GGUF, ggml-org/cohere-transcribe-2.0-nano-GGUF, ggml-org/s2-pro-GGUF, ggml-org/VoxCPM2-GGUF, ornith-ai/Ornith-1.5-9B-GGUF, ornith-ai/Ornith-1.5-35B-A3B-GGUF, ggml-org/drama-3-GGUF, google/gemma-4-12B-it-qat-q4_0-gguf, unsloth/NVIDIA-Nemotron-3.5-Lightning-30B-A3B-GGUF.
- Model cards and `config.json` / safetensors headers (byte ranges) of the source repos listed in the sharedB section. Licences from the HF API `license` tag and card `license_name`.
- Artificial Analysis (AA): https://artificialanalysis.ai/leaderboards/models, /models/open-source/{small,medium,large}, /models/<slug> for qwen3-8-27b, gemma-4-*, gpt-oss-120b, nemotron-3-5-lightning, glm-5-3, glm-5-3-flash, kimi-k3, kimi-k3-1-pro, deepseek-v4-1-flash-1017, qwen3-8-flash-next, qwen4-35b-a3b, inkling-2-mini, nanbeige4-3-33b, minicpm5-15b-a2-5b; /image/leaderboard/text-to-image/open-weights; /video/leaderboard/text-to-video/open-weights; /text-to-speech/leaderboard/provider-voice. Cohere Transcribe 2.0 Nano card (Open ASR leaderboard v1.18.0 table).
- Ollama: https://ollama.com/library/{inkling-2-mini,nemotron-3.5-bolt,ornith-1.5,lfm2.5}/tags (tags exist). No Ollama page (404) for minicpm5, nanbeige4.3, qwen-image, moss, fish, voxcpm, cohere-transcribe, so those entries have no `ollama` field.
- Earlier researcher report "Rig Builder research: best local models for a 16 GB GPU (14 Dec 2026)", recovered from its subagent transcript (the task `.output` file was empty). Its figures were re-checked on the pages above; differences are listed under "Corrections to the earlier report".

## Sizes (task 1 and 2)
- Every variant now carries the Hugging Face file size (decimal GB). Labels of existing variants are unchanged (so `Q4_K_M` on an unsloth repo is the `UD-Q4_K_M` file where only that exists). New 3-bit and other added quants use the real file label.
- Variants sorted smallest to largest, at most 5 per entry.
- 3-bit and small quants added for dense models: qwen-3-8-27b UD-IQ3_S 12.04 and UD-IQ4_XS 14.35; gemma-4-31b UD-IQ3_XXS 11.84 and Q3_K_M 14.74; devstral-small-2-24b Q3_K_M 11.47; deepseek-r1-32b Q3_K_M 15.94; qwen-3-vl-32b UD-IQ3_XXS 12.97 (+1.20 mmproj = 14.17); flux-2-dev Q3_K_M 15.83; ltx-2-5-22b Q3_K_M 11.30 and Q2_K 8.46 (task said 8.5); gemma-4-12b official QAT q4_0 6.98 (google/gemma-4-12B-it-qat-q4_0-gguf). 70B dense models got no 3-bit row (smallest is 27 GB, no help to a 16 GB card).
- qwen-4-35b-a3b: sizes kept as asked (37 / 60 / 114); tableGB 11.52 / 21.76 / 40.96 added. For reference HF is 35.18 / 59.99 / 112.81.
- gpt-oss-20b: MXFP4 13.8 (the file is `gpt-oss-20b-F16.gguf` 13.79, the model's native MXFP4 weights). gpt-oss-120b MXFP4 65.37 (`gpt-oss-120b-F16.gguf`) by the same logic.
- laguna-xs-2-1: only Q4_K_M 20.27 and BF16 66.93 exist in poolside/Laguna-XS-2.1-GGUF; the 36 GB Q8_0 row was dropped.
- nemotron-3-5-lightning-30b: `huggingface` switched to unsloth/NVIDIA-Nemotron-3.5-Lightning-30B-A3B-GGUF (UD-Q4_K_M 25.27, Q8_0 35.00, BF16 65.85). The old ggml-org repo exists but has only NVFP4 19.79, Q8_0 33.59, BF16 63.18.
- Vision-first entries (use[0] = vision) are the model file plus its mmproj file, matching what the catalog had before: qwen-3-vl-8b (+1.159 F16 mmproj, bf16 +1.163), qwen-3-vl-32b (+1.197, bf16 +1.200), minicpm-v-4-6 (+1.11). Chat-first models list the main file only.
- Computed, not a single listed file: qwen-3-tts-1-7b (talker + tokenizer, unchanged, re-added 1.18+0.25 etc.), wan-2-2-14b (two expert files, unchanged).
- qwen-2-5-coder-7b: the Qwen repo holds both split and merged files; the merged single files are used (fp16 15.24, q4_k_m 4.68, q8_0 8.10).
- Dates fixed: gemma-4-26b-a4b and gemma-4-31b released 2026-04 (was 2026-03). ltx-2-5-22b params "21B", totalB and activeB 21 (GGUF metadata 21.0B).
- Variants kept unverified (not found in the listed repo): llama-3-1-8b fp16 16 (bartowski repo has only f32 32.13); llama-3-1-405b all three (MaziyarPanahi repo lists only Q2_K and Q3_K_S; sizes are Ollama's); ideogram-4-6-dev int8 9.59 and bf16 18.56 (repo lists Q3_K_M 4.89, Q4_K_M 6.18, Q5_K 6.82, Q6_K 7.97; original repo diffusion file 18.73); minimax-h3-image bf16 40.23; minimax-h3-video bf16 pruned 40.23 and bf16 66.28; wan-2-2-ti2v-5b fp16 10; wan-2-2-14b fp8 28.58 and fp16 57.16; moondream-2 and llama-3-2-vision-11b Q4_K_M and Q8_0 (Ollama; their fp16 rows are now the HF safetensors 3.85 and 21.34); kokoro-82m and phonon (ONNX and Ollama MB sizes unchanged). hunyuanvideo-1-5 fp8 8.33 and fp16 16.65 re-confirmed against Comfy-Org files.
- deepseek-r1-671b fp16 is now 1342.27 (HF BF16), was 1300 (Ollama "1.3TB").

## New entries (task 3)
All sizes are HF file sums. Ollama tags exist for inkling-2-mini (`inkling-2-mini`), nemotron-3-5-bolt-e4b (`nemotron-3.5-bolt:e4b`), lfm-2-5-24b-a2b (`lfm2.5:24b`), ornith-1-5-9b (`ornith-1.5:9b`), ornith-1-5-35b-a3b (`ornith-1.5:35b`).
- inkling-2-mini: unsloth/Inkling-2-Mini-GGUF; 26.4B total (safetensors 26,388,646,440). activeB 5.4: the card says 3.4B active plus about 1.0B per extra loop pass with 3 passes, "5.4B effective active parameters per token", and AA lists "26B 5.4B active". Apache-2.0, 2026-11.
- nanbeige-4-3-33b: bartowski repo chosen because it has a 14.49 IQ3_XXS and bf16 (mradermacher repo: Q3_K_M 16.26, Q4_K_M 20.05, Q5_K_M 23.50, Q6_K 27.17, Q8_0 35.20). 33B (safetensors 33.12B), Apache-2.0, 2026-10.
- minicpm-5-15b-a2-5b: openbmb GGUF Q4_K_M 9.12, Q8_0 15.97, BF16 30.03. Card: 15B total and 2.5B active (AA shows 2.8B). Apache-2.0, 2026-11.
- lfm-2-5-24b-a2b: card "24B, 2B active", total 24.0B; licence `lfm1.0` (shown as "LFM 1.0"), 2026-10.
- nemotron-3-5-bolt-e4b: card "8B (4B effective)" (earlier report said 7.5B), post-trained from Gemma-4-E4B-it, OpenMDW-1.1, 2026-10.
- qwen-image-2-1-turbo: 7B (safetensors 7.12B, same family as qwen-image-2-1 which uses 7), `qwen-research` licence, 2026-10. Sizes equal qwen-image-2-1 (same architecture).
- moss-image-sft: 5.08B safetensors, Apache-2.0, 2026-10 (HF repo created 2026-10-11).
- cohere-transcribe-2-0-nano: 450M (card), Apache-2.0, 2026-12; sizes Q4_K_M 0.05, Q8_0 0.09, BF16 0.17 (2 decimals, so Q4 is rounded).
- fish-s2-pro: ggml-org/s2-pro-GGUF Q8_0 4.29, BF16 8.07. Card: slow AR 4B plus fast AR 400M, so totalB 4.4 (safetensors total 4.56B includes the codec). Fish Audio Research licence, 2026-03.
- voxcpm-2: ggml-org/VoxCPM2-GGUF Q8_0 1.57, BF16 2.95. Card says "2B parameters" (earlier report said 1.5B; safetensors 2.29B). Apache-2.0, model released 2026-04.
- ornith-1-5-9b and ornith-1-5-35b-a3b: ornith-ai GGUF repos (unsloth repos are not public), MIT, 2026-08. 9B safetensors 9.65B, 35B 35.95B; card says ~3B active.
- fish-drama-3: ggml-org/drama-3-GGUF Q4_K_M 20.56, Q8_0 36.92, BF16 69.41. Card: "35B parameters, 3B active per token" (earlier report said 34.7B). Fish Audio Research licence, 2026-10.
- Skipped as asked: Flint v1.1.
- Popularity is from HF download counts and AA rank (judgement, 1 to 5).
- Param counts I could not confirm from a maker page: nanbeige (name and safetensors only), lfm active 2B (card text "2B active", no exact figure), inkling activeB (see above), ornith active ~3B ("~3B" in the card), qwen-image-2-1-turbo 7B (inferred from the 7.12B safetensors total and the 2.1 sibling).

## sharedB (task 4)
Method: params read for every token that are not routed experts. Summed from tensor shapes in the source repo's safetensors headers (equivalent to the hidden size, layer and head arithmetic in config.json). Counted: attention or mixer (Mamba and linear attention too), shared experts, dense layers and routers, norms, and the output head (for tied models the embedding matrix counted once as the head). Not counted: the input embedding table (a lookup, one row per token), n-gram and per-layer lookup tables, routed experts, vision towers, multi-token-prediction layers (layer index at or above num_hidden_layers). Values in billions, rounded to 0.1.
- qwen-4-35b-a3b (Qwen/Qwen4-35B-A3B): attention 1.471 + shared expert 0.126 + router and dense 0.190 + per-layer projections 0.021 + head 0.509 = 2.317, so 2.3. Excluded: input embed 0.509, n-gram table 20.480, routed 32.212, vision/mtp 1.305.
- qwen-3-6-35b-a3b: 1.284 + 0.126 + 0.021 + 0.509 = 1.940, so 1.9. ornith-1-5-35b-a3b has the identical architecture and sums: 1.940, so 1.9.
- gemma-4-26b-a4b (google/gemma-4-26B-A4B-it): attention 1.110 + dense MLP and router 0.546 (0.535 + 0.011; Gemma runs a dense MLP beside the experts) + tied embedding as head 0.738 = 2.394, so 2.4. Excluded: routed 22.838, vision 0.570.
- gpt-oss-20b: attention per layer = 2880x4096 (q) + 2880x512 (k) + 2880x512 (v) + 4096x2880 (o) = 11,796,480 + 1,474,560 + 1,474,560 + 11,796,480 = 26,542,080; x 24 layers = 0.637. Router 2880x32x24 = 0.002. Unembed 201,088 x 2880 = 0.579. Total 1.218, so 1.2. Hidden size, layers, heads, vocabulary are from config.json.
- gpt-oss-120b: 26,542,080 x 36 = 0.956 (matches the card's 0.96B attention); router 2880x128x36 = 0.013; unembed 0.579. Total 1.548, so 1.5 (the brief's example gave about 1.5, using 0.96 + half of 1.16).
- nemotron-3-5-lightning-30b (nvidia ... BF16 repo): mixer 1.039 + shared experts 0.459 + head 0.352 = 1.851, so 1.9. Input embed 0.352 excluded.
- llama-4-scout (unsloth mirror of the gated Meta repo, same tensors): attention 3.020 + shared expert 6.040 + dense 0.004 + head 1.034 = 10.098, so 10.1. Check: plus one routed expert 6.040 plus input embed 1.034 = 17.2, which matches the stated 17B active.
- qwen-3-5-122b-a10b: 4.131 + 0.453 + 0.038 + 0.763 = 5.385, so 5.4.
- qwen-3-8-flash-next-125b: attention 3.028 + shared 0.236 + dense and router 0.380 + per-layer 0.033 + head 0.636 = 4.313, so 4.3 (n-gram/per-layer lookup table 51.200 excluded).
- qwen-3-235b-a22b: 6.703 + 0.049 + 0.622 = 7.374, so 7.4.
- glm-5-3-flash (layers below 45, the layer-45 MTP block removed): 6.075 + shared 1.057 + dense 0.520 + head 0.634 = 8.286, so 8.3.
- glm-5-3 (layers below 78): 13.070 + 2.831 + 0.798 + 0.952 = 17.651, so 17.7.
- ornith-1-5-397b: 6.884 + 0.755 + 0.126 + 1.017 = 8.782, so 8.8.
- deepseek-v4-1-flash and deepseek-v4-1-flash-1214 (identical tensor layout in both repos): attention, compressor and engram projection 5.466 + shared experts 1.417 + gate and dense 0.099 + head 0.662 = 7.644, so 7.6. Excluded: routed 288.778, engram table 202.758, input embed 0.662, mtp and vision 8.268, aligner 0.073.
- kimi-k3: attention 36.193 + shared experts 12.155 + dense 0.728 + routed-expert latent up/down projections 4.727 (one per layer, run for every token) + norms 0.592 + head 1.174 = 55.569, so 55.6. Routed experts are int4-packed in the repo, so shape sums for them are not used (the shapes total 1.50T, not 2.8T).
- qwen-3-coder-30b-a3b: 0.906 + 0.013 + 0.311 = 1.230, so 1.2.
- laguna-xs-2-1: 1.431 + 0.123 + 0.071 + 0.206 = 1.831, so 1.8.
- qwen-3-coder-next-80b: 1.541 + 0.151 + 0.050 + 0.311 = 2.053, so 2.1.
- qwen-3-coder-480b: 10.142 + 0.061 + 0.933 = 11.136, so 11.1.
- deepseek-r1-671b (layers below 61, MTP layer 61 removed; main model sums back to 671.1): 11.415 + 2.554 + 1.296 + 0.927 = 16.192, so 16.2.
- inkling-2-mini: attention 0.725 + dense MLP 0.205 + loop controllers, markov head and misc 0.071 + separate unembed 0.463 = 1.464, so 1.5. Input embed 0.463 and vision 0.318 excluded. The three loop passes re-read the looped layers, which is already inside activeB 5.4.
- minicpm-5-15b-a2-5b: 0.734 + 0.085 + 0.059 + 0.267 = 1.145, so 1.1.
- lfm-2-5-24b-a2b (tied embeddings): mixer 0.608 + dense 0.150 + embedding as head 0.262 = 1.020, so 1.0.
- fish-drama-3 (text backbone only, `model.language_model.*`): attention 1.284 + shared expert 0.126 + other 0.021 + lm_head 0.517 = 1.948, so 1.9. The audio decoder (about 0.5B of Fast AR layers and codebook tables) runs per audio frame and is not counted.
- Omitted: wan-2-2-14b (two experts used one at a time by noise level, not routed per token).

## Quality (task 6)
One consistent source per job, mapped to 1 to 10 and rounded:
- chat, code, reasoning, vision: AA Intelligence Index (current version, same index as the 4B to 40B class page) mapped as `round(1 + 0.19 x index)`. Scores used: Kimi K3.1 Pro 47 (not in catalog), GLM-5.3 32 (7), DeepSeek V4.1 Flash 1017 32 (7), GLM-5.3-Flash 28 (6), Qwen3.8-Flash-Next 28 (6), Qwen4 35B A3B 25 (6), Qwen3.8 27B 20 (5), Inkling 2 Mini 20 (5), Nanbeige4.3-33B 20 (5), Kimi K3 (Low) 17, MiniCPM5 15B 11 (3), Nemotron 3.5 Lightning 6 (2), Gemma 4 E4B 5, 31B 4, 26B A4B 4, 12B 3 (all 2), gpt-oss-120b 4 (2). Qwen4 35B A3B is the top 16 GB-class entry at 6 (next: Qwen3.8 27B, Inkling 2 Mini and Nanbeige at 5).
- image: AA text-to-image Elo, open weights, `1 + 9 x (Elo - 740) / (1093 - 740)` (740 and 1093 are the lowest and highest rows). Elo: FLUX.3 Klein 1038 (9), Qwen-Image-2.1 1045 (9), MiniMax H3-Image 1064 (9), Ideogram 4.0 Quality 1024 used as the proxy for 4.6 dev (8), FLUX.2 dev 1000 (8), Z-Image Turbo 934 (6), FLUX.2 klein 9B 929 (6), FLUX.1 dev 811 (3).
- video: AA text-to-video open-weights Elo, `1 + 9 x (Elo - 826) / (1161 - 826)`: MiniMax H3 1161 (10), LTX-2.5 Pro and Fast 931 and 932 (4). The LTX rows sit on the open-weights board but could be API tiers.
- speech to text: Open ASR average WER over 9 sets (Cohere card table), `10 - 5 x (WER - 4.97) / (8.24 - 4.97)`: Cohere Transcribe 2.0 4.97 (10), Whisper large-v3-turbo 5.65 (9), Cohere 2.0 Nano 5.77 (9), Parakeet v3 6.95 (7), Whisper large-v3 8.24 (5).
- text to speech: AA TTS arena Elo, `1 + 9 x (Elo - 826) / (1355 - 826)` (whole board): Fish Drama 3 1281 (9), Phonon 31M 1104 (6), Fish S2 Pro 1102 (6), Kokoro 82M 1059 (5), Qwen3 TTS 928 (3; the AA row may be the API model).
- Kept the old value (no score on the pages above): every other entry, including all Llama, Phi, DeepSeek R1, Devstral, Qwen coder and VL, Qwen3.5 and Qwen3.6, Llama 4, Laguna, Ornith 397B, whisper-small, SD3.5, Krea 2 Turbo, Wan, Hunyuan. These older scores are on the earlier judgement scale and are probably generous next to the new AA-based ones.
- Deviations from "keep the old value", all judgement:
  - kimi-k3 7: AA scores only Kimi K3 (Low) at 17 (4). Set to 7 so it outranks every 40B-or-smaller entry (best is 6), as asked.
  - deepseek-v4-1-flash-1214 7: AA has not scored it; set equal to the 1017 release (7) instead of the old 9, which came from vendor claims.
  - gpt-oss-20b 2: no AA row; capped at gpt-oss-120b (2) because it is the weaker sibling.
- New entries with no score anywhere (judgement, flag if you want them different): nemotron-3-5-bolt-e4b 2 (same as its Gemma E4B base), lfm-2-5-24b-a2b 3, ornith-1-5-9b 4, ornith-1-5-35b-a3b 5, qwen-image-2-1-turbo 8 (one below its non-turbo sibling), moss-image-sft 7, voxcpm-2 5. nanbeige 5, inkling 5, minicpm 3, cohere nano 9, fish S2 Pro 6, fish drama 3 9 are measured.
- `voice` mixes speech to text and text to speech; each is scored on its own scale, so compare only within `voiceJob`.

## Licences (task 7)
From the HF API license tag and card `license_name` of the listed repo (base repo where the GGUF repo differs). Apache-2.0: Qwen3.5, 3.6, 3.8, 4, Qwen3 coder and VL, gpt-oss, Gemma 4, Devstral Small 2, Wan 2.2, Z-Image Turbo, Kokoro, Moondream, MiniCPM, Cohere Transcribe, Inkling, Nanbeige, MOSS-Image, VoxCPM2, DeepSeek R1 32B distill, Qwen3-TTS. MIT: GLM-5.3 Flash, DeepSeek V4.1 and R1, Phi-4 reasoning, Whisper, Ornith. Others as the repo states them: Llama 3.1, 3.2, 3.3, 4; Qwen Community 1.0; Qwen Research; GLM-5.3 license; Kimi K3 license; Modified MIT (Devstral 2); OpenMDW-1.1 (Nemotron, Laguna); CC-BY-4.0 (Parakeet); CC-BY-NC-4.0 (Phonon); FLUX Kommunity (FLUX.3 Klein); non-commercial (FLUX.1 dev, FLUX.2 dev and klein 9B, Ideogram 4.6 dev); Stability AI Community; Krea 2 Community; MiniMax H3 Community; Tencent Hunyuan Community; LTX-2 Community; LFM 1.0; Fish Audio Research. Every entry has a licence.

## voiceJob (task 5)
stt: whisper-small, whisper-large-v3-turbo, whisper-large-v3, cohere-transcribe-2-0, cohere-transcribe-2-0-nano, parakeet-tdt-0-6b-v3. tts: kokoro-82m, phonon, qwen-3-tts-1-7b, fish-s2-pro, voxcpm-2, fish-drama-3.

## Basalt packs
`basalt` arrays added to qwen-4-35b-a3b, deepseek-v4-1-flash, deepseek-v4-1-flash-1214, qwen-3-8-flash-next-125b, qwen-3-6-35b-a3b, qwen-3-8-27b, inkling-2-mini, gemma-4-12b, gemma-4-26b-a4b and gemma-4-31b exactly as handed over; sources and derived values: `research/basalt-sources.md`.

## Corrections to the earlier report
- Fish Drama 3 is 35B with 3B active per the card (report: 34.7B). VoxCPM2 is 2B per the card (report: 1.5B). Nemotron Bolt E4B is 8B total, 4B effective (report: 7.5B).
- The old ggml-org Nemotron Lightning repo exists but lacks Q4_K_M, so the repo was switched.
- Inkling 2 Mini active: report said 3.4B; the card and AA say 5.4B effective per token, which is what the catalog uses.
- Not confirmed anywhere: the Qwen4 MMMU-Pro figure, any AA score for gpt-oss-20b, Gemma 4 12B beyond 3, Qwen3.6 35B.

---

# Update 2026-12-23: Local Max, Repo Max and the "How to get it" steps

81 entries now. No other entry's sizes, speeds or scores changed.

## Local Max and Repo Max
- Pages read: huggingface.co/tismaxxing/Qwen3.8-9B-Local-Max and huggingface.co/tismaxxing/Qwen3.8-9B-Repo-Max (README, file list, API).
- Both repos hold one Q4_K_M GGUF of 5,831,992,256 bytes (5.83 GB) and one bf16 picture add-on of 921,704,544 bytes (0.92 GB). The add-on is not counted in the size or the fit.
- API: architecture qwen35, context 262144, licence Apache-2.0.
- Test numbers are the maker's own and are labelled that way in the app. Local Max: 92 of 140 on the final test, the starting model got 64. Repo Max: 159 of 164, the starting model got 107. Both READMEs say these tests cover what the model was trained on.
- No public benchmark covers either model, so neither has a `quality` score. `bestPicks` leaves them out for the same reason. They sit in their own "Models I made" group instead.
- "Good at" and "Watch out" come from the READMEs, reworded.

## Where each step comes from
- LM Studio: lmstudio.ai/docs/app/basics, lmstudio.ai/docs/app/basics/download-model, huggingface.co/docs/hub/lmstudio. Discover tab (Ctrl or Cmd + 2), a full Hugging Face link works in its search bar, Chat tab, model picker (Ctrl or Cmd + L).
- Ollama: docs.ollama.com, ollama.com/download. `ollama run <tag>` only for entries with an `ollama` tag.
- llama.cpp: llama.app, the winget manifest and the Homebrew formula. `winget install llama.cpp` and `brew install llama.cpp` both ship llama-cli, llama-server and llama-mtmd-cli. llama-server opens a chat page on port 8080.
- `llama-cli -hf ... --jinja` and `llama-mtmd-cli -hf ... --jinja` for Local Max and Repo Max are copied from their READMEs.
- Basalt: docs/install.md and docs/configuration/index.md in its repo. See `research/basalt-sources.md`.

## Not confirmed
- Ollama with Local Max or Repo Max. Hugging Face serves an Ollama manifest for both, but I found no run that proves the model type works there, so the app shows no Ollama steps for them.
- The LM Studio steps were checked against its docs, not by downloading these exact files.
- Speeds for both are the app's estimate. Nobody has posted a measured run.
