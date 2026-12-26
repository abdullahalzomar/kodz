"""Builds the film's sound from scratch: voice placement, music and effects. Writes assets/mix.wav"""
import numpy as np, subprocess, wave, os
SR = 48000; D = 60; N = SR*D; rng = np.random.default_rng(4)
here = os.path.dirname(os.path.abspath(__file__))
mus = np.zeros((N, 2)); fx = np.zeros((N, 2)); vo = np.zeros((N, 2))
T = lambda d: np.arange(int(d*SR))/SR
def put(bus, t, x, g=1., pan=0.):
    i = int(t*SR); x = x[:max(0, N-i)]
    if x.ndim == 1: x = np.stack([x*np.sqrt((1-pan)/2)*1.414, x*np.sqrt((1+pan)/2)*1.414], 1)
    bus[i:i+len(x)] += x*g
def filt(x, lo=None, hi=None):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1/SR); g = np.ones_like(f)
    if lo: g *= 1/np.sqrt(1+(lo/np.maximum(f, 1))**6)
    if hi: g *= 1/np.sqrt(1+(f/hi)**6)
    return np.fft.irfft(X*g, len(x))
noise = lambda d: rng.standard_normal(int(d*SR))
def env(x, a=.004, r=.05):
    n = len(x); e = np.ones(n); A, R = int(a*SR), int(r*SR); e[:A] = np.linspace(0, 1, A); e[-R:] *= np.linspace(1, 0, R)**2; return x*e
def kick(d=.42, f=48, c=1.): t = T(d); return np.tanh(1.8*np.sin(2*np.pi*(f*t+c*22*(1-np.exp(-t*32))/3.2))*np.exp(-t*9))
def boom(d=2.6, f=36): t = T(d); return env(np.tanh(2.2*np.sin(2*np.pi*(f*t+12*(1-np.exp(-t*9))))*np.exp(-t*1.9))+filt(noise(d), None, 240)*np.exp(-t*5)*2.2)
def clap(): t = T(.2); return filt(noise(.2), 900, 7000)*np.exp(-t*26)*.7
def hat(d=.05): t = T(d); return filt(noise(d), 7000)*np.exp(-t*70)*.6
def wood(f): t = T(.12); return (np.sin(2*np.pi*f*t)+.5*np.sin(2*np.pi*f*2.76*t))*np.exp(-t*48)
def whoosh(d, up=True, lo=300, hi=6000):
    n = noise(d); t = np.linspace(0, 1, len(n)); a = filt(n, lo, hi*.35); b = filt(n, hi*.3, hi); m = t if up else 1-t
    return (a*(1-m)+b*m)*np.sin(np.pi*t**(1.8 if up else .6))**2*.8
def ding(f, d=1.6): t = T(d); return env(sum(a*np.sin(2*np.pi*f*k*t)*np.exp(-t*(2.5+k)) for k, a in ((1, 1), (2.76, .35), (5.4, .15))))
def metal(f, d=.35): t = T(d); return env(sum(np.sin(2*np.pi*f*k*t+k)*np.exp(-t*(9+3*k)) for k in (1, 1.51, 2.32, 3.17, 4.6))/3+filt(noise(d), 2500)*np.exp(-t*80)*.6)
def marker(d): t = T(d); n = filt(noise(d), 1400, 5200); return env(n*(.35+.65*np.abs(np.sin(2*np.pi*3.1*t+np.sin(9*t))))*.32, .03, .08)
def saw(f, d, cut): t = T(d); return filt(sum(2*((f*k*t) % 1)-1 for k in (1, 1.004, .5))/3, None, cut)
note = lambda n: 55*2**(n/12)
def rev(bus, amt, d=1.8):
    ir = noise(d)*np.exp(-T(d)*4.2); ir = filt(ir, 250, 5200); m = bus.mean(1); L = N+len(ir)
    for c in (0, 1):
        k = np.roll(ir, c*331); w = np.fft.irfft(np.fft.rfft(m, L)*np.fft.rfft(k, L), L)[:N]; bus[:, c] += w*amt/np.sqrt((ir**2).sum())

# voice: src in, src out, place in film
load = lambda f: np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{here}/footage/{f}', '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'], capture_output=True, check=True).stdout, np.float32)
raw = load('vo.mp3'); words = load('words.mp3')
for a, b, t in ((0, 2.1, .3), (2.48, 4.45, 3.1), (5.66, 7.85, 6.6), (8.62, 11.6, 10.6), (12.15, 14.2, 19.), (14.94, 17.7, 23.), (18.17, 20.2, 33.7), (20.86, 23.25, 37.7), (23.7, 25.6, 51.5), (25.99, 28.36, 55.5)):
    put(vo, t, env(raw[int(a*SR):int(b*SR)].astype(float), .01, .06))
loud = lambda x: np.sqrt((x[np.abs(x) > .02]**2).mean())
# the three big words, each on its hit and a touch louder than the narration
for a, b, t in ((.06, .74, 27.53), (1.79, 2.56, 28.5), (3.47, 4.2, 29.5)):
    w = words[int(a*SR):int(b*SR)].astype(float); put(vo, t, env(w*loud(raw)/loud(w)*1.2, .008, .08))
vo *= .5/np.sqrt((vo[np.abs(vo).max(1) > .02]**2).mean())*.32

# 0–6 promise
put(fx, 0, whoosh(.5, False), .5); put(mus, .42, boom(2.4, 40), .55)
for k in range(5): put(fx, 3+k*.5, wood(1500 if k % 2 else 1900), .28, (-1)**k*.3)
put(fx, 3.5, whoosh(2.4, True, 200, 4000), .4)
# 6–18.5 whiteboard, a wooden pulse
for a, b in ((6.1, 9.6), (10.1, 12.1), (12.9, 13.4), (13.5, 14.), (14.1, 14.6), (16., 17.5)): put(fx, a, marker(b-a), .55, .1)
for k in range(48):
    t = 6+k*.25; p = [0, None, 7, None, 3, 7, None, 10][k % 8]
    if p is not None and t < 17.8: put(mus, t, wood(note(p+36)), .22, .35*np.sin(k))
    if k % 4 == 0 and 8 <= t < 17.8: put(mus, t, kick(.25, 60, .4), .3)
for k in range(12): put(mus, 8+k*.8, env(ding(note([24, 31, 27, 34][k//3 % 4]), 1.2)), .07, .3) if 8+k*.8 < 17.4 else None
put(fx, 12.2, whoosh(.6, True, 500, 7000), .35)
for k, t in enumerate((13.3, 13.9, 14.5)): put(fx, t, ding(note(36+[0, 4, 7][k]), .7), .22)
put(fx, 17.9, metal(900, .12), .9); put(fx, 17.9, clap(), .9)
# 18.5–31 motion, 120 bpm
t0 = 18.5; prog = [0, 0, 8, 3, 5, 5]
for b in range(25):
    t = t0+b*.5
    if t >= 30.9: break
    put(mus, t, kick(), .85)
    if b % 2: put(mus, t, clap(), .5)
    for h in range(4): put(mus, t+h*.125, hat(.04 if h != 2 else .09), .3 if h == 2 else .16, .25)
    root = prog[(b//4) % 6]
    for h in (1, 2, 3): put(mus, t+h*.125, env(saw(note(root), .11, 420+b*26), .004, .03), .42)
    if t >= 22.5:
        for h, n in enumerate((0, 7, 12, 15)): put(mus, t+h*.125, env(saw(note(root+24+n), .1, 1500+b*90), .003, .06), .1, (-1)**h*.6)
put(fx, 18.2, whoosh(.45), .7); put(mus, 18.5, boom(1.6, 44), .5)
for k in range(7): put(fx, 22.6+k*.12, wood(700+k*130), .25, -.6+k*.2)
put(fx, 26.9, whoosh(.65), .8)
for t in (27.5, 28.5, 29.5): put(mus, t, boom(.9, 42), .75); put(fx, t+.55, whoosh(.45), .55)
put(fx, 30.35, whoosh(.65, True, 200, 8000), .9)
# 31–33 near silence
put(fx, 31., env(np.sin(2*np.pi*52*T(2.4))*.5, .4, .8), .2)
# 33–51 three dimensions
t = T(14.6); s = t/14.6
drone = filt(sum(np.sin(2*np.pi*f*t+3*np.sin(2*np.pi*.11*t*k)) for k, f in enumerate((36.7, 55, 73.4, 110.2), 1))/2+saw(36.7, 14.6, 260)*.9, 28, 700)
put(mus, 33, env(drone*(.12+.88*s**1.3), .8, .05), .5)
put(fx, 34.2, whoosh(2.2, True, 120, 2600), .6); put(fx, 35.9, whoosh(1.1, True, 200, 9000), .9)
put(mus, 37, boom(2.8), .8)
lands = [44, 49, 52, 54, 58, 59, 63, 66, 68, 72, 73, 76, 80, 82, 84, 90, 94, 96, 99, 102, 104, 107, 109]
for k, f in enumerate(lands): put(fx, 37+f/30, metal(rng.uniform(260, 900), rng.uniform(.2, .5)), .34, rng.uniform(-.7, .7))
for f in (102, 107): put(mus, 37+f/30, kick(.5, 42), .8)
put(fx, 40.7, whoosh(1.9, True, 900, 11000), .45)
for f in np.linspace(37.5, 43, 23): put(mus, f, kick(.3, 40, .5), .25+.25*(f-37)/6)
put(mus, 43, boom(1.4, 40), .7)
drip = lambda: env(np.sin(2*np.pi*(900*T(.09)+2600*T(.09)**2*3))*np.exp(-T(.09)*30), .002, .02)
for a, p in ((43.15, -.4), (43.55, .3), (43.95, 0)): put(fx, a, drip(), .5, p)
put(mus, 44.33, boom(1.2, 44), .6); put(fx, 44.35, env(filt(noise(1.3), 3200)*(.5+.5*rng.random(int(1.3*SR))**6), .05, .3), .32); put(fx, 44.35, env(ding(1480, 1.2)*.5+ding(2230, 1.2)*.3), .1)
put(mus, 45.67, boom(1.2, 48), .6)
t = T(1.4); rpm = 24+38*(t/1.4)**2; ph = np.cumsum(rpm)/SR
put(fx, 45.67, env(filt(np.tanh(3*np.sin(2*np.pi*ph)+1.6*np.sin(4*np.pi*ph+.6)+noise(1.4)*.25), 35, 900), .05, .06), .5)
put(fx, 47.05, whoosh(2.4, True, 150, 5000), .55)
put(mus, 49.4, boom(3.4, 34), 1.15); t = T(2.4); ph = np.cumsum(30+46*np.exp(-t*2.2))/SR
put(fx, 49.4, env(filt(np.tanh(3.2*np.sin(2*np.pi*ph)+1.8*np.sin(4*np.pi*ph)+noise(2.4)*.3), 32, 1100)*np.exp(-t*1.1), .02, .7), .6)
# 51–60 payoff
for k, a in enumerate((51.6, 52.4, 53.2)): put(mus, a, ding(note(36+[0, 7, 12][k]), 2.4), .3); put(mus, a, kick(.5, 44), .7)
for n in (0, 7, 12, 15, 19): put(mus, 53.2, env(saw(note(n+12), 6.6, 900), 1.2, 2.6), .07, (n % 5-2)/3)
put(fx, 54.8, whoosh(.5), .5); put(mus, 57.4, boom(2.5, 40), .55); put(fx, 57.4, ding(note(48), 1.8), .12)

rev(mus, .16); rev(fx, .3)
key = np.convolve(np.abs(vo).max(1), np.ones(2400)/2400, 'same'); g = 1/(1+9*np.clip(key, 0, .12))
for c in (0, 1): mus[:, c] *= np.minimum(g, 1); fx[:, c] *= np.sqrt(g)
for t in (27.53, 28.5, 29.5): # the beat makes room for each word
    i = int((t-.02)*SR); n = int(.72*SR); d = np.interp(np.arange(n)/SR, [0, .03, .55, .72], [1, .5, .5, 1])[:, None]; mus[i:i+n] *= d
mix = vo*1.25+mus*.36+fx*.42; mix[-int(.8*SR):] *= np.linspace(1, 0, int(.8*SR))[:, None]
mix = np.tanh(mix*1.05)/1.05; mix *= .89/max(.89, np.abs(mix).max())
w = wave.open('/tmp/kodz_mix.wav', 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix*32767).astype('<i2').tobytes()); w.close()
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/kodz_mix.wav', '-af', 'loudnorm=I=-14:TP=-1.5:LRA=14', '-ar', '48000', f'{here}/assets/mix.wav'], check=True); os.remove('/tmp/kodz_mix.wav')
for n, b in (('vo', vo*1.25), ('mus', mus*.36), ('fx', fx*.42)): print(n, [round(20*np.log10(np.sqrt((b[i*SR*5:(i+1)*SR*5]**2).mean())+1e-6)) for i in range(12)])
