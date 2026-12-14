# Frontier models and GLM/Qwen research (checked 2026-12-13)

## Frontier models (src/data/frontier.json)

| Model | Release | Primary / best source | Notes |
|---|---|---|---|
| Claude Fable 5.2 | 2026-11 (Nov 9) | anthropic.com/news (listing) | Same underlying model as Mythos 5.2, which is restricted to vetted orgs. Fable is the public one. |
| Claude Opus 5.5 | 2026-09 (Sep 22) | anthropic.com/news (listing) | Still the current Opus. |
| GPT-6.3 Astra | 2026-12 (Dec 11) | openai.com/index/introducing-gpt-6-3-astra/ | Persistent mode up to 24h, native audio and video understanding. Page names no hardware. |
| Gemini 4 Carbon | 2026-10 | deepmind.google/models/gemini/ (month only), deepmind.google/models/model-cards/gemini-4-carbon/ | Carbon is based on Argon. Argon card says trained on TPUs. Argon is being routed to Carbon from Dec 15. Neon and Hydrogen exist but were skipped. |
| Grok 4.7 | 2026-09 (Sep 21) | Decrypt, Crowdfund Insider (secondary). x.ai/news returned 403 | No credible source ties it to Colossus 2, so no `home`. |
| Muse Wonder | 2026-10 (Oct 12) | techcrunch.com/2026/10/12/meta-releases-its-first-frontier-model-muse-wonder | Sold via Meta Model API, weights not released. Trained at Prometheus, central Ohio (TechCrunch). No chip type given. |
| Gemini Omni 1.2 Flash | 2026-11 (Nov 5) | arena.ai/leaderboard/text-to-video (rank 1, 1541, Dec 1 2026); blog.google Omni 1.2 post (via search, secondary date) | |
| Kling 4.0 | 2026-10 (Oct 15) | Bernama press release, Magica (secondary) | arena rank 4 on the Dec 1 board. |
| GPT-Image-2.5 Sunburst | 2026-09 (Sep 8) | openai.com/index/introducing-chatgpt-images-2-5/, developers.openai.com model page (snapshot 2026-09-08) | arena.ai text-to-image rank 1 (Dec 8 2026). |
| Nano Banana 3 | 2026-12 (Dec 8) | blog.google nano-banana-3 post (via search) | arena rank 7 at Dec 8 snapshot, newest release so likely not yet fully rated. |

Leaderboards read: arena.ai/leaderboard/text (page date Nov 22, 2026: Gemini 4 Carbon #1), text-to-video (Dec 1), text-to-image (Dec 8).

## `home` facts used (only these have a credible public source)
- Claude Fable 5.2 and Opus 5.5: Anthropic's compute post says it uses Google TPUs, Amazon Trainium and Nvidia GPUs, and AWS/Amazon describe Project Rainier (Trainium2). This is a statement about Claude overall, not tied to these exact models.
- Gemini 4 Carbon: Gemini 4 Argon model card says trained on TPUs, Carbon card says it is based on Argon. Ironwood (TPU7x) link is third-party only, so not claimed.
- Muse Wonder: Prometheus data center, Ohio (TechCrunch).

## Could not verify
- GPT-6.3 Astra, Grok 4.7, Omni, Kling, both image models: no hardware stated, so `home` omitted. Colossus 2 and Stargate not tied to a specific model by any credible source.
- Exact Gemini 4 Carbon release day (only "October 2026").
- Kling 4.0 and Omni 1.2 Flash dates come from press and aggregators, not the labs' own pages (could not open them).
- Seedance 2.5, Grok Imagine Video 1.5 and Wan 3.0 also rank high on video but were left out (no release month checked). Meta Muse Spark skipped (older, smaller than Wonder).
- Third-party blog claims (parameter counts such as Grok 4.7 "2.1T") were NOT used. No closed model sizes are listed.
- Anthropic news page showed Fable 5.2 on Nov 9; a Claude Opus 5.6 / Gemini 4 Krypton / Grok 5 were reported as unannounced as of Dec 9. Re-check before shipping.

## GLM and Qwen 4 (src/data/models.json)

- GLM 5.5 weights do not exist. Hugging Face API for author zai-org (checked 2026-12-13): newest open repos are GLM-5.3 and GLM-5.3-Flash (created 2026-08-25). Search for "glm-5.5" returns nothing relevant. docs.z.ai/guides/llm/glm-5.5 is 404. Ollama lists glm-5.4, glm-5.3, glm-5.3-flash, glm-5.2 as `:cloud` tags only (no local download). GLM-5.4 (744B, cloud) has no HF weights either.
- No roughly 32B GLM 5.x exists. GLM-5.3-Flash is 320B total / 18B active (zai-org model card, MIT license). GLM-5.3 is 753B (license "other"). The only small recent GLM is GLM-4.7-Flash (30B class, older) and GLM-4.1V 9B.
- Added instead (closest real thing, clearly named GLM 5.3): `glm-5-3-flash` and `glm-5-3`. Sizes summed from the live Unsloth file listings (HF tree API):
  - unsloth/GLM-5.3-Flash-GGUF: UD-IQ1_S 93.1 GB, UD-Q4_K_XL 199.7 GB, Q8_0 341.0 GB (BF16 641.6, UD-Q2_K_XL 108.7)
  - unsloth/GLM-5.3-GGUF: UD-IQ1_S 216.7 GB, UD-Q4_K_XL 467.3 GB, Q8_0 801.4 GB (BF16 1508.0)
  - No `ollama` tag (cloud only). Unsloth has no Q4_K_M for these, so UD-Q4_K_XL is used (same convention as DeepSeek V4.1 Flash in the file).
  - Neither fits 16 GB.
- Qwen 4: only `Qwen4-35B-A3B` is released (Qwen/Qwen4-35B-A3B, Apache-2.0). No 27B, 9B or 4B repo exists on huggingface.co/Qwen or unsloth as of today (a 27B is rumored, not confirmed). The existing `qwen-4-35b-a3b` entry matches Ollama (37 / 114 GB). Nothing smaller exists to add. Smallest quants on unsloth/Qwen4-35B-A3B-GGUF are UD-IQ1_S about 21.3 GB and UD-IQ2_XXS about 23.4 GB (each includes an 11.5 GB engram file), so it does not fit 16 GB of VRAM; a 16 GB claim only works with offloading to system RAM. I did not add or edit these variants.
