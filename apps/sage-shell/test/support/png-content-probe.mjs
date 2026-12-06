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
  const stridePlus1 = stride + 1

  for (let y = 0; y < height; y++) {
    const rowIn = y * stridePlus1 + 1
    const filter = raw[rowIn - 1]
    const rowOut = y * stride
    const prevOut = rowOut - stride
    if (filter === 0) {
      pixels.set(raw.subarray(rowIn, rowIn + stride), rowOut)
    } else if (filter === 1) {
      for (let x = 0; x < bpp; x++) pixels[rowOut + x] = raw[rowIn + x]
      for (let x = bpp; x < stride; x++) {
        pixels[rowOut + x] = (raw[rowIn + x] + pixels[rowOut + x - bpp]) & 0xff
      }
    } else if (filter === 2) {
      if (y === 0) {
        pixels.set(raw.subarray(rowIn, rowIn + stride), rowOut)
      } else {
        for (let x = 0; x < stride; x++) {
          pixels[rowOut + x] = (raw[rowIn + x] + pixels[prevOut + x]) & 0xff
        }
      }
    } else if (filter === 3) {
      if (y === 0) {
        for (let x = 0; x < bpp; x++) pixels[rowOut + x] = raw[rowIn + x]
        for (let x = bpp; x < stride; x++) {
          pixels[rowOut + x] = (raw[rowIn + x] + (pixels[rowOut + x - bpp] >> 1)) & 0xff
        }
      } else {
        for (let x = 0; x < bpp; x++) {
          pixels[rowOut + x] = (raw[rowIn + x] + (pixels[prevOut + x] >> 1)) & 0xff
        }
        for (let x = bpp; x < stride; x++) {
          pixels[rowOut + x] = (raw[rowIn + x] + ((pixels[rowOut + x - bpp] + pixels[prevOut + x]) >> 1)) & 0xff
        }
      }
    } else if (filter === 4) {
      if (y === 0) {
        for (let x = 0; x < bpp; x++) pixels[rowOut + x] = raw[rowIn + x]
        for (let x = bpp; x < stride; x++) {
          pixels[rowOut + x] = (raw[rowIn + x] + pixels[rowOut + x - bpp]) & 0xff
        }
      } else {
        for (let x = 0; x < bpp; x++) {
          pixels[rowOut + x] = (raw[rowIn + x] + pixels[prevOut + x]) & 0xff
        }
        for (let x = bpp; x < stride; x++) {
          const a = pixels[rowOut + x - bpp]
          const b = pixels[prevOut + x]
          const c = pixels[prevOut + x - bpp]
          const p = a + b - c
          const pa = p >= a ? p - a : a - p
          const pb = p >= b ? p - b : b - p
          const pc = p >= c ? p - c : c - p
          const pr = pa <= pb && pa <= pc ? a : (pb <= pc ? b : c)
          pixels[rowOut + x] = (raw[rowIn + x] + pr) & 0xff
        }
      }
    } else {
      throw new Error(`Unknown PNG filter=${filter}`)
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
  const bucketSeen = new Uint8Array(4096)
  let colorBuckets = 0

  for (let y = y0; y < y1; y += step) {
    const rowOut = y * stride
    for (let x = x0; x < x1; x += step) {
      const idx = rowOut + x * bpp
      const r = pixels[idx]
      const g = pixels[idx + 1]
      const b = pixels[idx + 2]
      totalPixels++
      const m = r > g ? (r > b ? r : b) : (g > b ? g : b)
      if (m > maxChannel) maxChannel = m
      if (m > 12) nonBlackPixels++
      const bucket = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4)
      if (bucketSeen[bucket] === 0) {
        bucketSeen[bucket] = 1
        colorBuckets++
      }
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
    colorBuckets,
  }
}
