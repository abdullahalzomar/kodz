"""Sound building blocks: drums, whooshes, metal, reverb, voice loading and the final mix."""
import numpy as np, subprocess
SR = 48000; rng = np.random.default_rng(4)
T = lambda d: np.arange(int(d*SR))/SR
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
    ir = filt(noise(d)*np.exp(-T(d)*4.2), 250, 5200); m = bus.mean(1); N = len(m); L = N+len(ir)
    for c in (0, 1): bus[:, c] += np.fft.irfft(np.fft.rfft(m, L)*np.fft.rfft(np.roll(ir, c*331), L), L)[:N]*amt/np.sqrt((ir**2).sum())
def put(bus, t, x, g=1., pan=0.):
    i = int(t*SR); x = x[:max(0, len(bus)-i)]
    if x.ndim == 1: x = np.stack([x*np.sqrt((1-pan)/2)*1.414, x*np.sqrt((1+pan)/2)*1.414], 1)
    bus[i:i+len(x)] += x*g
def load(f): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'], capture_output=True, check=True).stdout, np.float32).astype(float)
def loud(x): return np.sqrt((x[np.abs(x) > .02]**2).mean())
def master(vo, mus, fx, out, tail=.6):
    """Music and effects step back under the voice, then the mix is brought to -14 LUFS."""
    rev(mus, .16); rev(fx, .3)
    g = 1/(1+9*np.clip(np.convolve(np.abs(vo).max(1), np.ones(2400)/2400, 'same'), 0, .12))[:, None]
    mix = vo*1.25+mus*g*.36+fx*np.sqrt(g)*.42; n = int(tail*SR); mix[-n:] *= np.linspace(1, 0, n)[:, None]
    mix = np.tanh(mix*1.05)/1.05; mix *= .89/max(.89, np.abs(mix).max())
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-af', 'loudnorm=I=-14:TP=-1.5:LRA=14', '-ar', str(SR), out], input=mix.astype('<f4').tobytes(), check=True)
