# Rig Builder

Type in your computer, see it in 3D, and find out which AI models it can run.

An AI model is the brain behind something like ChatGPT. Lots of them are free to download and run on your own computer. The catch is that some are small and some are huge, so I built this to show you which ones fit yours.

It's free. There's no sign up, and it runs on your own computer.

## Open it

You only do steps 1 and 2 once.

### On Windows

1. **Install Node.** It's a free program that runs Rig Builder. Get it from [nodejs.org/en/download](https://nodejs.org/en/download), open the file you downloaded, and keep clicking Next
2. **Get Rig Builder.** At the top of this page click the green **Code** button, then **Download ZIP**. Find the ZIP in your Downloads folder, right-click it, and pick **Extract All**
3. **Start it.** Open the new folder and double-click **Start on Windows**

### On a Mac

1. **Install Node.** It's a free program that runs Rig Builder. Get it from [nodejs.org/en/download](https://nodejs.org/en/download), open the file you downloaded, and keep clicking Continue
2. **Get Rig Builder.** At the top of this page click the green **Code** button, then **Download ZIP**. Find the ZIP in your Downloads folder and double-click it
3. **Start it.** Open the new folder and double-click **Start on Mac**

A plain window with text opens first. The first time, it spends a minute or two getting the parts it needs. Then Rig Builder opens in your browser.

Keep the text window open while you use Rig Builder. Close it when you're done.

## What you will see

- **A box to type in.** Type what you have, like `RTX 3080, 32GB RAM` or `16GB laptop`
- **Your computer in 3D.** Drag it to spin it around
- **A list of AI models.** Each one says how it will do on your computer:

| It says | What it means |
|---|---|
| Runs great | It fits and it's quick |
| Runs well | It uses some of your regular memory (RAM) too, and it's still quick |
| Runs slow | It works, but you'll be waiting |
| Too big | It needs more memory than you have |

- **Upgrades.** Click one to see what new parts would let you run
- **Share my rig.** Makes a tall picture of your computer for Stories, Reels and TikTok

My own two models are first in the list. They're free too:

- [Local Max](https://huggingface.co/tismaxxing/Qwen3.8-9B-Local-Max)
- [Repo Max](https://huggingface.co/tismaxxing/Qwen3.8-9B-Repo-Max)

## If something goes wrong

| What happened | What to do |
|---|---|
| Windows says it protected your PC | Windows says this about small files it hasn't seen before. If you got the ZIP from this page, click **More info**, then **Run anyway** |
| Your Mac says it can't check the file | Open **System Settings**, then **Privacy & Security**, scroll down and click **Open Anyway** |
| It says you need Node, but you just installed it | Restart your computer, then double-click the start file again |
| It says the folder is still zipped up | Right-click the ZIP, pick **Extract All**, and open the new folder |
| It couldn't get all the parts | Check that your internet works, then double-click the start file again |
| No page opened | Look in the text window for an address that starts with `http://localhost` and type it into your browser |
| The page says the file can't open by itself | You opened `index.html`. Double-click **Start on Windows** or **Start on Mac** instead |
| There's a flat drawing instead of 3D | Your browser can't show 3D right now. Everything else still works. Updating your browser often fixes it |
| Your computer isn't in the list | Type how much memory it has, like `16GB laptop`, and tell me what's missing in [Issues](https://github.com/Kanyelovesbitcoin/rig-builder/issues) |

---

## The technical part

Everything below is for people who want to change the code or check my numbers.

### Run it from a terminal

You need Node 20.19 or newer (22.12 or newer if you're on 22).

```bash
git clone https://github.com/Kanyelovesbitcoin/rig-builder.git
cd rig-builder
npm install
npm run dev
```

Then open the address it prints. `npm run build` makes a static site in `dist/` that works from any folder on any web host, and `npm run lint` checks the code.

It's Vite, React and three.js. There's no server and no database. The whole build is kept in the link, so copying the address copies the rig.

### How the speed estimate works

AI models write in tokens. A token is a small piece of text, and 100 tokens is about 75 words, so the site turns tokens into words by multiplying by 0.75.

Writing each token means reading the active part of the model from memory once. So speed is roughly how fast that memory is, divided by the gigabytes read per token, minus a few fixed costs. All of that is in `src/logic/speed.ts`.

- **Dense models** read the whole file for every token
- **Mixture-of-experts models** only read the experts each token picks. When they don't fit on the card, llama.cpp keeps attention and the shared weights on the card and moves the experts to regular memory (RAM), so they still type fast
- **[Basalt](https://github.com/jesdga95/basalt)** is a free engine for RTX 50 cards. It keeps the experts a chat uses most on the card, so even fewer reads hit RAM, and its drafting writes more than one token per pass

The constants are tuned against measured llama.cpp, LM Studio and Basalt runs, and most estimates land within 20% of them. When someone has posted a run of the exact card and model, the site shows that number instead. Every source is listed in `research/`.

### Where things are

- `src/data/hardware.json`: graphics cards, Macs, mini PCs and data center chips, with memory, bandwidth and power
- `src/data/models.json`: open models with their real file sizes, Basalt packs and quality scores
- `src/data/frontier.json`: the closed models you can't download, for comparison
- `src/data/benchmarks.json`: measured tokens a second
- `src/data/tiers.json`: the six levels and their facts
- `src/data/words.json`: the plain meanings of the hard words
- `src/parts/` and `src/scene/`: the 3D models and the room they stand in
- `src/share/`: the share card
- `research/*-sources.md`: where every number came from

Spot a wrong number or a missing model? [Open an issue](https://github.com/Kanyelovesbitcoin/rig-builder/issues) with a link to the source and I'll fix it.
