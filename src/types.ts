// Shared contracts for Rig Builder. Data agents fill the JSON catalogs to these
// shapes, 3D agents build components to these props. Do not change without
// telling the integrator.

// ---------- Data catalogs ----------

export type Vendor = 'nvidia' | 'amd' | 'intel' | 'apple' | 'other'

/** What kind of thing the person typed in */
export type HardwareKind =
  | 'gpu' // desktop graphics card
  | 'laptop-gpu' // GPU that lives inside a laptop (e.g. RTX 4060 Laptop)
  | 'mac' // Apple Silicon Mac (unified memory)
  | 'minipc' // mini PC / small box with unified or shared memory (e.g. Ryzen AI Max, DGX Spark)
  | 'server-gpu' // data center accelerator (A100, H100, B200 ...)

export interface HardwarePart {
  id: string // kebab-case, unique, e.g. "rtx-3080-10gb"
  name: string // display name, e.g. "RTX 3080 10GB"
  aliases: string[] // lowercase search strings, e.g. ["3080", "rtx 3080", "geforce 3080"]
  kind: HardwareKind
  vendor: Vendor
  /** VRAM in GB. For unified-memory machines, the default / most common config */
  memoryGB: number
  /** Other memory configs sold (Macs, mini PCs). Omit for fixed-VRAM cards */
  memoryOptionsGB?: number[]
  /** true when the AI model shares one memory pool with the system (Macs, some mini PCs) */
  unified: boolean
  year: number // launch year
  watts: number // typical board power / system power
  /** Visual hints for the 3D model. Card length in mm (GPUs only) */
  lengthMm?: number
  fans?: 0 | 1 | 2 | 3 // 0 = blower / passive server card
  slots?: number // case slots the card takes: 1, 2, 2.5, 3, 4
  /** Mac / mini PC body style */
  form?: 'laptop' | 'desktop' | 'mini'
  /** 1 (weakest) to 5 (strongest) rough class for AI work, used for flair only */
  tier: 1 | 2 | 3 | 4 | 5
  /**
   * Peak memory bandwidth in GB/s of the memory the AI model sits in:
   * VRAM for graphics cards, unified memory for Macs and mini PCs.
   * Drives the tokens-per-second estimate
   */
  bandwidthGBs?: number
  /**
   * true when the Basalt engine runs on this as its main card: NVIDIA Blackwell with compute
   * capability 12.0 / 12.1 (RTX 50 desktop and laptop, RTX PRO Blackwell, DGX Spark).
   * B200 / B300 are a different Blackwell (10.0) that only a fork supports
   */
  basaltReady?: boolean
}

export type ModelUse = 'chat' | 'code' | 'vision' | 'image' | 'video' | 'voice' | 'reasoning'

export interface ModelVariant {
  quant: string // e.g. "Q4_K_M", "Q8_0", "fp16", "fp8", "4bit"
  sizeGB: number // real download size in GB (Hugging Face file listing, split files summed)
  /**
   * Part of sizeGB that is a lookup table which can sit in system RAM and is barely read
   * per token (Qwen 4's n-gram table, Gemma's per-layer embeddings). Omit when there is none
   */
  tableGB?: number
}

/** A ready-made model file for the Basalt engine (its own .basalt format) */
export interface BasaltPack {
  /** e.g. "NVFP4", "STQ 3.0 bit (16 GB cards)" */
  name: string
  /** file on disk, GB */
  sizeGB: number
  /** memory it takes once loaded, graphics card and system RAM together, GB */
  loadedGB: number
  /** smallest graphics card the pack is set up for, GB */
  minVramGB: number
  /** system RAM it needs next to the card, GB */
  minRamGB: number
  /** Hugging Face repo id */
  repo: string
  /** file name inside the repo, when the repo holds several packs */
  file?: string
  /** true when the pack is a community build, not the Basalt author's */
  community?: boolean
}

export interface BenchmarkPoint {
  hardwareId: string
  hardwareName: string
  gpus: number
  model: string
  /** catalog id in models.json, when the model is in the catalog */
  modelId?: string
  quant: string
  sizeGB: number
  totalB: number
  activeB: number
  /** non-expert params read every token (mixture-of-experts only) */
  sharedB?: number
  tokensPerSec: number
  engine: string
  /** normalised engine: llama.cpp also covers LM Studio running llama.cpp */
  engineId?: 'llama.cpp' | 'ollama' | 'lmstudio' | 'basalt' | 'mlx' | 'vllm' | 'other'
  context: string
  /** context length in thousands of tokens the speed was measured at, when known */
  contextK?: number
  ramGB?: number
  ramType?: 'ddr4' | 'ddr5' | 'lpddr5x'
  /** where the weights sat: all on the card, experts moved to RAM, layers split, or CPU only */
  offload?: 'none' | 'experts' | 'layers' | 'cpu'
  /** true when speculative decoding / MTP drafting was on (skipped in calibration) */
  speculative?: boolean
  /** every expert forced onto the CPU (--cpu-moe), slower than the split this site suggests */
  cpuMoe?: boolean
  source: string
  note?: string
}

export interface ModelEntry {
  id: string // kebab-case unique
  name: string // e.g. "Qwen3 Coder 30B"
  maker: string // e.g. "Alibaba"
  params: string // e.g. "30B", "12B", "" when not applicable
  use: ModelUse[] // first entry is the main use
  released: string // "YYYY-MM"
  variants: ModelVariant[] // sorted smallest to largest
  ollama?: string // exact tag for `ollama pull`, e.g. "qwen3-coder:30b"
  huggingface?: string // repo id, e.g. "unsloth/Qwen3-Coder-30B-GGUF"
  /** One plain spoken line: what it is good for. No jargon, no em dashes, no trailing full stop */
  blurb: string
  /** 1 to 5: how much people talk about / download it right now */
  popularity: 1 | 2 | 3 | 4 | 5
  /** Total parameters in billions (e.g. 30 for "30B", 671 for DeepSeek R1). Omit when not applicable */
  totalB?: number
  /** Parameters used per token in billions. Equals totalB for dense models; smaller for mixture-of-experts (e.g. 3 for Qwen3 30B A3B) */
  activeB?: number
  /**
   * 1 to 10: how good it is at its main use compared with the other open models in this list,
   * from public leaderboards where they exist (source noted in research/models-sources.md)
   */
  quality?: number
  /**
   * Mixture-of-experts only: params in billions read for every token that are not routed
   * experts (attention, shared experts, output head). They stay on the graphics card when
   * the experts move to system RAM. Omit to fall back on 40% of activeB
   */
  sharedB?: number
  /** Ready-made Basalt packs (Blackwell cards only) */
  basalt?: BasaltPack[]
  /** e.g. "Apache-2.0", "MIT", "non-commercial" */
  licence?: string
  /** Voice models only: "stt" turns speech into text, "tts" reads text aloud */
  voiceJob?: 'stt' | 'tts'
  /** true for the models I trained. They sit first in the list on every rig, whatever the verdict */
  mine?: boolean
  mineNotes?: MineNotes
}

/** What to know about a model I trained. Every claim comes from its own README on Hugging Face */
export interface MineNotes {
  goodAt: string
  /** one thing it can get wrong */
  watchOut: string
  /** my own test, and it has to say so */
  test: string
  /** a first question to type */
  tryAsking: string
  /** the terminal command its README confirms */
  command: string
  /** the same, for questions about pictures */
  pictureCommand?: string
  /** extra download needed for pictures, GB */
  pictureGB?: number
}

export type LevelId = 'laptop' | 'desktop' | 'multi-gpu' | 'server' | 'rack' | 'datacenter'

export interface TierInfo {
  id: LevelId
  label: string // "Laptop", "Desktop", "Multi-GPU", "Server", "Rack", "Data center"
  /** AI-usable memory range this level covers, GB */
  memoryMinGB: number
  memoryMaxGB: number
  /** A real example build at this level */
  example: string
  /** Typical numbers used to draw and scale the 3D model */
  gpusPerNode: number // GPUs in one machine at this level
  memoryPerGpuGB: number // typical VRAM per GPU at this level
  nodesPerRack?: number // rack and up
  kwPerRack?: number // rack and up
  /** 3 to 5 short real facts, plain spoken, no em dashes, no trailing full stops */
  facts: string[]
  /** Rough cost in USD for the example build */
  costUSD: number
}

// ---------- 3D component contracts ----------

export interface Cosmetics {
  caseColor: string // hex, body color of case / laptop
  accent: string // hex, RGB lighting / glow color
  rgb: boolean // lighting on or off
}

/** Everything the 3D GPU needs. Derived from HardwarePart by the integrator */
export interface GpuVisual {
  id: string
  name: string
  vendor: Vendor
  memoryGB: number
  lengthMm: number // 170 (tiny) to 360 (monster)
  fans: 0 | 1 | 2 | 3
  slots: number // 1 to 4
  watts: number
}

export type PersonalForm = 'laptop' | 'desktop' | 'mac-laptop' | 'mac-desktop' | 'minipc'

/** One personal machine: levels "laptop", "desktop", "multi-gpu" */
export interface PersonalRigProps {
  form: PersonalForm
  /** 0 to 4 cards. Laptops, Macs and mini PCs get 0 (their chip is inside) */
  gpus: GpuVisual[]
  ramGB: number // system RAM (or unified memory for Macs / mini PCs)
  cosmetics: Cosmetics
  /** Desktop only: case fans installed, 0 to 7. Filled in this order: 3 on the upper side, 3 on the bottom, 1 on top. Default 3 */
  caseFans?: number
}

/** Big iron: levels "server", "rack", "datacenter" */
export interface ScaleRigProps {
  level: 'server' | 'rack' | 'datacenter'
  gpusPerServer: number // 4 to 10
  servers: number // total servers (1 at "server" level)
  serversPerRack: number // how many servers fill one rack
  cosmetics: Cosmetics
}

/**
 * World units are METERS. Every rig sits on the floor: y = 0 is the ground,
 * the model is centered on x = 0, z = 0. The Stage frames whatever is inside it.
 */

/** Closed flagship models you cannot download. Shown at the rack and data center levels */
export interface FrontierEntry {
  id: string
  name: string
  maker: string
  released: string // "YYYY-MM"
  use: ModelUse[]
  blurb: string
  /** id of the closest downloadable model in models.json */
  openRival?: string
  /** one public fact about the hardware it lives on, only when a credible source says so */
  home?: string
}
