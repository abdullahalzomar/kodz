import subprocess,sys,numpy as np,glob,os
def en(f):
    r=subprocess.run(['ffmpeg','-v','error','-i',f,'-vf','fps=24,scale=96:96:force_original_aspect_ratio=increase,crop=96:96','-f','rawvideo','-pix_fmt','rgb24','-'],capture_output=True).stdout
    a=np.frombuffer(r,np.uint8).reshape(-1,96,96,3).astype(float);d=np.abs(np.diff(a,axis=0)).mean((1,2,3));ch=(np.abs(np.diff(a,axis=0)).max(3)>12).mean((1,2))
    q=(a//43).astype(int);k=q[...,0]*36+q[...,1]*6+q[...,2];cols=[]
    for x in k[::12]:c=np.bincount(x.ravel(),minlength=216);c=np.sort(c)[::-1]/c.sum();cols.append((np.cumsum(c)<.9).sum()+1)
    top=a[:,:].mean((1,2,3));return len(a)/24,(d<.6).mean(),np.median(d),np.percentile(d,95),(d>30).sum()/(len(a)/24),np.median(ch),np.mean(cols)
print('%-34s len  still%% med  p95  cuts/s area cols90'%'')
G=sys.argv[1:]
for f in G:
    try:e=en(f);print('%-34s %4.1f %5.0f %5.1f %5.1f %5.2f %5.2f %4.1f'%(os.path.basename(f)[-34:],e[0],e[1]*100,*e[2:]))
    except Exception as x:print(f,x)
