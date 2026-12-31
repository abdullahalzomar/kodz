import numpy as np,soundfile as sf
from scipy.signal import butter,sosfilt,fftconvolve
SR=48000;rng=np.random.default_rng(4);N=0;mus=fx=vo=None
def start(D):
    global N,mus,fx,vo
    N=int(SR*D);mus=np.zeros((N,2));fx=np.zeros((N,2));vo=np.zeros((N,2));return mus,fx,vo
f=lambda x,c,b,o=2:sosfilt(butter(o,c,b,fs=SR,output='sos'),x)
def put(b,t,x,g=1,p=0):
    i=int(t*SR)
    if i<0:x=x[-i:];i=0
    x=x[:max(0,N-i)];b[i:i+len(x),0]+=x*g*np.sqrt((1-p)/2)*1.41;b[i:i+len(x),1]+=x*g*np.sqrt((1+p)/2)*1.41
T=lambda d:np.arange(int(d*SR))/SR
hz=lambda m:440*2**((m-69)/12)
def kick():t=T(.35);return np.sin(2*np.pi*(46*t+9*(1-np.exp(-t*30))))*np.exp(-t*11)
def hat(d=.05):t=T(d*3);return f(rng.standard_normal(len(t)),8000,'high')*np.exp(-t/d*1.6)*.3
def clap():t=T(.2);return f(rng.standard_normal(len(t)),[1100,5200],'band')*np.exp(-t*22)*.8
def dum():t=T(.5);return (np.sin(2*np.pi*(78*t+5*(1-np.exp(-t*24))))*np.exp(-t*8)+f(rng.standard_normal(len(t)),900,'low')*np.exp(-t*60)*.5)
def tak():t=T(.12);return f(rng.standard_normal(len(t)),[1800,4200],'band')*np.exp(-t*45)*.9
def pluck(m,d=.6):
    t=T(d);h=hz(m);return sum(np.sin(2*np.pi*h*k*t*(1+.0002*k*k))*np.exp(-t*(4+k*2.6))/k for k in range(1,9))*.4
def bell(m,d=1.4):t=T(d);h=hz(m);return (np.sin(2*np.pi*h*t)*np.exp(-t*3.2)+.35*np.sin(2*np.pi*h*2.76*t)*np.exp(-t*7)+.2*np.sin(2*np.pi*h*2*t)*np.exp(-t*4))*.4
def bass(m,d):t=T(d);h=hz(m);x=sum(np.sin(2*np.pi*h*k*t)/k for k in range(1,14));return f(x,420,'low')*np.minimum(1,t*200)*np.minimum(1,(d-t)*60)*.55
def pad(ms,d):
    t=T(d);x=sum(sum(np.sin(2*np.pi*hz(m)*(1+q)*k*t+k*m)/k**1.5 for k in range(1,6)) for m in ms for q in(-.003,.003));return f(x,1500,'low')*np.minimum(1,t*4)*np.minimum(1,(d-t)*4)*.06
def wh(d,a=300,b=3000,pk=.5):
    t=T(d);x=rng.standard_normal(len(t));u=t/d;e=np.where(u<pk,(u/pk)**2,((1-u)/(1-pk))**1.6);lo=f(x,a*2,'low');hi=f(x,[a,b],'band');return (lo*.4+hi*(.4+u*.5))*e


B=.5
def vib(t,h,q=0,dep=.004):return 2*np.pi*np.cumsum(h*(1+q)*(1+dep*np.sin(2*np.pi*5.3*t)*np.minimum(1,t*2)))/SR
def brass(m,d,br=1.):
    t=T(d+.25);h=hz(m);at=np.minimum(1,t/.045);rl=np.clip((d+.2-t)/.22,0,1);e=at*rl*(.82+.18*np.exp(-t*5));op=(.5+.9*np.exp(-t*3.5))*br*at;x=0
    for q in(-.0035,.0,.004):
        ph=vib(t,h,q)+m*q*900
        for k in range(1,min(18,int(9000/h))):x=x+np.sin(k*ph)/k**.75*np.exp(-(k-1)*.24/(op+.05))
    return x*e*.13
def strs(m,d,g=1.,sh=False):
    t=T(d+(.06 if sh else .3));h=hz(m);e=np.minimum(1,t/(.012 if sh else .14))*np.clip((t[-1]-t)/(.05 if sh else .3),0,1)*(np.exp(-t*7) if sh else 1);x=0
    for q in(-.005,-.0018,.002,.0055):
        ph=vib(t,h,q,.0 if sh else .003)+m*q*700
        for k in range(1,min(16,int(8000/h))):x=x+np.sin(k*ph)/k**1.15
    return f(x*e,[140,5200],'band')*.09*g
def choir(m,d):
    t=T(d+.4);h=hz(m);x=0
    for q in(-.006,0,.005):
        ph=vib(t,h,q,.006)+q*999
        for k in range(1,min(22,int(4500/h))):fr=k*h;x=x+np.sin(k*ph)/k*(np.exp(-((fr-700)/190)**2)+.7*np.exp(-((fr-1150)/220)**2)+.25*np.exp(-((fr-2700)/400)**2)+.12)
    return x*np.minimum(1,t/.3)*np.clip((t[-1]-t)/.5,0,1)*.12
def timp(m=38,g=1.):t=T(1.1);h=hz(m);return g*(np.sin(2*np.pi*(h*t+1.2*(1-np.exp(-t*28))))*np.exp(-t*4)+.45*np.sin(2*np.pi*h*1.5*t)*np.exp(-t*6)+.4*f(rng.standard_normal(len(t)),700,'low')*np.exp(-t*50))
def big():t=T(1.6);return np.sin(2*np.pi*(40*t+6*(1-np.exp(-t*20))))*np.exp(-t*3.4)+f(rng.standard_normal(len(t)),1600,'low')*np.exp(-t*16)*.8
def cym(d=2.4):t=T(d);return f(rng.standard_normal(len(t)),4200,'high')*np.exp(-t*2.1)*.32
def swell(d):t=T(d);return f(rng.standard_normal(len(t)),3000,'high')*(t/d)**3*.3
def snr(g=1.):t=T(.16);return g*(f(rng.standard_normal(len(t)),[900,7500],'band')*np.exp(-t*26)*.7+np.sin(2*np.pi*190*t)*np.exp(-t*34)*.35)
def piano(m,d=1.6):t=T(d);h=hz(m);return sum(np.sin(2*np.pi*h*k*t*(1+.0003*k*k))*np.exp(-t*(1.8+k*1.1))/k**1.2 for k in range(1,9))*np.minimum(1,t*300)*.3
def pop(m,g=.4):
    t=T(.09);return np.sin(2*np.pi*np.cumsum(hz(m)*(1+.8*np.exp(-t*70)))/SR)*np.exp(-t*45)*g

def nz(d,lo,hi,dec,g=1):t=T(d);return f(rng.standard_normal(len(t)),[lo,hi],'band')*np.exp(-t*dec)*g
def riser(d,a=300,b=6000):t=T(d);u=t/d;return f(rng.standard_normal(len(t)),[a,b],'band')*u**2.5*.6
def sub(d=1.2,h=42,dec=3):t=T(d);return np.sin(2*np.pi*(h*t+7*(1-np.exp(-t*18))))*np.exp(-t*dec)
def voice(path,cuts,g=1.):
    x,_=sf.read(path);x=x/np.abs(x).max()*.9
    for a,b,at in cuts:
        y=x[max(0,int((a-.05)*SR)):int((b+.12)*SR)].copy();y*=.2/np.sqrt((y**2).mean());y=np.tanh(y*1.1)/1.1;n=int(.03*SR);y[:n]*=np.linspace(0,1,n);y[-n*2:]*=np.linspace(1,0,n*2);put(vo,at-.05,y,g)
def finish(name,ml=.32,fl=.42,duck=.5,rev=.16,tail=.5,vg=.62):
    ir=rng.standard_normal((int(1.4*SR),2))*np.exp(-T(1.4)*4.6)[:,None];ir/=np.sqrt((ir**2).sum(0))
    rv=lambda x,g:x+g*np.stack([fftconvolve(x[:,c],ir[:,c])[:N] for c in(0,1)],1)
    e=np.abs(vo).max(1);w=int(.12*SR);e=np.convolve(e,np.ones(w)/w,'same');e=np.clip(e/.08,0,1);w=int(.18*SR);e=np.convolve(e,np.ones(w)/w,'same')
    m=rv(mus,rev);r=np.sqrt((m**2).mean())+1e-9;m*=.11/r*ml/.32;x=m*(1-duck*e)[:,None]+rv(fx,.18)*fl*(1-.55*e)[:,None]+vo*vg
    x=np.tanh(x*1.1);n=int(tail*SR);x[-n:]*=np.linspace(1,0,n)[:,None]**1.3;x[:400]*=np.linspace(0,1,400)[:,None];sf.write(f'raw_{name}.wav',x/np.abs(x).max()*.9,SR)
    import subprocess as s;s.run(['ffmpeg','-v','error','-y','-i',f'raw_{name}.wav','-af','loudnorm=I=-14.5:TP=-2:LRA=11,aresample=192000,alimiter=limit=0.74:level=false:attack=3:release=60','-ar','48000',f'mix_{name}.wav'])
def click(g=1):return nz(.02,1500,8000,200,1.6)*g
