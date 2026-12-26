"""Builds the film's sound. Needs footage/vo.mp3, vo2.mp3 and vo3.mp3, writes assets/mix.wav"""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, f'{here}/../../scripts')
from synth import *
N = int(36.25*SR); mus, fx, vo = (np.zeros((N, 2)) for _ in range(3))
one, two = load(f'{here}/footage/vo.mp3'), load(f'{here}/footage/vo2.mp3'); two *= loud(one)/loud(two)
new = load(f'{here}/footage/vo3.mp3'); new *= loud(one)/loud(new)
for src, a, b, t in ((new, 0, 1.95, .1), (new, 2.95, 4.45, 2.25), (new, 5.3, 6.4, 4.05), (new, 7.15, 10.35, 5.9), (new, 11.05, 11.7, 9.2), (two, 0, .95, 8.6), (two, 1.8, 3.1, 9.65), (two, 4.25, 6.1, 11.55), (one, 9.7, 11.8, 14.), (one, 12.3, 13.1, 16.9),
                     (one, 13.75, 16.2, 18.), (one, 16.75, 19.6, 21.), (one, 20., 22.6, 24.7), (one, 22.9, 24.3, 28.), (one, 24.75, 25.65, 29.8), (one, 25.75, 26.5, 30.95)):
    put(vo, t if src is new else t+1.75, env(src[int(a*SR):int(b*SR)].copy(), .01, .06))
vo *= .16/loud(vo)
beat = lambda a, b, n, full: [(put(mus, t, kick(), .8), full and i % 2 and put(mus, t, clap(), .45), [put(mus, t+h*.125, hat(), .2, .25) for h in range(4)], [put(mus, t+h*.125, env(saw(note(n[(i//4) % len(n)]), .11, 480), .004, .03), .42) for h in (1, 2, 3)]) for i, t in enumerate(np.arange(a, b-.05, .5))]
# 0-5.3 the two results: the plain one is dry, the directed one is huge
put(mus, 0, boom(1.4, 44), .5); beat(0, 2, [0], False); put(fx, 1.38, ding(note(48), .8), .3); put(fx, 2.1, whoosh(.6), .7)
for k in range(5): put(mus, 2.6+k*.25, wood(note(24+[0, 4, 7, 4, 0][k])*2), .3)
put(fx, 3.62, whoosh(.6, True, 200, 9000), .9); put(mus, 4.08, boom(1.5, 38), 1.1)
put(fx, 4.12, env(filt(noise(1.2), 3200)*(.5+.5*rng.random(int(1.2*SR))**6), .03, .3), .3)
# 5.3-10 the chat
put(fx, 5.25, whoosh(.45, False), .5); put(fx, 5.6, ding(note(43), .8), .15)
for t in (7.95, 8.05, 8.19, 8.28, 8.55, 8.64, 8.73, *np.arange(8.85, 9.1, .06)): put(fx, t, wood(rng.uniform(1500, 2300)), .32)
put(fx, 9.3, wood(900), .5); put(fx, 9.42, whoosh(.3), .5); put(fx, 9.62, ding(note(48), .6), .22)
main = (vo, mus, fx); mus, fx = np.zeros((N, 2)), np.zeros((N, 2)) # what follows is written in its own time and moved 1.75 s later
# 8.3-13.9 polite music for a polite ad, which stops when the empty name shows
for k in range(12):
    t = 8.35+k*.25; put(mus, t, wood(note([24, 28, 31, 28][k % 4])*2), .28, .3*(-1)**k)
    if k % 2 == 0: put(mus, t, kick(.25, 60, .4), .3)
put(fx, 9.6, whoosh(.7, False), .5); put(fx, 11.15, whoosh(.65), .7); put(mus, 11.5, boom(1.2, 40), .5)
put(fx, 11.9, marker(.45), .9); put(fx, 12.95, metal(260, .4), .5); put(fx, 13.05, marker(.4), .9)
# 13.9-17.9 notes land one by one
drone = filt(sum(np.sin(2*np.pi*f*T(4)) for f in (36.7, 55, 73.4))/2+saw(36.7, 4, 260)*.9, 28, 700)
put(mus, 13.9, env(drone*np.linspace(.4, 1, len(drone)), .3, .1), .5)
for k in range(4): put(fx, 14+k*.5, ding(note(36+3*k), .5), .3); put(mus, 14+k*.5, kick(.4, 44), .7)
put(fx, 16.2, whoosh(.6, True, 200, 8000), .8); put(mus, 16.82, boom(1.3, 40), .9)
# 17.9-27.9 three answers
beat(17.9, 20.8, [0, 8], True); put(fx, 17.75, whoosh(.4), .6)
for t in (18.4, 19., 19.55, 20.15): put(fx, t, metal(rng.uniform(300, 800), .25), .3)
for k in range(9): put(fx, 20.85+.95*np.sqrt((k+1)/9)-.05, wood(700+90*k), .5)
put(fx, 20.85, whoosh(.95, True, 300, 9000), .8); put(mus, 21.8, boom(1.4, 38), 1.2)
for k in range(3): put(fx, 22.5+k*.5, wood(1900), .5); put(mus, 22.5+k*.5, kick(.4, 46), .5)
for k in range(8): put(fx, 24.6+k*.05, wood(rng.uniform(500, 1600)), .5, rng.uniform(-.6, .6))
put(fx, 24.3, whoosh(.35), .5); put(fx, 25., whoosh(.45), .9); put(mus, 25.4, boom(1.3, 40), 1.); beat(25.9, 27.8, [3], True)
# 27.9-34.5 check yours
put(fx, 27.75, whoosh(.35), .5)
for k, t in enumerate((28.75, 29.15)): put(fx, t, ding(note(43+4*k), .7), .32); put(mus, t, kick(.4, 46), .6)
put(fx, 29.75, env(saw(note(12), .4, 900), .005, .1), .5); put(mus, 29.75, kick(.5, 40), .8)
put(fx, 30.5, whoosh(.5, True, 200, 8000), .7); put(mus, 30.95, boom(3.2, 36), 1.)
for n in (0, 7, 12, 15, 19): put(mus, 31, env(saw(note(n+12), 3.4, 900), .5, 1.6), .09, (n % 5-2)/3)
put(fx, 31.5, ding(note(48), 1.8), .15)
k = int(1.75*SR)
for bus, src in ((main[1], mus), (main[2], fx)): bus[k:] += src[:-k]
master(*main, f'{here}/assets/mix.wav')
