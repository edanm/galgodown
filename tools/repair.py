# Headless Chrome sometimes captures a frame before the bottom bar has been painted.
# Find those frames and give them the nearest good one instead.  Usage: repair.py <framedir> <tail-frames-to-skip>
import collections, glob, os, shutil, struct, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
d, tail = sys.argv[1], int(sys.argv[2])
tmp = tempfile.mkdtemp()
def bad(f):
    out = os.path.join(tmp, os.path.basename(f) + '.bmp')
    subprocess.run(['sips', '-s', 'format', 'bmp', f, '--out', out], capture_output=True, check=True)
    b = open(out, 'rb').read(); os.remove(out)
    off = struct.unpack_from('<I', b, 10)[0]; w, h = struct.unpack_from('<ii', b, 18); n = struct.unpack_from('<H', b, 28)[0] // 8; stride = (w * n + 3) // 4 * 4
    # red channel at both ends of the size-button panel
    return tuple(b[off + (1208 if h < 0 else h - 1 - 1208) * stride + x * n + 2] for x in (22, 562))
frames = sorted(glob.glob(d + '/*.jpg'))[:-tail]  # the end card covers the bar
with ThreadPoolExecutor(8) as ex: probes = list(ex.map(bad, frames))
# whatever those pixels usually are is the painted panel
usual = [collections.Counter(p[k] for p in probes).most_common(1)[0][0] for k in (0, 1)]
flags = [any(abs(p[k] - usual[k]) > 6 for k in (0, 1)) for p in probes]
good = [i for i, x in enumerate(flags) if not x]
assert len(good) > len(frames) * 0.8, 'too many unpainted frames: the probe is probably wrong'
for i, x in enumerate(flags):
    if x: shutil.copy(frames[min(good, key=lambda g: abs(g - i))], frames[i])
print('frames', len(frames), 'repaired', sum(flags))
