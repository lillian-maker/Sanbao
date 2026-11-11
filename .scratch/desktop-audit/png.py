"""纯 Python PNG 读写（无 PIL）：裁剪、拼接、WCAG 对比度。只支持 8-bit RGB/RGBA 非隔行 PNG（macOS 截图即此格式）。"""
import struct, zlib
import numpy as np

def read(path):
    data = open(path, 'rb').read()
    assert data[:8] == b'\x89PNG\r\n\x1a\n', 'not png'
    pos, idat, w, h, ct = 8, [], 0, 0, 0
    while pos < len(data):
        ln, typ = struct.unpack('>I4s', data[pos:pos + 8]); body = data[pos + 8:pos + 8 + ln]; pos += 12 + ln
        if typ == b'IHDR': w, h, bd, ct, _, _, il = struct.unpack('>IIBBBBB', body); assert bd == 8 and il == 0, (bd, il)
        elif typ == b'IDAT': idat.append(body)
        elif typ == b'IEND': break
    ch = {2: 3, 6: 4, 0: 1, 4: 2}[ct]
    raw = zlib.decompress(b''.join(idat)); stride = w * ch
    out = np.zeros((h, stride), dtype=np.uint8); prev = np.zeros(stride, dtype=np.int32); p = 0
    for y in range(h):
        f = raw[p]; line = np.frombuffer(raw[p + 1:p + 1 + stride], dtype=np.uint8).astype(np.int32); p += 1 + stride
        if f == 0: cur = line
        elif f == 1:
            cur = line.copy()
            for i in range(ch, stride): cur[i] = (cur[i] + cur[i - ch]) & 255
        elif f == 2: cur = (line + prev) & 255
        elif f == 3:
            cur = line.copy()
            for i in range(stride): cur[i] = (cur[i] + ((cur[i - ch] if i >= ch else 0) + prev[i]) // 2) & 255
        elif f == 4:
            cur = line.copy()
            for i in range(stride):
                a = cur[i - ch] if i >= ch else 0; b = prev[i]; c = prev[i - ch] if i >= ch else 0
                pa, pb, pc = abs(b - c), abs(a - c), abs(a + b - 2 * c)
                pr = a if pa <= pb and pa <= pc else (b if pb <= pc else c)
                cur[i] = (cur[i] + pr) & 255
        out[y] = cur; prev = cur
    img = out.reshape(h, w, ch)
    if ch == 3: img = np.concatenate([img, np.full((h, w, 1), 255, np.uint8)], axis=2)
    elif ch == 1: img = np.repeat(img, 3, axis=2); img = np.concatenate([img, np.full((h, w, 1), 255, np.uint8)], axis=2)
    return img  # h×w×4

def write(path, img):
    h, w, _ = img.shape
    raw = b''.join(b'\x00' + img[y].tobytes() for y in range(h))
    def chunk(t, b): return struct.pack('>I', len(b)) + t + b + struct.pack('>I', zlib.crc32(t + b) & 0xffffffff)
    open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw, 6)) + chunk(b'IEND', b''))

def crop(img, x, y, w, h):
    H, W = img.shape[:2]; x0, y0 = max(0, int(x)), max(0, int(y)); x1, y1 = min(W, int(x + w)), min(H, int(y + h))
    return img[y0:y1, x0:x1]

def hstack(imgs, gap=16, bg=(235, 235, 235, 255)):
    h = max(i.shape[0] for i in imgs); w = sum(i.shape[1] for i in imgs) + gap * (len(imgs) - 1)
    out = np.zeros((h, w, 4), np.uint8); out[:] = bg; x = 0
    for i in imgs: out[:i.shape[0], x:x + i.shape[1]] = i; x += i.shape[1] + gap
    return out

def vstack(imgs, gap=16, bg=(235, 235, 235, 255)):
    w = max(i.shape[1] for i in imgs); h = sum(i.shape[0] for i in imgs) + gap * (len(imgs) - 1)
    out = np.zeros((h, w, 4), np.uint8); out[:] = bg; y = 0
    for i in imgs: out[y:y + i.shape[0], :i.shape[1]] = i; y += i.shape[0] + gap
    return out

def _lum(rgb):
    c = rgb / 255.0; c = np.where(c <= 0.03928, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    return 0.2126 * c[..., 0] + 0.7152 * c[..., 1] + 0.0722 * c[..., 2]

def text_contrast(img):
    """估算文字对比度：背景 = 众数颜色；前景 = 与背景色距 ≥ 90 的像素中，按色距取最远 50% 的中位色（抗锯齿边缘被排除）。
    前景像素 < 40 个视为无文字，返回 (None, None, bg)。返回 (ratio, fg, bg)。"""
    px = img[..., :3].reshape(-1, 3).astype(np.int32)
    keys = px[:, 0] * 65536 + px[:, 1] * 256 + px[:, 2]
    vals, counts = np.unique(keys, return_counts=True); bgk = vals[counts.argmax()]
    bg = np.array([bgk // 65536, (bgk // 256) % 256, bgk % 256])
    dist = np.abs(px - bg).sum(axis=1)
    cand = px[dist >= 90]
    if len(cand) < 40: return None, None, bg.tolist()
    lb = _lum(bg.astype(float)); dl = np.abs(_lum(cand.astype(float)) - lb)
    far = cand[dl >= np.percentile(dl, 90)]  # 亮度差最大的 10%：文字像素
    fg = np.median(far, axis=0)
    l1, l2 = _lum(fg.astype(float)), _lum(bg.astype(float)); hi, lo = max(l1, l2), min(l1, l2)
    return round(float((hi + 0.05) / (lo + 0.05)), 2), [int(v) for v in fg], bg.tolist()
