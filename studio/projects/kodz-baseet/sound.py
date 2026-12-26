"""Builds the film's sound. Needs footage/vo.mp3 (narrator) and footage/client.mp3, writes assets/mix.wav. Times match T in 3d/film.js"""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, f'{here}/../../scripts')
from synth import *
N = int(23.6*SR); mus, fx, vo = (np.zeros((N, 2)) for _ in range(3))
nar, cli = load(f'{here}/footage/vo.mp3'), load(f'{here}/footage/client.mp3'); cli *= loud(nar)/loud(cli)
for src, a, b, t in ((nar, 0, 1.78, .1), (nar, 2.74, 3.8, 1.94), (nar, 5.4, 6.4, 3.3), (nar, 6.6, 7.35, 4.42), (nar, 8.2, 10.6, 14.2), (nar, 11.2, 13.75, 16.62), (nar, 14.55, 15.5, 19.25),
                     (cli, .02, 1.25, 5.3), (cli, 1.4, 2.35, 6.5), (cli, 2.64, 3.5, 7.68), (cli, 3.72, 4.5, 8.58), (cli, 4.72, 5.8, 9.38), (cli, 5.96, 6.85, 10.42), (cli, 7., 8.15, 11.18), (cli, 9.32, 10.35, 20.12), (cli, 10.76, 11.1, 21.3), (cli, 11.48, 12.6, 21.68)):
    put(vo, t, env(src[int(a*SR):int(b*SR)].copy(), .01, .06))
vo *= .16/loud(vo)
buzz = lambda t, d=.35: put(fx, t, env(filt(np.sign(np.sin(2*np.pi*155*T(d)))*(.6+.4*np.sin(2*np.pi*26*T(d))), 90, 900), .01, .04), .3)
chat = lambda t: (put(fx, t, wood(900), .4), put(fx, t+.05, ding(note(48), .5), .2))
# 0-3.1 the warning: a low alarm pulse, signs, two slams
for k in range(7): put(mus, .02+k*.28, env(saw(note(0 if k % 2 else 1), .2, 500), .004, .06), .55); put(mus, .02+k*.28, kick(.25, 50), .55)
put(mus, 0, boom(1.3, 42), .7); buzz(.15); buzz(1.0)
for k, t in enumerate((.28, .52, .8, 1.05)): put(fx, t, ding(note(36+k*3), .4), .3, (-1)**k*.5); put(fx, t, wood(700+k*130), .5, (-1)**k*.5)
put(fx, .96, whoosh(.3), .5); put(fx, 1.7, whoosh(.32, True, 200, 9000), .8)
put(mus, 1.98, boom(1, 46), .9); put(mus, 2.52, boom(1.3, 38), 1.2); put(fx, 2.52, metal(180, .5), .4)
for k in range(4): put(fx, 2.02+k*.05, whoosh(.3, True, 600, 5000), .2, (-1)**k*.7)
# 3.1-6.5 the clean design: light and tidy, then the wait
for k in range(9): put(mus, 3.15+k*.21, wood(note([24, 28, 31, 36][k % 4])*2), .3, .3*(-1)**k); k % 2 or put(mus, 3.15+k*.21, kick(.25, 58, .4), .4)
put(fx, 3.1, whoosh(.25), .5); put(fx, 3.4, wood(420), .8); put(fx, 3.62, wood(620), .7); put(fx, 3.82, wood(300), .9); put(fx, 3.75, whoosh(.35), .5); put(fx, 4.1, metal(420, .3), .4)
put(fx, 4.6, ding(note(43), .7), .3); put(fx, 4.7, whoosh(.65, True, 500, 9000), .8)
buzz(5.02, .2); chat(5.3); put(fx, 5.68, whoosh(.25), .5)
for t in (5.95, 6.1, 6.25, 6.4): put(mus, t, wood(1500), .25)
# 6.5-12.95 one request after another; every one adds a layer and the pitch climbs
hits = (7.02, 8.02, 8.95, 9.75, 10.72, 11.5); asks = (6.5, 7.72, 8.58, 9.38, 10.42, 11.18)
for i, t in enumerate(np.arange(7.02, 12.9, .24)):
    lv = sum(t >= h-.01 for h in hits); n = [0, 0, 3, 5][(i//4) % 4]+lv-1
    put(mus, t, kick(), .65); put(mus, t+.12, env(saw(note(n), .1, 380+130*lv), .004, .03), .5)
    if lv > 1: put(mus, t+.12, hat(), .3, .3)
    if lv > 2 and i % 2: put(mus, t, clap(), .45)
    if lv > 3: put(mus, t+.06, hat(), .22, -.3); put(mus, t, wood(note(n+24)*2), .25, .4)
    if lv > 4: put(mus, t, env(saw(note(n+24+[0, 7, 12, 7][i % 4]), .11, 2600), .004, .04), .2, -.3)
for k, t in enumerate(asks): chat(t); put(fx, t-.03, whoosh(.2), .3)
for t in hits[:3]: put(fx, t-.3, whoosh(.3, False, 300, 7000), .5)
put(mus, 7.02, boom(1.2, 38), 1.3); put(fx, 7.02, metal(150, .6), .7); put(fx, 8.02, metal(240, .4), .6); put(mus, 8.02, boom(.6, 52), .7); put(fx, 8.2, ding(note(50), .3), .3); put(fx, 8.3, ding(note(50), .3), .3)
put(mus, 8.95, boom(.9, 42), 1.); put(fx, 8.95, wood(260), .9); put(fx, 9.75, wood(500), .8); put(fx, 9.89, wood(640), .7, .4); put(fx, 10.02, whoosh(.2), .5, -.4); put(fx, 10.17, wood(340), .8, .4); put(fx, 10.26, wood(800), .6, -.4)
put(fx, 10.62, env(filt(noise(2.35), 300, 3800)*(.45+.55*rng.random(int(2.35*SR))**5), .12, .02), .28); put(fx, 10.6, whoosh(.4, True, 150, 3000), .8)
for k in range(12): put(fx, 11.45+k*.12, ding(note(48+[0, 4, 7, 12, 16, 19][k % 6]), .5), .13, (-1)**k*.6)
rise = T(.85); put(fx, 12.1, env(np.sin(2*np.pi*(180*rise+520*rise**2))*np.linspace(.1, 1, len(rise))**2, .01, .004), .3); put(fx, 12.1, whoosh(.85, True, 200, 11000), .9)
for k in range(10): put(fx, 12.1+.85*(k/10)**.7, wood(300+60*k), .4, (-1)**k*.5)
a, b = int(9.7*SR), int(12.93*SR); mus[a:b] *= np.linspace(1, 2.1, b-a)[:, None]; fx[a:b] *= np.linspace(1, 1.5, b-a)[:, None]
# 12.95 the bang, then slow air
put(mus, 12.95, boom(2.2, 32), 1.9); put(fx, 12.95, env(filt(noise(1.3), 200, 7000)*np.exp(-T(1.3)*4.5), .001, .2), 1.1); put(fx, 13.1, whoosh(1., False, 80, 1600), .8)
for k in range(12): put(fx, 13.1+k*.07, metal(rng.uniform(200, 900), .3), .13, rng.uniform(-.8, .8))
put(fx, 14.08, wood(220), .9); put(fx, 14.1, metal(120, .5), .4) # the lamp switches on
# 14.1-19.3 calm, things leave one by one
pad = lambda t, ns, d, g: [put(mus, t, env(saw(note(n+12), d, 650), .5, .8), g, (n % 5-2)/3) for n in ns]
pad(14.2, (0, 7, 12, 16), 2.7, .1); pad(16.7, (5, 9, 12, 17), 1.4, .1); pad(17.9, (0, 7, 16, 19), 2., .1)
for k, t in enumerate((14.75, 15.2, 15.65, 16.05)): put(fx, t, whoosh(.22, True, 600, 7000), .5, (-1)**k*.5); put(fx, t+.18, ding(note(43+[0, 4, 7, 12][k]), .7), .2)
put(fx, 16.45, whoosh(.35), .3); put(mus, 17.9, boom(1, 46), .7); put(mus, 18.4, boom(1.4, 40), .9); put(fx, 18.4, ding(note(48), 1.4), .2)
# 19.3-23.6 the answer
put(fx, 19.2, whoosh(.3), .5); buzz(19.75); chat(20.15)
for k, n in enumerate((36, 40, 43, 48, 52)): put(fx, 20.15+k*.06, ding(note(n), .9), .2, (-1)**k*.4)
put(fx, 20.16, env(filt(noise(.25), 800)*np.exp(-T(.25)*18), .001, .05), .8)
for i, t in enumerate(np.arange(20.2, 21.2, .24)): put(mus, t, kick(.3), .6); put(mus, t+.12, clap() if i % 2 else hat(), .3)
buzz(21.3); chat(21.65); f = T(.67); put(fx, 22.36, env(np.sin(2*np.pi*(1500*f-800*f**2))*np.linspace(.1, 1, len(f)), .02, .01), .22); put(fx, 22.4, whoosh(.65, False, 200, 9000), .8)
put(mus, 23.03, boom(.56, 34), 2.); put(fx, 23.03, metal(110, .5), .9)
master(vo, mus, fx, f'{here}/assets/mix.wav', .12)
