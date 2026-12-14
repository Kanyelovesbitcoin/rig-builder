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
