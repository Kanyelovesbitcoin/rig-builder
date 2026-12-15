# Rig Builder

Type in the computer you have and watch it show up as a 3D rig. Then see which local AI models it can run, how fast each one types, and what to upgrade next. It goes from an 8GB laptop all the way up to a data center.

## What it does

- Builds your setup as a 3D model: laptops, Macs, mini PCs, desktops with up to four graphics cards, servers, racks and whole data halls
- Checks every model in the catalog against your memory and puts each one in a group: runs great, runs great with RAM, runs slow, or won't fit
- Estimates tokens a second for chat and code models, and shows a real measured run when someone has posted one for that exact card
- Knows about Basalt, the free engine for RTX 50 cards that keeps the experts a chat uses most on the card and runs big models from RAM
- Picks the best model for each job on your rig: chat, code, thinking, images, video, speech to text and read aloud
- Makes a tall share card of your rig for Stories, Reels and TikTok, and keeps the whole build in the link

## How the speed estimate works

Writing each token means reading the active part of the model from memory once. So speed is roughly the gigabytes read per token divided by how fast that memory is, plus a few fixed costs. All of that is in `src/logic/speed.ts`.

- **Dense models** read the whole file every token
- **Mixture-of-experts models** only read the experts each token picks. When they don't fit on the card, llama.cpp keeps attention and the shared weights on the card and moves the experts to system RAM, so they still type fast
- **Basalt** caches the experts a chat keeps using, so even fewer reads hit RAM, and its drafting writes more than one token per pass

The constants are tuned against measured llama.cpp, LM Studio and Basalt runs, and most estimates land within 20% of them. When someone has posted a run of the exact card and model, the site shows that number instead. Every source is listed in `research/`.

## Run it

```bash
npm install
npm run dev
```

Then open the address it prints. `npm run build` makes a static site in `dist/` that you can host anywhere.

## Data

- `src/data/hardware.json`: graphics cards, Macs, mini PCs and data center chips, with memory, bandwidth and power
- `src/data/models.json`: open models with their real file sizes, Basalt packs and quality scores
- `src/data/frontier.json`: the closed frontier models, for context
- `src/data/benchmarks.json`: measured tokens a second
- `research/*-sources.md`: where every number came from

Spot a wrong number or a missing model? Open an issue with a link to the source and I'll fix it.
