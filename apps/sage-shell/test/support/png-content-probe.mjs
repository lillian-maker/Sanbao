import { readFileSync } from 'node:fs'
import { inflateSync } from 'node:zlib'
import { createHash } from 'node:crypto'

export function probePngContent(filePath, region = {}) {
  const buf = readFileSync(filePath)
  const sha256 = createHash('sha256').update(buf).digest('hex')
  if (buf.length < 33 || buf.readUInt32BE(0) !== 0x89504e47) {
    throw new Error(`Invalid PNG header: ${filePath}`)
  }
  let offset = 8
  let width = 0
  let height = 0
  let bitDepth = 0
  let colorType = 0
  const idatChunks = []

  while (offset + 8 <= buf.length) {
    const length = buf.readUInt32BE(offset)
    const type = buf.toString('ascii', offset + 4, offset + 8)
    const dataStart = offset + 8
    const dataEnd = dataStart + length
    if (type === 'IHDR') {
      width = buf.readUInt32BE(dataStart)
      height = buf.readUInt32BE(dataStart + 4)
      bitDepth = buf[dataStart + 8]
      colorType = buf[dataStart + 9]
    } else if (type === 'IDAT') {
      idatChunks.push(buf.subarray(dataStart, dataEnd))
    } else if (type === 'IEND') {
      break
    }
    offset = dataEnd + 4
  }

  if (bitDepth !== 8 || (colorType !== 2 && colorType !== 6)) {
    throw new Error(`Unsupported PNG format bitDepth=${bitDepth} colorType=${colorType} in ${filePath}`)
  }

  const bpp = colorType === 6 ? 4 : 3
  const stride = width * bpp
  const raw = inflateSync(Buffer.concat(idatChunks))
  const pixels = new Uint8Array(height * stride)

  const paeth = (a, b, c) => {
    const p = a + b - c
    const pa = Math.abs(p - a)
    const pb = Math.abs(p - b)
    const pc = Math.abs(p - c)
    if (pa <= pb && pa <= pc) return a
    if (pb <= pc) return b
    return c
  }

  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]
    const rowIn = y * (stride + 1) + 1
    const rowOut = y * stride
    const prevOut = (y - 1) * stride
    for (let x = 0; x < stride; x++) {
      const byte = raw[rowIn + x]
      const a = x >= bpp ? pixels[rowOut + x - bpp] : 0
      const b = y > 0 ? pixels[prevOut + x] : 0
      const c = y > 0 && x >= bpp ? pixels[prevOut + x - bpp] : 0
      if (filter === 0) pixels[rowOut + x] = byte
      else if (filter === 1) pixels[rowOut + x] = (byte + a) & 0xff
      else if (filter === 2) pixels[rowOut + x] = (byte + b) & 0xff
      else if (filter === 3) pixels[rowOut + x] = (byte + ((a + b) >> 1)) & 0xff
      else if (filter === 4) pixels[rowOut + x] = (byte + paeth(a, b, c)) & 0xff
      else throw new Error(`Unknown PNG filter=${filter}`)
    }
  }

  const x0 = Math.max(0, region.x0 ?? 460)
  const y0 = Math.max(0, region.y0 ?? 68)
  const x1 = Math.min(width, region.x1 ?? width)
  const y1 = Math.min(height, region.y1 ?? height)
  const step = Math.max(1, region.step ?? 1)

  let totalPixels = 0
  let nonBlackPixels = 0
  let maxChannel = 0
  const buckets = new Set()

  for (let y = y0; y < y1; y += step) {
    const rowOut = y * stride
    for (let x = x0; x < x1; x += step) {
      const idx = rowOut + x * bpp
      const r = pixels[idx]
      const g = pixels[idx + 1]
      const b = pixels[idx + 2]
      totalPixels++
      const m = Math.max(r, g, b)
      if (m > maxChannel) maxChannel = m
      if (m > 12) nonBlackPixels++
      buckets.add(((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4))
    }
  }

  const nonBlackRatio = totalPixels > 0 ? Number((nonBlackPixels / totalPixels).toFixed(4)) : 0
  return {
    width,
    height,
    sha256,
    totalPixels,
    nonBlackPixels,
    nonBlackRatio,
    maxChannel,
    colorBuckets: buckets.size,
  }
}
