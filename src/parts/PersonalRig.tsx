import type { PersonalRigProps } from '../types'
import { Desktop, towerSize } from './Desktop'
import { Laptop, laptopSize } from './Laptop'
import { MacDesktop, MiniPc, macDesktopSize, miniPcSize } from './SmallBoxes'

/**
 * One personal machine. Sits on the floor (y = 0), centered on x = 0, z = 0,
 * front / glass / screen facing +z. Units are meters.
 */
export function PersonalRig({ form, gpus, ramGB, cosmetics, caseFans }: PersonalRigProps) {
  switch (form) {
    case 'desktop':
      return <Desktop gpus={gpus} ramGB={ramGB} cosmetics={cosmetics} caseFans={caseFans} />
    case 'laptop':
      return <Laptop key="pc" mac={false} cosmetics={cosmetics} />
    case 'mac-laptop':
      return <Laptop key="mac" mac cosmetics={cosmetics} />
    case 'mac-desktop':
      return <MacDesktop ramGB={ramGB} cosmetics={cosmetics} />
    case 'minipc':
      return <MiniPc ramGB={ramGB} cosmetics={cosmetics} />
    default:
      return null
  }
}

/** Outer bounding box of a personal rig, [x, y, z] in meters. Handy for camera framing */
export function personalRigSize({ form, gpus, ramGB }: Pick<PersonalRigProps, 'form' | 'gpus' | 'ramGB'>): [number, number, number] {
  switch (form) {
    case 'desktop':
      return towerSize(gpus.slice(0, 4), ramGB)
    case 'laptop':
      return laptopSize(false)
    case 'mac-laptop':
      return laptopSize(true)
    case 'mac-desktop':
      return macDesktopSize(ramGB)
    case 'minipc':
      return miniPcSize(ramGB)
    default:
      return [0.3, 0.3, 0.3]
  }
}
