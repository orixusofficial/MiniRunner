export const SKINS = {
  blue: { label: 'Blue', color: '#1259f7', price: 0 },
  red: { label: 'Red', color: '#bb111d', price: 100 },
  green: { label: 'Green', color: '#08a644', price: 200 },
  pink: { label: 'Pink', color: '#f83db6', price: 300 },
  purple: { label: 'Purple', color: '#862aee', price: 400 },
  orange: { label: 'Orange', color: '#ff6817', price: 500 },
  yellow: { label: 'Yellow', color: '#ffed1a', price: 600 },
  cyan: { label: 'Cyan', color: '#06e5fb', price: 700 },
  black: { label: 'Black', color: '#171828', price: 800 },
  white: { label: 'White', color: '#ffffff', price: 800 },
} as const

export type Skin = keyof typeof SKINS
export const DEFAULT_SKIN: Skin = 'blue'
export const SKIN_OPTIONS = Object.keys(SKINS) as Skin[]

export function isSkin(value: unknown): value is Skin {
  return typeof value === 'string' && Object.hasOwn(SKINS, value)
}


