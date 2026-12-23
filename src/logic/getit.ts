import type { Fit } from './fit'
import type { Derived } from './rig'
import { isText } from './speed'

/**
 * How to get a model running, as numbered steps, easiest way first.
 * Every command, tab and shortcut in here was read on the official docs
 * (LM Studio, Ollama, llama.cpp, Basalt). The list is in research/models-sources.md
 */

export interface Step {
  text: string
  /** something to paste, with its own copy button */
  copy?: string
  link?: { href: string; label: string }
}

export interface Way {
  id: 'lmstudio' | 'ollama' | 'llamacpp' | 'basalt' | 'page'
  title: string
  steps: Step[]
  note?: string
}

/** "5.8GB", "24GB" */
export function size(gb: number) {
  return gb >= 10 ? `${Math.round(gb)}GB` : `${gb.toFixed(1)}GB`
}

/** Names that are printed on the files of a GGUF download page */
const onThePage = (quant: string) => /^(UD-)?(I|T)?Q\d|^bf16$/i.test(quant)

const OPEN_TERMINAL = {
  mac: 'Open the Terminal app. Press Cmd + Space, type Terminal and press Return',
  pc: 'Open a terminal. On Windows, press the Windows key, type PowerShell and press Enter',
}

const firstWords = (fit: Fit) => (fit.model.mineNotes ? `ask it "${fit.model.mineNotes.tryAsking}"` : 'say hi')

function lmStudio(fit: Fit, mac: boolean, split: boolean): Way {
  const { model, variant } = fit
  const key = mac ? 'Cmd' : 'Ctrl'
  const gb = size(variant.sizeGB)
  return {
    id: 'lmstudio',
    title: 'LM Studio',
    steps: [
      {
        text: 'Get LM Studio. It\'s a free app for chatting with AI on your own computer',
        link: { href: 'https://lmstudio.ai/download', label: 'Get LM Studio' },
      },
      {
        text: `Open it and press ${key} + 2 to get to the Discover tab. Paste this in the search bar`,
        copy: `https://huggingface.co/${model.huggingface}`,
      },
      {
        text: onThePage(variant.quant)
          ? `Download the version called ${variant.quant}. It's ${gb}, so it can take a while`
          : `Download the version that's about ${gb}. It can take a while`,
      },
      { text: `Go to the Chat tab, press ${key} + L and pick the model. Then ${firstWords(fit)}` },
    ],
    note: split
      ? 'This one uses your graphics card and your regular memory together. If it feels slow in LM Studio, try the llama.cpp way below, which shares it out by itself'
      : undefined,
  }
}

function ollama(tag: string, mac: boolean, split: boolean): Way {
  return {
    id: 'ollama',
    title: 'Ollama',
    steps: [
      {
        text: 'Get Ollama. It\'s a free app that runs AI models with one typed line',
        link: { href: 'https://ollama.com/download', label: 'Get Ollama' },
      },
      { text: mac ? OPEN_TERMINAL.mac : OPEN_TERMINAL.pc },
      { text: 'Paste this and press Enter. It downloads the model first, then you can type your question', copy: `ollama run ${tag}` },
    ],
    note: split ? 'Ollama is often about half as fast for this one, because part of it sits in your regular memory' : undefined,
  }
}

function llamaCpp(fit: Fit, mac: boolean): Way {
  const { model, variant, plan } = fit
  const mine = model.mineNotes
  const gb = size(variant.sizeGB)
  // Qwen 4 and small Gemma models carry a lookup table that can wait in RAM
  const table = variant.tableGB && plan && plan.ramGB > 0 ? ' -ot per_layer_token_embd=CPU' : ''
  return {
    id: 'llamacpp',
    title: 'llama.cpp',
    steps: [
      { text: mac ? OPEN_TERMINAL.mac : OPEN_TERMINAL.pc },
      mac
        ? {
            text: 'Paste this to install it. You need Homebrew first, a free tool that installs things',
            copy: 'brew install llama.cpp',
            link: { href: 'https://brew.sh', label: 'Get Homebrew' },
          }
        : {
            text: 'On Windows, paste this to install it, then close the window and open a new one. On Linux, follow the steps on its site',
            copy: 'winget install llama.cpp',
            link: { href: 'https://llama.app', label: 'Open llama.app' },
          },
      mine
        ? { text: `Paste this and press Enter. It downloads ${gb} first, then you can type your question`, copy: mine.command }
        : {
            text: `Paste this and press Enter. It downloads ${gb} first. Then open http://localhost:8080 in your browser and chat`,
            copy: `llama-server -hf ${model.huggingface}:${variant.quant}${table}`,
          },
      ...(mine?.pictureCommand
        ? [{ text: `Want to ask about pictures too? Use this one instead. Pictures need a ${size(mine.pictureGB ?? 0)} add-on, and it gets that for you`, copy: mine.pictureCommand }]
        : []),
    ],
  }
}

function basalt(fit: Fit): Way {
  const pack = fit.pack!
  return {
    id: 'basalt',
    title: 'Basalt',
    steps: [
      {
        text: 'Set up Basalt with its guide. This is the hardest part, so take it slow',
        link: { href: 'https://github.com/jesdga95/basalt/blob/main/docs/install.md', label: 'Open the Basalt guide' },
      },
      pack.file
        ? {
            text: `In the Basalt folder, paste this to download the model. It's ${size(pack.sizeGB)}`,
            copy: `uv tool run --from huggingface-hub hf download ${pack.repo} ${pack.file} --local-dir models`,
          }
        : {
            text: `Download the ${pack.name} file from its page. It's ${size(pack.sizeGB)}`,
            link: { href: `https://huggingface.co/${pack.repo}`, label: 'Open the download page' },
          },
      ...(pack.file
        ? [
            { text: 'On Windows, paste this to start it', copy: `.\\bin\\basalt.exe serve models\\${pack.file}` },
            { text: 'On Linux, paste this one instead', copy: `bin/basalt serve models/${pack.file}` },
          ]
        : []),
    ],
    note: 'Basalt runs on Windows and Linux with an RTX 50 card',
  }
}

/** Models that don't chat: pictures, video and voice each need their own app, and the page says which */
function page(fit: Fit): Way {
  const { model } = fit
  const pictures = model.use[0] === 'image' || model.use[0] === 'video'
  return {
    id: 'page',
    title: 'Its download page',
    steps: [
      ...(pictures
        ? [
            {
              text: `Get ComfyUI. It's a free app people use to make ${model.use[0] === 'image' ? 'pictures' : 'videos'} with AI`,
              link: { href: 'https://www.comfy.org/download', label: 'Get ComfyUI' },
            },
          ]
        : []),
      {
        text: `Open the model's page and read how to run it. The download is about ${size(fit.variant.sizeGB)}, and it's trickier than a chat model`,
        link: { href: `https://huggingface.co/${model.huggingface}`, label: 'Open the page' },
      },
      ...(model.ollama ? [{ text: 'If you already use Ollama, this downloads it', copy: `ollama pull ${model.ollama}` }] : []),
    ],
  }
}

/** Every way I know works for this model on this computer, easiest first */
export function waysToRun(fit: Fit, d: Derived): Way[] {
  const { model, plan, pack } = fit
  if (pack) return [basalt(fit)]
  if (!isText(model)) return model.huggingface ? [page(fit)] : []
  const mac = d.parts.some((p) => p.vendor === 'apple')
  const gguf = !!model.huggingface && (!!model.mine || /gguf/i.test(model.huggingface))
  const split = !!plan && (plan.mode === 'experts' || plan.mode === 'layers' || plan.ramGB > 0) && plan.mode !== 'cpu'
  const big = d.level === 'server' || d.level === 'rack' || d.level === 'datacenter'
  const ways: Way[] = []
  // a server has no screen to click around on, so the desktop app only makes sense on a personal machine
  if (gguf && !big) ways.push(lmStudio(fit, mac, split))
  if (model.ollama) ways.push(ollama(model.ollama, mac, split))
  if (gguf) ways.push(llamaCpp(fit, mac))
  if (!ways.length && model.huggingface) ways.push(page(fit))
  return ways
}
