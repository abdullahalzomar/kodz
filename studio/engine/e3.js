export * from './l2.js';import{W,H,TAU,PI,cl,lp,rnd,h1,mk,G,A,clip,S,C,on,T}from'./l2.js';import*as Q from'./l2.js';
const ST={};// grain strips: alpha fades 1->0 along +x (kind g=spray, d=halftone dots, l=lines, r=radial spray)
const raw=(kind,w,h)=>{const K=kind+w+'x'+h;if(ST[K])return ST[K];const a=mk(w,h),x=a.getContext('2d');
 if(kind=='g'||kind=='r'||kind=='G'){const im=x.createImageData(w,h),r=rnd(w*7+h);for(let j=0;j<h;j++)for(let i=0;i<w;i++){let v=kind=='r'?1-Math.hypot((i/w-.5)*2,(j/h-.5)*2):1-i/w;v=cl(v);v=kind=='G'?v*v*(3-2*v):v**1.35;const n=r();im.data[(j*w+i)*4+3]=cl((v-n)*3+.5)*255}x.putImageData(im,0,0)}
 else if(kind=='d'){const s=14;x.beginPath();for(let j=-1;j<h/s*1.5;j++)for(let i=-1;i<w/s*1.5;i++){const X=(i+(j&1)*.5)*s,Y=j*s*.86,v=cl(1-X/w),q=Math.sqrt(v)*s*.66;if(q>.7){x.moveTo(X+q,Y);x.arc(X,Y,q,0,TAU)}}x.fill()}
 else{for(let j=0;j<h;j+=12){x.beginPath();x.moveTo(0,j);x.lineTo(w,j+5.5);x.lineTo(0,j+11);x.fill()}}
 return ST[K]=a};
const TN={};const tint=(kind,w,h,col)=>{const K=kind+w+'x'+h+col;if(TN[K])return TN[K];const a=mk(w,h),x=a.getContext('2d');x.drawImage(raw(kind,w,h),0,0);x.globalCompositeOperation='source-in';x.fillStyle=col;x.fillRect(0,0,w,h);return TN[K]=a};
const q=v=>Math.max(60,Math.round(v/60)*60);
// shade: strip starts full at (x,y), fades along angle r for len, width wd
export const sh=(x,y,r,len,wd,col,a=1,kind='g')=>{const c=Q.c,w=q(len),h=q(wd);c.save();c.globalAlpha*=a;c.translate(x,y);c.rotate(r);c.drawImage(tint(kind,Math.min(w,1500),Math.min(h,1500),col),0,-wd/2,len,wd);c.restore()};
export const glow=(x,y,rx,ry,col,a=1)=>{const c=Q.c,w=Math.min(1200,q(rx*2)),h=Math.min(1200,q(ry*2));c.save();c.globalAlpha*=a;c.drawImage(tint('r',w,h,col),x-rx,y-ry,rx*2,ry*2);c.restore()};
export const soft=(x,y,rx,ry,col,a=1)=>{const c=Q.c;c.save();c.translate(x,y);c.scale(rx,ry);const g=c.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,col);g.addColorStop(1,col+'00');c.globalAlpha*=a;c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore()};
// form: fill + clipped shading
export const F=(path,fill,shade,st,lw)=>{S(path,fill);if(shade)clip(path,shade);if(st)S(path,null,st,lw)};
// outline text
export const gp=(g,f)=>()=>{const c=Q.c;for(const k of g.c){for(let i=0;i<k.length;i++){const v=f?f(k[i][0],k[i][1]):k[i];i?c.lineTo(v[0],v[1]):c.moveTo(v[0],v[1])}c.closePath()}};
export const at=(g,x,y,z,o={})=>{const mx=(g.b[0]+g.b[2])/2,my=(g.b[1]+g.b[3])/2;const sx=z*(o.sx||1),sy=z*(o.sy||1);return(a,b)=>[x+(a-mx)*sx,y+(b-my)*sy]};
export const fit=(g,x,y,w,h)=>{const[a0,b0,a1,b1]=g.b;return(a,b)=>[x+(a-a0)/(a1-a0)*w,y+(b-b0)/(b1-b0)*h]};
export const TX=(g,x,y,z,col,o={})=>S(gp(g,at(g,x,y,z,o)),col,o.st,o.lw);
let pp;export const paper=(a=.5,seed=5)=>{const c=Q.c;if(!pp){pp=mk(1080,1920);const x=pp.getContext('2d'),r=rnd(seed),im=x.createImageData(1080,1920);for(let i=0;i<im.data.length;i+=4){const v=225+r()*30;im.data[i]=im.data[i+1]=im.data[i+2]=v;im.data[i+3]=255}x.putImageData(im,0,0);x.globalAlpha=.05;for(let i=0;i<900;i++){x.strokeStyle=r()>.5?'#000':'#fff';x.lineWidth=.6+r();x.beginPath();const X=r()*1080,Y=r()*1920,t=r()*7;x.moveTo(X,Y);x.quadraticCurveTo(X+Math.cos(t)*20,Y+Math.sin(t)*20,X+Math.cos(t+.6)*46,Y+Math.sin(t+.6)*46);x.stroke()}}c.save();c.setTransform(1,0,0,1,0,0);c.globalAlpha=a;c.globalCompositeOperation='multiply';c.drawImage(pp,0,0);c.restore()};
// ink plate: draw f on offscreen, knock out ink specks, multiply with offset
let pl,sp;export const plate=(f,dx=0,dy=0,sk=.5,op='multiply')=>{const c=Q.c;pl=pl||mk();const x=pl.getContext('2d');x.setTransform(1,0,0,1,0,0);x.globalCompositeOperation='source-over';x.globalAlpha=1;x.clearRect(0,0,W,H);x.save();on(x,f);x.restore();
 if(!sp){sp=mk();const y=sp.getContext('2d'),r=rnd(9);for(let i=0;i<26000;i++){y.globalAlpha=.25+r()*.6;const s=r()**4*3.2+.6;y.fillRect(r()*W,r()*H,s,s)}for(let i=0;i<50;i++){y.globalAlpha=.035;y.beginPath();y.ellipse(r()*W,r()*H,60+r()*260,20+r()*90,r()*3,0,TAU);y.fill()}}
 x.setTransform(1,0,0,1,0,0);x.globalAlpha=sk;x.globalCompositeOperation='destination-out';x.drawImage(sp,0,0);x.globalCompositeOperation='source-over';x.globalAlpha=1;c.save();c.setTransform(1,0,0,1,0,0);c.globalCompositeOperation=op;c.drawImage(pl,dx,dy);c.restore()};
export const spring=(t,f=3.2,d=5.5)=>t<=0?0:1-Math.exp(-d*t)*Math.cos(TAU*f*t*.5);
export const cr=(a,col,y=1640)=>A(a,()=>{T('مشروع تصوّري',W/2,y,30,'Alex',col,{w:500});T('@kodzmotion',W/2,y+44,27,'Mont',col,{w:700,dir:'ltr'})});

const SK={};export const specks=(col,a=.6)=>{const c=Q.c;if(!SK[col]){const s=mk(),y=s.getContext('2d'),r=rnd(9);y.fillStyle=col;for(let i=0;i<30000;i++){y.globalAlpha=.3+r()*.7;const z=r()**5*4+.5;y.fillRect(r()*W,r()*H,z,z)}for(let i=0;i<40;i++){y.globalAlpha=.03;y.beginPath();y.ellipse(r()*W,r()*H,80+r()*300,20+r()*90,r()*3,0,TAU);y.fill()}SK[col]=s}c.save();c.setTransform(1,0,0,1,0,0);c.globalAlpha=a;c.drawImage(SK[col],0,0);c.restore()};
export const big=(g,q,x,y,w,hh,col,k=1,o={})=>{const b=g[q].b,z=Math.min(w/(b[2]-b[0]),hh/(b[3]-b[1]));G(x,y,o.s||[1,k],o.r||0,()=>{TX(g[q],0,0,z,col,o);if(o.in)clip(gp(g[q],at(g[q],0,0,z)),o.in)})};
