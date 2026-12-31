# python3 projects/portfolio/art/chrome.py : turns the word زئبق into liquid metal, in floating point so the reflections stay smooth.
import base64, subprocess, sys, tempfile
from pathlib import Path
import numpy as np
from PIL import Image
HERE = Path(__file__).parent; FONT = HERE.parents[2] / 'fonts/display/jomhuria-arabic-400-normal.woff2'; W, H, K = 760, 520, 3
with tempfile.TemporaryDirectory() as t:
    page, shot = Path(t, 'w.html'), Path(t, 'w.png')
    page.write_text(f'<meta charset="utf-8"><style>@font-face{{font-family:J;src:url(data:font/woff2;base64,{base64.b64encode(FONT.read_bytes()).decode()})}}body{{margin:0;background:#000;color:#fff;font:640px/1 J;direction:rtl}}p{{margin:0;position:absolute;right:30px;top:-62px;white-space:nowrap}}</style><p>زئبق')
    subprocess.run([sys.argv[1] if len(sys.argv) > 1 else '/opt/pw-browsers/chromium', '--headless', '--hide-scrollbars', '--no-sandbox', f'--force-device-scale-factor={K}', f'--window-size={W},{H}', '--virtual-time-budget=3000', f'--screenshot={shot}', page.as_uri()], check=True, capture_output=True)
    m = np.asarray(Image.open(shot).convert('L'), float)[:H * K, :W * K] / 255
h, w = m.shape; fy, fx = np.meshgrid(np.fft.fftfreq(h), np.fft.rfftfreq(w), indexing='ij')
blur = lambda a, s: np.fft.irfft2(np.fft.rfft2(a) * np.exp(-2 * (np.pi * s * K) ** 2 * (fx ** 2 + fy ** 2)), a.shape)
hill = sum(k * blur(m, s) for k, s in ((8, 2.2), (17, 6), (30, 13), (26, 24)))
wave = blur(np.random.default_rng(3).normal(size=m.shape), 26); wave /= wave.std()
gy, gx = np.gradient(hill * K * 1.5 + wave * 11 * K)
nz = 1 / np.sqrt(gx ** 2 + gy ** 2 + 1); up = 2 * nz * nz * gy + .16 * nz * nz * gx   # where the eye's ray goes after it bounces
stops = [(-1, '0A0730'), (-.62, '3A2BD6'), (-.36, 'A9B2FF'), (-.14, 'FFFFFF'), (-.04, 'E8EBFF'), (.03, '1A1460'), (.1, '0A0730'), (.2, '6F7DF0'), (.34, 'FFFFFF'), (.62, 'F4F5FF'), (.72, '5B49F0'), (.86, 'FFB999'), (1, 'FFFFFF')]
x = [a for a, _ in stops]; lin = [[(int(c[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4)] for _, c in stops]
rgb = np.stack([np.interp(np.clip(up, -1, 1), x, [c[i] for c in lin]) for i in range(3)], -1)
rgb *= (.55 + .45 * np.clip(blur(m, 3) * 1.6 - .5, 0, 1))[..., None]          # the rim turns away from the light
q = np.concatenate([rgb * m[..., None], m[..., None]], -1)
im = [Image.fromarray(q[..., i].astype('float32')).resize((W * 2, H * 2), Image.LANCZOS) for i in range(4)]
q = np.clip(np.stack([np.asarray(i) for i in im], -1), 0, 1); a = q[..., 3:]; col = np.where(a > .001, q[..., :3] / np.maximum(a, .001), 0) ** (1 / 2.2)
Image.fromarray((np.concatenate([np.clip(col, 0, 1), a], -1) * 255 + .5).astype('uint8'), 'RGBA').save(HERE / 'zebag-word.webp', quality=92, method=5)
