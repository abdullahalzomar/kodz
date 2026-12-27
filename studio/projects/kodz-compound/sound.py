"""Builds the film's sound. Needs footage/vo.mp3 and footage/name.mp3 (the closing line), writes assets/mix.wav. Times match CAPS and K in 3d/film.js"""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, f'{here}/../../scripts')
from synth import *
N = 30*SR; mus, fx, vo = (np.zeros((N, 2)) for _ in range(3)); nar = load(f'{here}/footage/vo.mp3')
for a, b, t in ((0, 3.3, .35), (3.7, 6.85, 4.2), (6.97, 10.36, 7.9), (10.36, 12.34, 11.8), (12.35, 15.36, 14.4), (15.42, 18.3, 18.), (18.8, 22.5, 21.8), ): put(vo, t, env(nar[int(a*SR):int(b*SR)].copy(), .012, .05))
end = load(f'{here}/footage/name.mp3'); end *= loud(nar)/loud(end)
for a, b, t in ((0, 2.35, 26.), (2.38, 3.52, 28.13)): put(vo, t, env(end[int(a*SR):int(b*SR)].copy(), .012, .05))
vo *= .16/loud(vo)
B = 60/96; swell = lambda x, a, r: env(x, a, r)
def pluck(n, d=.9): t = T(d); f = note(n); return env(sum(np.sin(2*np.pi*f*k*t)*np.exp(-t*(4+2.4*k))/k for k in (1, 2, 3, 4)), .003, .1)
# chords, one bar each: warm by day, softer at night
CH = [(0, 16, 19, 23), (9, 16, 19, 24), (5, 12, 21, 24), (7, 14, 19, 23)]; bar = 4*B
for i, t in enumerate(np.arange(0, 30, bar)):
    c = CH[i % 4]; late = t > 20.5; d = min(bar+.7, 30-t)
    for n in c: put(mus, t, swell(saw(note(n+12), d, 520 if late else 900), .35, .7), .13, (n % 5-2)/3)
    put(mus, t, swell(np.sin(2*np.pi*note(c[0])*T(min(bar, 30-t))), .02, .3), .55)
    for k in range(8):
        q = t+k*B/2
        if q < 29.4 and (not late or k % 2 == 0): put(mus, q, pluck(c[[0, 2, 1, 3, 2, 1, 3, 2][k]]+24), .26 if k % 4 else .34, .5*(-1)**k)
for i, t in enumerate(np.arange(3.75, 21.2, B)):
    put(mus, t, kick(.35, 50, .7), .62); put(mus, t+B/2, hat(), .3, .3); i % 2 and put(mus, t, clap(), .22); put(mus, t+B*.75, hat(.03), .14, -.3)
# 0-3.6 the model grows: hundreds of small wooden parts click into place, from the middle outwards
for k in range(110): t = .3+3.1*rng.random()**1.25; put(fx, t, wood(rng.uniform(420, 1700)), rng.uniform(.12, .34), rng.uniform(-.8, .8))
for k, t in enumerate((.45, .8, 1.15, 1.5, 1.9, 2.3)): put(fx, t, ding(note(36+[0, 4, 7, 11, 12, 16][k]), .8), .16, (-1)**k*.4)
put(mus, 0, boom(1.4, 44), .6); put(fx, 0, whoosh(1.1, True, 200, 5000), .4)
# the drone's own hum follows the flight
f = T(26); g = 1+.05*np.sin(2*np.pi*.23*f)+.03*np.sin(2*np.pi*.61*f); hum = filt(sum(np.sin(2*np.pi*np.cumsum(172*k*g)/SR+k)/k for k in (1, 2, 3.02, 4.01)), 150, 1500); put(fx, 1.2, env(hum, 1.5, 1.5), .035, .2)
# every caption: a soft tick and air; every flight between places: a gentle whoosh
for t in (.55, 4.4, 8., 11.95, 14.5, 16.05, 18.1, 22.3): put(fx, t, wood(1250), .3); put(fx, t+.04, ding(note(43), .6), .13)
for t in (3.35, 7.3, 11.1, 13.9, 17.3, 21.): put(fx, t, whoosh(.8, True, 150, 2600), .5); put(fx, t+.55, whoosh(.6, False, 150, 2000), .3)
air = lambda a, b, x, g, p=0.: put(fx, a, env(x(b-a), .5, .5), g, p)
put(fx, 4.75, env(saw(note(8), .55, 700), .05, .1), .14); put(fx, 5.3, env(filt(noise(1.6), 80, 420), .4, .8), .3) # the barrier and the car
for a, b in ((.8, 11), (14.2, 20.6)): # birds
    for t in np.arange(a, b, .9): 
        for k in range(rng.integers(2, 5)): d = .07; x = T(d); f0 = rng.uniform(2600, 4200); put(fx, t+rng.uniform(0, .5)+k*.11, env(np.sin(2*np.pi*(f0*x+rng.uniform(-6000, 6000)*x**2)), .01, .03), .035, rng.uniform(-.8, .8))
air(11.4, 14.4, lambda d: filt(noise(d), 500, 3500)*(.6+.4*np.sin(2*np.pi*.8*T(d))), .09); air(18, 21, lambda d: filt(noise(d), 1200, 6000), .07)
for t in np.arange(11.9, 14, .23): put(fx, t, wood(rng.uniform(500, 900)), .12, rng.uniform(-.6, .6))
for t in np.arange(14.5, 17.4, 60/57): put(fx, t, wood(330), .4, .4); put(fx, t+.52, wood(290), .32, .4)
# 21-30 evening: lights come on one after another, crickets, then the name
for k in range(14): put(fx, 21.15+k*.085, ding(note(43+[0, 4, 7, 11, 14][k % 5]), .7), .1, (-1)**k*.6)
cr = lambda d: np.sin(2*np.pi*4300*T(d))*(np.sin(2*np.pi*21*T(d)) > .2)*(np.sin(2*np.pi*1.3*T(d)) > -.1); air(21.8, 29.6, lambda d: filt(cr(d), 3500, 6000), .022, -.5); air(22.3, 29.6, lambda d: filt(np.roll(cr(d), 9000), 3500, 6000), .016, .6)
put(fx, 25.3, whoosh(.6, True, 200, 7000), .5); put(mus, 25.95, boom(1.8, 40), .9); put(fx, 26, metal(520, .7), .14)
for k, n in enumerate((36, 40, 43, 47, 52)): put(fx, 26.+k*.07, ding(note(n), 1.6), .16, (-1)**k*.4)
put(fx, 27.85, wood(500), .7); put(fx, 27.9, ding(note(48), 1.4), .28)
master(vo, mus, fx, f'{here}/assets/mix.wav', 1.1)
