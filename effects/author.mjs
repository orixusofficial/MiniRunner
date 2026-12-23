import { mkdtemp, mkdir, writeFile, readFile, copyFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { deflateSync, crc32 } from 'node:zlib'

const editor = process.argv[2] && resolve(process.argv[2])
const output = resolve(import.meta.dir, '../public/effects')
const workspace = await mkdtemp(join(tmpdir(), 'minirunner-vfx-'))
const textures = 'particles'
await mkdir(join(workspace, textures))
await mkdir(join(output, textures), { recursive: true })

// Alpha masks authored for this set. Both tint and particle motion are exported by Effekseer.
const masks = {
  glow: (x, y) => Math.max(0, 1 - Math.hypot(x, y)) ** 2,
  ring: (x, y) => Math.exp(-((Math.hypot(x, y) - .72) ** 2) * 125) * Math.min(1, Math.max(0, 9 * (1 - Math.hypot(x, y)))),
  star: (x, y) => Math.max(0, 1 - Math.hypot(x, y)) ** 5 + Math.max(0, 1 - Math.abs(x) - Math.abs(y) * 11) ** 2 + Math.max(0, 1 - Math.abs(y) - Math.abs(x) * 11) ** 2,
  spark: (x, y) => Math.max(0, 1 - Math.abs(y)) * Math.max(0, 1 - Math.abs(x) * (6 + 9 * Math.abs(y))),
  paper: (x, y) => Math.max(0, 1 - Math.max(Math.abs(x) * 2.65, Math.abs(y) * 1.28) ** 16) * (.85 - y * .13),
  chip: (x, y) => Math.max(0, 1 - Math.max(Math.abs(x * .77 + y * .37), Math.abs(y * .94 - x * .23)) ** 12) * (.77 - y * .22),
  smoke: (x, y) => {
    const edge = Math.max(0, 1 - Math.hypot(x, y) * (1.01 + .09 * Math.sin(Math.atan2(y, x) * 6)))
    return edge ** 1.65 * (.87 + .13 * Math.sin(x * 18) * Math.cos(y * 16))
  },
}

function png(mask) {
  const size = 64
  const raw = Buffer.alloc((4 * size + 1) * size)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const offset = y * (4 * size + 1) + 1 + x * 4
      raw.fill(255, offset, offset + 3)
      raw[offset + 3] = Math.round(255 * Math.min(1, mask((x + .5) / 32 - 1, (y + .5) / 32 - 1)))
    }
  }
  const chunk = (name, data) => {
    const type = Buffer.from(name)
    const result = Buffer.alloc(data.length + 12)
    result.writeUInt32BE(data.length)
    type.copy(result, 4)
    data.copy(result, 8)
    result.writeUInt32BE(crc32(Buffer.concat([type, data])), result.length - 4)
    return result
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(size)
  header.writeUInt32BE(size, 4)
  header.set([8, 6], 8)
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ])
}

for (const [name, mask] of Object.entries(masks)) {
  const file = join(textures, name + '.png')
  await writeFile(join(workspace, file), png(mask))
  if (editor) await copyFile(join(workspace, file), join(output, file))
}

const tag = (name, value) => '<' + name + '>' + value + '</' + name + '>'
const valueRange = (value) => {
  const [min, max] = typeof value === 'number' ? [value, value] : value
  return tag('Center', (min + max) / 2) + tag('Max', max) + tag('Min', min)
}
const vec = (values, convert) => ['X', 'Y', 'Z'].map((key, index) => tag(key, convert(values[index]))).join('')
const rgba = (values) => ['R', 'G', 'B', 'A'].map((key, index) => tag(key, values[index] ?? 255)).join('')

function sprite({
  name, texture, count = 1, life = 30, interval = .75, delay = 0,
  pos = [0, 0, 0], velocity = [0, 0, 0], acceleration = [0, 0, 0],
  scale = 1, expand = 0, color = [255, 255, 255, 255], blend = 2,
  fade = 12, fadeIn = 1, angle = 0, spin = 0, flat = false, aspect,
}) {
  const motion = tag('PVA', tag('Location', vec(pos, valueRange)) + tag('Velocity', vec(velocity, valueRange)) + tag('Acceleration', vec(acceleration, valueRange)))
  const turn = tag('PVA', tag('Rotation', vec([flat ? -90 : 0, 0, angle], valueRange)) + tag('Velocity', vec([0, 0, spin], valueRange)))
  const scaleMotion = aspect
    ? tag('Type', 1) + tag('PVA', tag('Scale', vec(aspect.map(factor => typeof scale === 'number' ? scale * factor : scale.map(x => x * factor)), valueRange)) + tag('Velocity', vec(aspect.map(factor => expand * factor), valueRange)))
    : tag('Type', 3) + tag('SinglePVA', tag('Scale', valueRange(scale)) + tag('Velocity', valueRange(expand)))
  return tag('Node', [
    tag('Name', name),
    tag('CommonValues', tag('MaxGeneration', tag('Value', count)) + tag('Life', valueRange(life)) + tag('GenerationTime', valueRange(interval)) + tag('GenerationTimeOffset', valueRange(delay))),
    tag('LocationValues', tag('Type', 1) + motion),
    tag('RotationValues', tag('Type', 1) + turn),
    tag('ScalingValues', scaleMotion),
    tag('RendererCommonValues', tag('ColorTexture', textures + '/' + texture + '.png') + tag('AlphaBlend', blend) +
      tag('FadeInType', 1) + tag('FadeIn', tag('Frame', fadeIn)) + tag('FadeOutType', 1) + tag('FadeOut', tag('Frame', fade)) +
      tag('ZWrite', 0) + tag('ZTest', 1)),
    tag('DrawingValues', tag('Type', 2) + tag('ColorAll', tag('Type', 0) + tag('Fixed', rgba(color))) + tag('Sprite', tag('Billboard', flat ? 2 : 3))),
    '<Children/>',
  ].join(''))
}

const ring = (size, grow, life, color = [255, 255, 255, 200], delay = 0) => ({
  name: 'Expanding floor ring', texture: 'ring', pos: [0, .01, 0], flat: true, scale: size, expand: grow, life, color, delay, fade: life * .65,
})
const flash = (size, color, delay = 0) => ({
  name: 'Soft light core', texture: 'glow', scale: size, expand: .13, life: 15, color, delay, fade: 13,
})
const spray = (name, count, power, color, options = {}) => ({
  name, count, texture: 'spark', life: [22, 37], scale: [.24, .5], interval: .42,
  pos: [[-.26, .26], .12, [-.25, .25]], velocity: [[-power, power], [power * .45, power * 1.3], [-power * .7, power * .7]],
  acceleration: [0, -.005, 0], angle: [-180, 180], spin: [-4, 4], color, ...options,
})
const blue = [138, 223, 255, 205]
const gold = [255, 207, 84, 240]
const white = [255, 255, 255, 220]
const warm = [255, 106, 64, 225]
const rose = [255, 82, 144, 220]
const lime = [153, 255, 116, 234]
const dust = (count, size, color) => ({
  name: 'Rolling dust puffs', texture: 'smoke', count, life: [16, 25], interval: 1.4, blend: 1,
  pos: [[-.32, .32], [.05, .14], [-.2, .24]], velocity: [[-.026, .026], [.007, .026], [.014, .038]],
  scale: [size * .6, size], expand: .022, color, angle: [-180, 180], spin: [-2, 2], fade: 17,
})
const paper = (color, delay) => spray('Fluttering color strips', 8, .078, color, {
  texture: 'paper', life: [55, 94], scale: [.29, .47], blend: 1, delay, interval: 1.25,
  velocity: [[-.092, .092], [.012, .085], [-.075, .075]], acceleration: [0, -.002, 0], fade: 18, spin: [-13, 16],
})

const recipes = {
  dust: [dust(4, .58, [255, 235, 169, 145])],
  launch: [ring(.75, .11, 26, blue), flash(.95, [120, 215, 255, 144]), spray('Launch streaks', 9, .085, white, { life: [13, 24] })],
  growth: [ring(.7, .125, 29), flash(1.32, [255, 255, 232, 165]), spray('Rising diamonds', 15, .115, white, { texture: 'star', life: [26, 43], acceleration: [0, -.002, 0] })],
  multiply: [
    ring(.64, .16, 37), ring(.57, .127, 32, [247, 241, 255, 149], 7), flash(1.65, [255, 250, 255, 205]),
    spray('Wide multiplication rays', 15, .15, white, { scale: [.42, .74], life: [24, 41] }),
    spray('Rising star trails', 13, .105, [240, 233, 255, 235], { texture: 'star', delay: 5, acceleration: [0, -.002, 0], life: [32, 54] }),
  ],
  drain: [
    ring(3.25, -.072, 31, [255, 234, 230, 184]), flash(.95, [255, 177, 164, 129]),
    spray('Falling penalty embers', 14, .073, [255, 239, 223, 238], { velocity: [[-.09, .09], [.04, .115], [-.095, .095]], acceleration: [0, -.009, 0] }),
  ],
  impact: [
    ring(.52, .085, 24, [255, 178, 96, 154]), flash(.86, gold), dust(5, .75, [195, 111, 70, 153]),
    spray('Hot sparks', 11, .13, gold, { life: [13, 26], scale: [.35, .57] }),
    spray('Barrier fragments', 6, .075, warm, { texture: 'chip', blend: 1, scale: [.23, .39], life: [18, 28] }),
  ],
  clash: [
    flash(.83, [255, 226, 148, 211]),
    spray('Clash streaks', 8, .116, gold, { life: [11, 22], scale: [.26, .53] }),
    spray('Blue counter sparks', 5, .115, blue, { texture: 'star', life: [14, 22] }),
  ],
  firework: [
    flash(1.58, [255, 241, 187, 235]),
    spray('Exploding star corona', 23, .13, gold, { texture: 'star', velocity: [[-.155, .155], [-.105, .155], [-.105, .105]], life: [35, 57], acceleration: [0, -.0016, 0], scale: [.37, .67] }),
    spray('Secondary crackle', 12, .09, [255, 255, 255, 240], { delay: 8, texture: 'spark', life: [19, 35] }),
  ],
  confetti: [paper(rose, 0), paper(lime, 4), paper(blue, 8), paper(gold, 12), paper([213, 137, 255, 245], 16)],
  defeat: [
    ring(.8, .144, 39, [241, 107, 148, 203]), flash(1.3, [255, 107, 139, 159]),
    dust(12, 1.05, [128, 68, 156, 158]),
    spray('Falling knockout embers', 19, .13, rose, { texture: 'star', velocity: [[-.16, .16], [.025, .115], [-.11, .11]], acceleration: [0, -.006, 0] }),
  ],
  coin: [
    flash(.82, gold),
    spray('Pickup stars', 12, .064, gold, { texture: 'star', scale: [.32, .57], velocity: [[-.075, .075], [.035, .103], [-.053, .053]], life: [21, 35], acceleration: [0, -.003, 0] }),
  ],
}

for (const [name, layers] of Object.entries(recipes)) {
  const project = join(workspace, name + '.efkproj')
  const xml = '<?xml version="1.0" encoding="utf-8"?>\n' + tag('EffekseerProject',
    tag('Root', tag('Name', 'Root') + tag('Children', layers.map(sprite).join('\n'))) +
    tag('ToolVersion', '1.80.8') + tag('Version', 3) + tag('StartFrame', 0) + tag('EndFrame', 120) + tag('IsLoop', 'false'))
  await writeFile(project, xml)
  if (!editor) continue

  const binary = join(output, name + '.efk')
  const result = Bun.spawnSync([editor, '-cui', '-in', project, '-e', binary, '-m', '1'], {
    cwd: dirname(editor),
    stdout: 'pipe',
    stderr: 'pipe',
    windowsHide: true,
  })
  const data = await readFile(binary).catch(() => Buffer.alloc(0))
  if (result.exitCode !== 0 || data.subarray(0, 4).toString() !== 'SKFE' || data.length < 256) {
    throw new Error('Exporter failed for ' + name + ': ' + result.stderr.toString() + result.stdout.toString())
  }
  console.log(name + '.efk', data.length, 'bytes')
}
console.log('Editable Effekseer projects: ' + workspace)
