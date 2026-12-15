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
}

export type ModelUse = 'chat' | 'code' | 'vision' | 'image' | 'video' | 'voice' | 'reasoning'

export interface ModelVariant {
  quant: string // e.g. "Q4_K_M", "Q8_0", "fp16", "fp8", "4bit"
  sizeGB: number // real download size in GB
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
