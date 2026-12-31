# text -> outlines json. em=1, y down, x from 0 (left) ; points densified for warping
import json,sys,glob
import uharfbuzz as hb
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
import pathops,io,math
A=Bb='../node_modules/@fontsource/'
def font(p):
    g=glob.glob(A+p)+glob.glob(Bb+p)+glob.glob(p);f=TTFont(g[0]);f.flavor=None;b=io.BytesIO();f.save(b);return f,hb.Font(hb.Face(b.getvalue()))
C={}
def shape(fp,s,step=.03):
    if fp not in C:C[fp]=font(fp)
    tt,hf=C[fp];gs=tt.getGlyphSet();U=tt['head'].unitsPerEm;b=hb.Buffer();b.add_str(s);b.guess_segment_properties();hb.shape(hf,b,{});o=tt.getGlyphOrder()
    x=0;P=pathops.Path();G=[]
    for i,q in zip(b.glyph_infos,b.glyph_positions):
        if i.codepoint==0:print('MISSING',s,fp)
        from fontTools.pens.transformPen import TransformPen
        pen=TransformPen(P.getPen(glyphSet=gs),(1,0,0,1,x+q.x_offset,q.y_offset));gs[o[i.codepoint]].draw(pen);G.append([i.cluster,round(x/U,4),round((x+q.x_advance)/U,4)]);x+=q.x_advance
    P.simplify(fix_winding=True,keep_starting_points=False)
    out=[];cur=None;pts=[]
    L=lambda a,b,k:(a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k)
    for v,a in P.segments:
        if v=='moveTo':pts=[a[0]];cur=a[0]
        elif v=='lineTo':
            n=max(1,math.ceil(math.dist(cur,a[0])/U/step));pts+=[L(cur,a[0],j/n) for j in range(1,n+1)];cur=a[0]
        elif v=='qCurveTo':
            q=list(a)
            if q[-1] is None:
                q=q[:-1];cur=L(q[-1],q[0],.5);pts=[cur];q=q+[cur]
            ctl=q[:-1];end=q[-1];seg=[]
            for j,cc in enumerate(ctl):seg.append((cc,end if j==len(ctl)-1 else L(cc,ctl[j+1],.5)))
            for cc,e in seg:
                n=max(3,math.ceil((math.dist(cur,cc)+math.dist(cc,e))/U/step));pts+=[L(L(cur,cc,k),L(cc,e,k),k) for k in [j/n for j in range(1,n+1)]];cur=e
        elif v=='curveTo':
            p0,p1,p2,p3=cur,*a;n=max(4,math.ceil((math.dist(p0,p1)+math.dist(p1,p2)+math.dist(p2,p3))/U/step))
            for j in range(1,n+1):
                k=j/n;a1,b1,c1=L(p0,p1,k),L(p1,p2,k),L(p2,p3,k);pts.append(L(L(a1,b1,k),L(b1,c1,k),k))
            cur=p3
        else:
            if pts:
                n=max(1,math.ceil(math.dist(cur,pts[0])/U/step));pts+=[L(cur,pts[0],j/n) for j in range(1,n)];out.append(pts);pts=[]
    out=[[[round(a/U,4),round(-b/U,4)] for a,b in c] for c in out];X=[a for c in out for a,_ in c];Y=[b for c in out for _,b in c]
    return dict(s=s,w=round(x/U,4),b=[min(X),min(Y),max(X),max(Y)],g=G,c=out)
if __name__=='__main__':
    J=json.load(open(sys.argv[1]));json.dump({k:shape(*v) for k,v in J.items()},open(sys.argv[2],'w'),ensure_ascii=False,separators=(',',':'))
