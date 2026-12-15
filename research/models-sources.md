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
