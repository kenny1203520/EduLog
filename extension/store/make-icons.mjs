// Regenerates extension/icons/*.png (16/32/48/128): a brand-blue rounded square with a white "E" and a check mark.
// Pure Node (zlib), 4x4 supersampled; run: node store/make-icons.mjs
import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'
const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
const crc = buf => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
const chunk = (type, data) => { const t = Buffer.from(type), len = Buffer.alloc(4), sum = Buffer.alloc(4); len.writeUInt32BE(data.length); sum.writeUInt32BE(crc(Buffer.concat([t, data]))); return Buffer.concat([len, t, data, sum]) }
const inRound = (x, y, r) => { const dx = Math.max(r - x, x - (1 - r), 0), dy = Math.max(r - y, y - (1 - r), 0); return dx * dx + dy * dy <= r * r }
const inBox = (x, y, [x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1
const E = [[0.28, 0.24, 0.40, 0.76], [0.28, 0.24, 0.72, 0.36], [0.28, 0.44, 0.64, 0.56], [0.28, 0.64, 0.72, 0.76]]
const distToSeg = (x, y, [ax, ay, bx, by]) => { const vx = bx - ax, vy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy))); return Math.hypot(x - ax - t * vx, y - ay - t * vy) }
function sample(x, y) {
  if (!inRound(x, y, 0.22)) return [0, 0, 0, 0]
  if (E.some(b => inBox(x, y, b))) return [255, 255, 255, 255]
  if (distToSeg(x, y, [0.62, 0.60, 0.72, 0.70]) < 0.045 || distToSeg(x, y, [0.72, 0.70, 0.88, 0.50]) < 0.045) return [250, 204, 21, 255]
  return [30, 64, 175, 255]
}
function png(size) {
  const ss = 4, rows = []
  for (let py = 0; py < size; py++) {
    const row = [0]
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0, a = 0
      for (let sy = 0; sy < ss; sy++) for (let sx = 0; sx < ss; sx++) { const [cr, cg, cb, ca] = sample((px + (sx + .5) / ss) / size, (py + (sy + .5) / ss) / size); r += cr * ca; g += cg * ca; b += cb * ca; a += ca }
      const n = ss * ss
      row.push(a ? Math.round(r / a) : 0, a ? Math.round(g / a) : 0, a ? Math.round(b / a) : 0, Math.round(a / n))
    }
    rows.push(Buffer.from(row))
  }
  const head = Buffer.alloc(13); head.writeUInt32BE(size, 0); head.writeUInt32BE(size, 4); head.set([8, 6, 0, 0, 0], 8)
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.concat(rows))), chunk('IEND', Buffer.alloc(0))])
}
mkdirSync(new URL('../icons/', import.meta.url), { recursive: true })
for (const size of [16, 32, 48, 128]) writeFileSync(new URL(`../icons/icon-${size}.png`, import.meta.url), png(size))
