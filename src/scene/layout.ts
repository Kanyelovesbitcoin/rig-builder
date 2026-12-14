// Pure layout math for racks and data halls (meters, y up, fronts face +z
// before rotation). Kept separate so the integrator can read sizes without
// rendering anything.
import { RACK_D, RACK_W } from './shared'

export const COLD_AISLE = 1.2 // between facing rack fronts (two 0.6 m tiles)
export const HOT_AISLE = 1.2 // between rack backs
export const PAIR_PITCH = RACK_D * 2 + COLD_AISLE + HOT_AISLE // 4.8 m per hot/cold pair
export const MAX_RACKS = 10000

export interface RackSlot {
  x: number
  z: number
  /** 0 = front faces +z, PI = front faces -z */
  rotY: number
}

export interface RowLayout {
  racks: RackSlot[]
  rows: number
  perRow: number
  /** footprint size, x by z */
  width: number
  depth: number
}

/**
 * Rack level: up to 12 racks side by side in one row. More than 12 starts a
 * second row facing the first across a 1.2 m cold aisle (fronts face each
 * other). More than 24 adds further pairs behind a 1.2 m hot aisle.
 */
export function rackRowLayout(count: number): RowLayout {
  const n = Math.max(1, Math.floor(count))
  const perRow = Math.min(n, 12)
  const rows = Math.ceil(n / perRow)
  const racks: RackSlot[] = []
  for (let i = 0; i < n; i++) {
    const r = Math.floor(i / perRow)
    const c = i % perRow
    const x = (c - (perRow - 1) / 2) * RACK_W
    let z = 0
    let rotY = 0
    if (rows > 1) {
      const pair = Math.floor(r / 2)
      const side = r % 2
      const pairZ = -pair * PAIR_PITCH
      // side 0 sits behind the aisle facing +z, side 1 in front facing -z
      z = pairZ + (side === 0 ? -1 : 1) * (COLD_AISLE / 2 + RACK_D / 2)
      rotY = side === 0 ? 0 : Math.PI
    }
    racks.push({ x, z, rotY })
  }
  // center the footprint on the origin
  let minZ = Infinity
  let maxZ = -Infinity
  for (const r of racks) {
    minZ = Math.min(minZ, r.z - RACK_D / 2)
    maxZ = Math.max(maxZ, r.z + RACK_D / 2)
  }
  const cz = (minZ + maxZ) / 2
  for (const r of racks) r.z -= cz
  return { racks, rows, perRow, width: perRow * RACK_W, depth: maxZ - minZ }
}

export interface HallLayout {
  count: number
  racksPerRow: number
  segment: number // racks between cross aisles
  segments: number // segments per row
  crossAisle: number
  rows: number // always even (hot/cold pairs)
  pairs: number
  rowLength: number
  /** rack area footprint */
  width: number
  depth: number
  /** whole hall incl. perimeter cooling units */
  hallWidth: number
  hallDepth: number
  /** per rack: x, z, rotY (length count * 3) */
  slots: Float32Array
  /** cold aisle center z for each pair */
  pairZ: number[]
  /** x of each segment's start and end edge */
  segX: [number, number][]
}

export const HALL_SEGMENT = 10
export const CROSS_AISLE = 1.8
export const HALL_MARGIN_X = 4.5 // room for CRAH units along the ends
export const HALL_MARGIN_Z = 3

/**
 * Data hall: rows of racks in hot / cold aisle pairs, broken into segments of
 * 10 racks by 1.8 m cross aisles. Rows are about 2 * sqrt(racks) long so the
 * hall stays roughly square as it grows.
 */
export function hallLayout(racksIn: number): HallLayout {
  const count = Math.max(1, Math.min(MAX_RACKS, Math.ceil(racksIn)))
  const seg = HALL_SEGMENT
  const racksPerRow = Math.max(seg, Math.ceil((2 * Math.sqrt(count)) / seg) * seg)
  const segments = racksPerRow / seg
  let rows = Math.ceil(count / racksPerRow)
  if (rows % 2) rows++
  const pairs = rows / 2
  const segLen = seg * RACK_W
  const rowLength = segments * segLen + (segments - 1) * CROSS_AISLE
  const depth = pairs * PAIR_PITCH - HOT_AISLE
  const slots = new Float32Array(count * 3)
  const pairZ: number[] = []
  for (let p = 0; p < pairs; p++) pairZ.push((p - (pairs - 1) / 2) * PAIR_PITCH)
  const segX: [number, number][] = []
  for (let s = 0; s < segments; s++) {
    const x0 = -rowLength / 2 + s * (segLen + CROSS_AISLE)
    segX.push([x0, x0 + segLen])
  }
  // Fill from the front pair (largest z, nearest the default camera) backward
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / racksPerRow)
    const col = i % racksPerRow
    const s = Math.floor(col / seg)
    const x = segX[s][0] + ((col % seg) + 0.5) * RACK_W
    const pair = pairs - 1 - Math.floor(row / 2)
    const side = row % 2
    const z = pairZ[pair] + (side === 0 ? -1 : 1) * (COLD_AISLE / 2 + RACK_D / 2)
    slots[i * 3] = x
    slots[i * 3 + 1] = z
    slots[i * 3 + 2] = side === 0 ? 0 : Math.PI
  }
  return {
    count,
    racksPerRow,
    segment: seg,
    segments,
    crossAisle: CROSS_AISLE,
    rows,
    pairs,
    rowLength,
    width: rowLength,
    depth,
    hallWidth: rowLength + HALL_MARGIN_X * 2,
    hallDepth: depth + HALL_MARGIN_Z * 2,
    slots,
    pairZ,
    segX,
  }
}

export function rackCount(servers: number, serversPerRack: number) {
  return Math.max(1, Math.ceil(Math.max(1, servers) / Math.max(1, serversPerRack)))
}
