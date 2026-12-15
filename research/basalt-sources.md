# Basalt packs: sources

All pages read on 2026-12-14. Basalt latest release then: 0.7.3 (11 Dec 2026), https://github.com/jesdga95/basalt/releases

Conversion: GiB x 1.074 = decimal GB, rounded to 0.1. "Stated" = number appears on the page. "Derived" = worked out by the rule below.

Rules used where a page gives no figure:
- loadedGB = file size (when no loaded figure is given).
- minVramGB = 16 for packs whose experts can sit in system RAM; for packs that must sit on the card, the figure the page gives for the card, else the pack size.
- minRamGB = ceil(loadedGB - minVramGB + 8), marked "derived".

Model pages: https://github.com/jesdga95/basalt/tree/main/docs/models (index.md and models.json list the model-to-repo mapping). GLM-5.3-Flash has no published pack (models.json repo is null; https://github.com/jesdga95/basalt/blob/main/docs/models/glm-5-3-flash.md says convert it yourself), so it is left out. Inkling 2 Mini's DQ8 file is described on the doc page (19.7 GB) but not listed in the HF repo, so only MX8 is recorded.

## qwen-4-35b-a3b
Sources: https://huggingface.co/jesdga/Qwen4-35B-A3B-Basalt, https://huggingface.co/florian862-art/Qwen4-35B-A3B-STQ-Basalt, https://github.com/jesdga95/basalt/blob/main/docs/models/qwen4-35b-a3b.md
- NVFP4: size 34.4 GB stated. loaded = size (derived). minVram 16 (derived; card page says experts that don't fit stay in RAM on a 16 GB card). minRam 27 (derived).
- MXFP8: size 61.9 GB stated. loaded = size (derived). minVram 16 (derived). minRam 54 (derived).
- STQ 3.0 bit (16 GB tier): 26.56 GiB stated, 28.5 GB. loaded = size (derived; the page gives experts-in-VRAM 11.39 GiB only). minVram 16 stated (tier). minRam 15: stated host RAM 11.5 to 13.6 GiB with `--ple-io direct`, top of range converted (13.6 x 1.074 = 14.6). Community build.
- STQ 2.75 bit (12 GB tier): 25.62 GiB stated, 27.5 GB. minVram 12 stated. minRam 15 as above. Community.
- STQ 2.5 bit (8 GB tier): 24.68 GiB stated, 26.5 GB. minVram 8 stated. minRam 15 as above. Community.
- Note: the HF page does not say which of the two "Experts / File" figures is the file size; the model doc and the ratio say the larger one is the file.
- Context claims (v0.7.3 release notes, https://github.com/jesdga95/basalt/releases/tag/v0.7.3): 256K on 16 GB and 32K on 12 GB. The model doc's example commands use 262144 (16 GB), 131072 (12 GB), 32768 (8 GB). They disagree on 12 GB.

## deepseek-v4-1-flash (1017 release)
Sources: https://huggingface.co/jesdga/DeepSeek-V4.1-Flash-1017-Basalt, https://huggingface.co/florian862-art/DeepSeek-V4.1-Flash-1017-STQ-Basalt, https://github.com/jesdga95/basalt/blob/main/docs/models/deepseek41.md
- UD-IQ1_M 260 GB, UD-IQ2_XXS 285 GB, NVFP4 428 GB: stated (decimal GB). loaded = size, minVram 16, minRam derived (252, 277). NVFP4 minRam 320 is stated ("about 320 GB of RAM to run well").
- STQ 1.75 bit: 272,827,984,796 bytes = 272.8 GB stated (254.09 GiB). loaded 121.0 GiB = 130.0 GB stated. minRam: "best for 128 to 192 GiB RAM", 128 GiB = 137.4, rounded up to 138. minVram 16 (derived, no card minimum stated). Community.
- STQ 2.14 bit (FullLoopCoda): 299,279,363,057 bytes = 299.3 GB stated. loaded 145.6 GiB = 156.4 GB stated. minRam "best for 192 GiB" = 206.2, rounded up to 207. Community.
- STQ 2.75 bit: 340,773,612,134 bytes = 340.8 GB stated. loaded 184.3 GiB = 197.9 GB stated (measured on 192 GiB RAM + 2 x 16 GiB VRAM). minRam "256 GiB RAM" = 274.9, rounded up to 275. The page labels it experimental, for testing only. Community.
- None of the 1017 pages states a minimum VRAM.

## deepseek-v4-1-flash-1214
Source: https://huggingface.co/jesdga/DeepSeek-V4.1-Flash-1214-Basalt (page says sizes are decimal GB)
- UD-IQ1_M: 260 GB stated. loaded = size, minVram 16, minRam 252 (derived).
- Native MXFP4: 289 GB + 222 GB = 511 GB stated (two files, open part 1; file recorded is part 1). minRam 503 (derived). The page says it needs Basalt 0.8.0 or later, but the latest release I saw is 0.7.3.
- The repo page shows no date. The 1214 pack is confirmed to exist on HF.

## qwen-3-8-flash-next-125b
Source: https://huggingface.co/jesdga/Qwen3.8-Flash-Next-Basalt (quality table, "file" column in GiB), https://github.com/jesdga95/basalt/blob/main/docs/models/qwen38-flash-next.md
- File sizes (GiB stated, x1.074): IQ1_S 65.6 (docs also say 70.4 GB as shipped; 70.4 used), IQ1_M 67.1, IQ2_XS 74.4, IQ3_XXS 81.6, IQ4_XS 90.9, Q4_K_XL 106.7, NVFP4-DQ6_K 122.0, NVFP4-DQ8 123.3, Q5_K_XL 150.5, Q6_K_XL 160.6, Q8_0 178.3.
- loaded = size, minVram 16, minRam derived for every pack. The page states no minimum VRAM or RAM.

## qwen-3-6-35b-a3b
Source: https://huggingface.co/jesdga/Qwen3.6-35B-A3B-Basalt, https://github.com/jesdga95/basalt/blob/main/docs/models/qwen36-35b-a3b.md
- NVFP4: 22.6 GB (21.1 GiB) stated. loaded 21.1 GiB all on the card = 22.7 GB stated. minVram 22.7 (all weights on card, per page). minRam 8 (derived).

## qwen-3-8-27b
Source: https://huggingface.co/jesdga/Qwen3.8-27B-Basalt, https://github.com/jesdga95/basalt/blob/main/docs/models/qwen38-27b.md
- QUASAR NVFP4: 19.7 GiB stated = 21.2 GB. Loaded: 16.0 GiB on card with drafter (17.2 GB) + 2.4 GiB page-locked RAM (2.6 GB) = 19.8 GB (stated parts, summed). minVram 17.2 (the stated card figure instead of the whole pack size, because the embedding sits in RAM). minRam 11 (derived).

## inkling-2-mini
Source: https://huggingface.co/jesdga/Inkling-2-Mini-Basalt, https://github.com/jesdga95/basalt/blob/main/docs/models/inkling2.md
- NVFP4 MX8: 19.6 GB stated. loaded = size. minVram 16 (derived; the doc says experts go to RAM when context needs room; card portion is 1.10 + 14.71 + 0.48 GiB, about 17.5 GB, so a 16 GB card needs some experts in RAM). minRam 12 (derived).

## gemma-4-12b, gemma-4-26b-a4b, gemma-4-31b
Source: https://huggingface.co/jesdga/Gemma-4-Basalt (sizes in GB), https://github.com/jesdga95/basalt/blob/main/docs/models/gemma4.md (card figures in GiB)
- 12B F8: 14.4 GB stated. loaded = size. minVram 12.4 = 11.5 GiB stated on card. minRam 10 (derived).
- 26B A4B NVFP4 F8: 18.4 GB stated. loaded = size. minVram 16 (doc shows it running on a 16 GB card with experts in RAM). minRam 11 (derived).
- 31B NVFP4 F8: 26.1 GB stated. loaded = size. minVram 22.1 = 20.6 GiB stated on a 32 GB card (doc says it does not fit a 16 GB card). minRam 12 (derived).

## Install facts
- Config-free serve form, default host/port 127.0.0.1:8080: https://github.com/jesdga95/basalt/blob/main/docs/configuration/index.md
- Download and config form: https://github.com/jesdga95/basalt
- Windows: https://github.com/jesdga95/basalt/blob/main/docs/building.md and https://github.com/jesdga95/basalt/blob/main/docs/platforms.md
