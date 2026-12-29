from corps import *
from PIL import Image
import trimesh
from scipy.spatial import cKDTree
TX=A+'textures/'; X,Y,Z=np.eye(3); un=lambda v:np.asarray(v,float)/np.linalg.norm(v)
hexa=lambda h:np.array([int(h[i:i+2],16) for i in (1,3,5)])/255.
def sample(tex,uv):
    im=np.asarray(Image.open(TX+tex).convert('RGB'))/255.; h,w=im.shape[:2]; return im[np.clip(((1-uv[:,1])*h).astype(int),0,h-1),np.clip((uv[:,0]*w).astype(int),0,w-1)]
def noise(P,seed):
    r=np.random.RandomState(seed); G=r.rand(24,24,24); Q=P%24; i=np.floor(Q).astype(int); f=Q-i; f=f*f*(3-2*f); s=0
    for a in (0,1):
        for b in (0,1):
            for c in (0,1): s=s+G[(i[:,0]+a)%24,(i[:,1]+b)%24,(i[:,2]+c)%24]*np.where(a,f[:,0],1-f[:,0])*np.where(b,f[:,1],1-f[:,1])*np.where(c,f[:,2],1-f[:,2])
    return s
def camo(P):
    q=P*np.array([1.25,1.6,1.25])+50; q=q+0.5*np.c_[noise(q*1.7,5),noise(q*1.7,6),noise(q*1.7,7)]
    c=np.tile(hexa('#55633a'),(len(P),1)); c[noise(q*.95,1)>.57]=hexa('#8b8a4c'); c[noise(q*.9+9,2)>.56]=hexa('#54422f'); c[noise(q*1.05+17,3)>.64]=hexa('#22261f'); return c
def normals(P,T):
    k=np.unique(np.round(P,4),axis=0,return_inverse=True)[1].ravel(); f=np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]]); N=np.zeros((k.max()+1,3)); [np.add.at(N,k[T[:,i]],f) for i in range(3)]
    N=N[k]; return N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9)
class Part:
    def __init__(s,name,P,T,WP,C,UV=None,tex=0): s.UV=np.zeros((len(P),2)) if UV is None else np.asarray(UV,float); s.tex=tex; s.n,s.P,s.T,s.W,s.C=name,np.asarray(P,float),np.asarray(T,int),WP,np.asarray(C,float)
def expand(P,WP,a,T,U):
    k=np.c_[T.ravel(),U.ravel()]; u,inv=np.unique(k,axis=0,return_inverse=True); return P[u[:,0]],WP[u[:,0]],inv.reshape(-1,3),a['uvs'].reshape(-1,2)[u[:,1]],u[:,0]
def divide(p,L):
    for _ in range(4):
        T=p.T; E=np.sort(np.r_[T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]],1); u,inv=np.unique(E,axis=0,return_inverse=True); inv=inv.ravel(); long=np.linalg.norm(p.P[u[:,0]]-p.P[u[:,1]],axis=1)>L
        if not long.any(): break
        m=np.full(len(u),-1); m[long]=len(p.P)+np.arange(long.sum()); h=u[long]; mid=lambda a:np.r_[a,(a[h[:,0]]+a[h[:,1]])/2]; p.P,p.W,p.C,p.UV=mid(p.P),mid(p.W),mid(p.C),mid(p.UV)
        M=m[inv].reshape(3,-1).T; O=[]
        for t,q in zip(T,M):
            a,b,c=t; d,e,f=q; n=(q>=0).sum()
            if n==0: O.append((a,b,c)); continue
            if n==3: O+=[(a,d,f),(d,b,e),(f,e,c),(d,e,f)]; continue
            while not (d>=0 and (n==1 or e>=0)): a,b,c,d,e,f=b,c,a,e,f,d
            O+=[(a,d,c),(d,b,c)] if n==1 else [(d,b,e),(a,d,e),(a,e,c)]
        p.T=np.array(O)
    return p
fs=BA['faceVerts'].reshape(-1,4).astype(int); fu=BA['faceUVs'].reshape(-1,4).astype(int); okf=(BA['regions'][fs]!=255).all(1)
grp=lambda *n:W[:,[i for b,i in BI.items() if b.startswith(n)]].sum(1)
class Fig:
    def __init__(s,sh): s.V=shape(sh); s.parts=[]; s.J={b['name']:s.V[BM['joints'][b['head']]].mean(0) for b in BM['bones']}
    def body(s,keep,col):
        k=okf&keep[fs].all(1); f,u=fs[k],fu[k]; T=np.r_[f[:,[0,1,2]],f[:,[0,2,3]]]; U=np.r_[u[:,[0,1,2]],u[:,[0,2,3]]]; P,w,T,uv,i=expand(s.V,W,BA,T,U); s.parts.append(Part('peau',P,T,w,col(P,uv,w,i),uv)); return s.parts[-1]
    def wear(s,kind,col,cut=None):
        m,a,p,r,w=fit(kind,s.V); T,U=tris(a); P,wp,T,uv,i=expand(p,wfit(r,w),a,T,U); c=col(P,uv,wp)
        if cut is not None: T=T[~cut(P,wp)[T].any(1)]
        s.parts.append(Part(kind,P,T,wp,c,uv)); return s.parts[-1]
    def add(s,name,P,T,c,bone=None,on=None):
        P=np.asarray(P,float); T=np.asarray(T); g=P-P.mean(0); vol=np.einsum('ij,ij->i',g[T[:,0]],np.cross(g[T[:,1]],g[T[:,2]])).sum(); T=T[:,::-1] if vol<0 else T; w=np.zeros((len(P),W.shape[1]))
        if bone: w[:,BI[bone]]=1
        else:
            d,i=cKDTree(on.P).query(P,k=4); q=1/(d+.05); q/=q.sum(1,keepdims=True); w=(on.W[i]*q[:,:,None]).sum(1)
        c=np.tile(hexa(c),(len(P),1)) if isinstance(c,str) else c; s.parts.append(Part(name,P,T,w,c)); return s.parts[-1]
    def all(s,names): 
        ps=[p for p in s.parts if any(n in p.n for n in names)]; o=0;P=[];T=[];Wt=[]
        for p in ps: P.append(p.P);T.append(p.T+o);Wt.append(p.W);o+=len(p.P)
        return Part('x',np.concatenate(P),np.concatenate(T),np.concatenate(Wt),np.zeros((o,3)))
def tube(path,wid,thick,up,n=8,closed=False):
    """Une bande : largeur wid le long de `up`, épaisseur thick le long de la normale."""
    path=np.asarray(path,float); up=np.broadcast_to(np.asarray(up,float),path.shape); t=np.gradient(path,axis=0) if not closed else np.roll(path,-1,0)-np.roll(path,1,0); t/=np.linalg.norm(t,axis=1,keepdims=True)
    u=up-(up*t).sum(1,keepdims=True)*t; u/=np.linalg.norm(u,axis=1,keepdims=True); m=np.cross(t,u); a=np.linspace(0,2*np.pi,n,endpoint=False)+np.pi/n; ca,sa=np.cos(a),np.sin(a); pw=.6; ca,sa=np.sign(ca)*abs(ca)**pw,np.sign(sa)*abs(sa)**pw
    wid=np.broadcast_to(wid,len(path)); thick=np.broadcast_to(thick,len(path)); P=(path[:,None]+u[:,None]*(ca[None,:]*wid[:,None]/2)[:,:,None]+m[:,None]*(sa[None,:]*thick[:,None]/2)[:,:,None]).reshape(-1,3); T=[]; L=len(path)
    for i in range(L if closed else L-1):
        for j in range(n): q=((i+1)%L)*n; T+=[(i*n+j,q+j,q+(j+1)%n),(i*n+j,q+(j+1)%n,i*n+(j+1)%n)]
    if not closed:
        for j in range(1,n-1): T+=[(0,j,j+1),((L-1)*n,(L-1)*n+j+1,(L-1)*n+j)]
    return P,np.array(T)
def shell(on,origins,dirs,off,inside=False):
    if inside:
        m=trimesh.Trimesh(on.P,on.T,process=False); d=np.array([un(x) for x in dirs]); o=np.asarray(origins,float); loc,ray,_=m.ray.intersects_location(o,d,multiple_hits=False); L=np.full(len(o),np.nan); L[ray]=np.linalg.norm(loc-o[ray],axis=1); md=np.nanmedian(L); L=np.where(np.isnan(L)|(L>md*1.6),md,L); return o+d*(L+off)[:,None]
    """Projette du dedans vers le dehors sur le vêtement."""
    m=trimesh.Trimesh(on.P,on.T,process=False); d=np.array([un(x) for x in dirs]); o=np.asarray(origins,float); far=o+d*6; loc,ray,_=m.ray.intersects_location(far,-d,multiple_hits=False); R=o+d*1.; R[ray]=loc+d[ray]*off; return R
def smooth(P,n,closed):
    for _ in range(n): Q=(np.roll(P,1,0)+2*P+np.roll(P,-1,0))/4; P=Q if closed else np.r_[P[:1],Q[1:-1],P[-1:]]
    return P
def wrap(on,y0,y1,off,cz=.3,rows=5,n=48,dip=0,edge=.02):
    an=np.linspace(0,2*np.pi,n,endpoint=False); d=np.c_[np.sin(an),0*an,np.cos(an)]; R=[smooth(shell(on,np.c_[0*an,y+dip*np.cos(an),0*an+cz],d,off-(edge if i in(0,rows-1) else 0)),3,True) for i,y in enumerate(np.linspace(y0,y1,rows))]; P=np.concatenate(R); T=[]
    for i in range(rows-1):
        for j in range(n): k=(j+1)%n; T+=[(i*n+j,i*n+k,(i+1)*n+k),(i*n+j,(i+1)*n+k,(i+1)*n+j)]
    return P,np.array(T),R[rows//2]
def belt(on,y,off,n=44,tilt=0,cz=.1,sm=2):
    a=np.linspace(0,2*np.pi,n,endpoint=False); d=np.c_[np.sin(a),0*a,np.cos(a)]; o=np.c_[0*a,y+tilt*np.cos(a),0*a+cz]; return smooth(shell(on,o,d,off),sm,True)
def blob(c,r,rx=None,n=(12,8),pw=.55):
    a=np.linspace(0,2*np.pi,n[0],endpoint=False); b=np.linspace(-np.pi/2,np.pi/2,n[1]); s=lambda x:np.sign(x)*abs(x)**pw; P=np.array([[s(np.cos(q))*s(np.cos(p)),s(np.sin(q)),s(np.cos(q))*s(np.sin(p))] for q in b for p in a])*r; P=(P if rx is None else P@rx.T)+c; T=[]
    for i in range(n[1]-1):
        for j in range(n[0]): k=(j+1)%n[0]; T+=[(i*n[0]+j,(i+1)*n[0]+j,(i+1)*n[0]+k),(i*n[0]+j,(i+1)*n[0]+k,i*n[0]+k)]
    return P,np.array(T)
def onsurf(on,o,d,size,off=0.,roll=0):
    """Une poche posée sur le vêtement, tournée vers le dehors."""
    p=shell(on,[o],[d],off)[0]; d=un(np.array(d)*[1,.2,1]); r=un(np.cross(Y,d)); u=np.cross(d,r); R=np.c_[r,u,d]@rot(Z,roll); return blob(p,np.array(size)/2,R)
CLOSED={f'expression/units/caucasian/eye-{s}-closure':1. for s in ('left','right')}
KISS={'expression/units/caucasian/mouth-protusion':.45,'expression/units/caucasian/mouth-pursing':.25,**CLOSED}
def skincol(stub=None,tone=1.,brow='#3a2719',flush=.1):
    def f(P,uv,w,i):
        c=sample('skin_young_caucasian_male.jpg',uv)*tone; h=w[:,BI['head']]
        return c
    return f

# ---- Le soldat : treillis, bandeau, barbe ----
a=Fig({**MALE('maxmuscle','averageweight',.6),'macrodetails/universal-male-young-averagemuscle-averageweight':.4,**KISS,'chin/chin-width-incr':.4,'chin/chin-bones-incr':.4,'nose/nose-hump-incr':.25,'eyebrows/eyebrows-trans-down':.5,'cheek/l-cheek-bones-incr':.4,'cheek/r-cheek-bones-incr':.4})
fore=grp('lowerarm','wrist','metacarpal','finger'); tips=sum(W[:,BI[f'finger{f}-{k}.{s}']] for f in range(1,6) for k in ((3,) if f>1 else (3,)) for s in 'LR')
m,q=load('proxies/outfit_male_casualsuit03.pack'); dele=np.zeros(NV,bool); dele[q['deleteVerts']]=True; sh=load('proxies/shoes_shoes04.pack')[1]['deleteVerts']; dele[sh]=True
fv=np.unique(fs[okf]); red=sample('skin_young_caucasian_male.jpg',np.array([BA['uvs'].reshape(-1,2)[u] for u in fu[okf].ravel()])); lv=fs[okf].ravel(); lm=(red[:,0]-red[:,1]>.3)&(a.V[lv,2]>1.)&(abs(a.V[lv,0])<.1)&(a.V[lv,1]<a.J['eye.L'][1]-.6); LY=a.J['eye.L'][1]-.68; print('bouche',a.J['eye.L'][1]-LY,lm.sum())
def acol(P,uv,w,i):
    c=sample('skin_young_caucasian_male.jpg',uv); H=P-a.J['head']; jaw=(P[:,1]>5.9)
    y,z,x=P[:,1],P[:,2],abs(P[:,0]); e=a.J['eye.L']; top_=e[1]-.5+np.clip(.95-z,0,.62)*.75; k=np.clip((top_-y)/.09,0,1)*np.clip((z-.18)/.12,0,1)*np.clip((y-(e[1]-1.45))/.2,0,1)*(1-np.clip((x-.42)/.1,0,1)*np.clip((y-(e[1]-.78))/.08,0,1)*np.clip((z-.75)/.1,0,1)*.75)
    lip=np.clip(1-np.hypot(x/.36,(y-LY)/.13),0,1)*3; k=k*(1-np.clip(lip,0,1)); side=np.clip(1-abs(z-.33)/.17,0,1)*(x>.6)*np.clip((e[1]+.1-y)/.1,0,1)*(y>e[1]-1.); k=np.clip(np.maximum(k,side*1.4),0,1)
    g=np.where((np.floor(noise(P*9,4)*4)%2)[:,None]>0,hexa('#3a271a'),hexa('#4a3322')); c=c*(1-.88*k[:,None])+g*.88*k[:,None]
    f=fore[i]>.4; glove=np.where((noise(P*2,8)>.62)[:,None],hexa('#34383a'),hexa('#25282a')); c[f]=glove[f]; t=tips[i]>.55; c[t]=sample('skin_young_caucasian_male.jpg',uv)[t]; return c
N0=normals(a.V,np.r_[fs[okf][:,[0,1,2]],fs[okf][:,[0,2,3]]]); ve=a.V.copy(); sl=(fore>.4)&(grp('finger','metacarpal','wrist')<.4); a.V[sl]+=N0[sl]*.07; keep=~dele|(fore>.25); a.body(keep,acol)
lum=lambda tex,uv,base:np.clip(sample(tex,uv).mean(1)/base,.55,1.5)
def cloth(P,uv,w):
    c=camo(P); l=lum('outfit_male_casualsuit03_solid.jpg',uv,sample('outfit_male_casualsuit03_solid.jpg',uv).mean()); return c*np.clip(l,.75,1.2)[:,None]
low=[i for b,i in BI.items() if b.startswith(('lowerarm','wrist','metacarpal','finger'))]
sh_=a.wear('outfit_male_casualsuit03',cloth,lambda P,w:w[:,low].sum(1)>.62); top=sh_
a.wear('shoes_shoes04',lambda P,uv,w:np.where((P[:,1]<a.V[:,1][okf.nonzero()[0]*0].min()+0)[:,None],hexa('#15161a'),hexa('#24241f')))
hc=lambda P,uv,w:sample('hair_culturalibre_hair_05.jpg',uv)*np.array([1.15,1.02,.92])+(.05*(noise(P*[9,3,9],11)-.5))[:,None]
hair=a.wear('hair_culturalibre_hair_05',hc)
for s in 'LR': # la manche retroussée
    E,S=a.J['lowerarm01.'+s],a.J['upperarm02.'+s]; ax=un(S-E); u=un(np.cross(ax,Z)); v=np.cross(ax,u); an=np.linspace(0,2*np.pi,20,endpoint=False); d=np.outer(np.cos(an),u)+np.outer(np.sin(an),v)
    for o,c,wd in ((.42,'#7d7655',.5),(.2,'#6b6547',.3)): r=smooth(shell(sh_,np.tile(E+ax*(o+.12),(20,1)),d,.05,True),2,True); a.add('manche',*tube(r,wd,.16,ax,closed=True),c,on=sh_)
ey=a.J['eye.L']; hd=a.all(['peau','hair']); 
hb=lambda yo,off:smooth(shell(hd,[[0,ey[1]+yo,.3]]*48,[[np.sin(t),0,np.cos(t)] for t in np.linspace(0,2*np.pi,48,endpoint=False)],off),3,True)
P,T,r=wrap(hd,ey[1]+.26,ey[1]+.84,.11,dip=.07); P[:,1]+=.025*np.sin(P[:,0]*9+P[:,1]*14); a.add('bandeau',P,T,'#1d2226',bone='head')
back=r[np.argmin(r[:,2])]; a.add('noeud',*blob(back+[0,0,-.05],[.16,.15,.12]),'#1d2226',bone='head')
for sx,ln,dy in ((-1,2.3,-.35),(.5,1.9,-.62)):
    t=np.linspace(0,1,12); a.add('pan',*tube(np.c_[back[0]+sx*(.05+.35*t),back[1]+dy*t*ln*.75-.25*np.sin(t*6.5)*t,back[2]-.05-ln*t*.72],np.r_[.2,np.full(10,.36),.1],.035,[.25,1,.3]),'#20262a',bone='head')
GR='#4d5a34'; BK='#1c1e1f'
y0=2.05; w=belt(top,y0,.09); a.add('ceinture',*tube(w,.5,.12,Y,closed=True),GR,on=top)
for ang in (-150,-118,-86,-54,54,86,118,150): d=[np.sin(np.radians(ang)),0,np.cos(np.radians(ang))]; big=1.05 if abs(ang)<130 else 1.15; P,T=onsurf(top,[0,y0-.32,.1],d,[.74,big,.42],.24); a.add('poche',P,T,'#46532f' if abs(ang)%4 else '#515e38',on=top); P,T=onsurf(top,[0,y0-.02,.1],d,[.78,.4,.47],.25); a.add('rabat',P,T,'#59673e',on=top)
for s in (-1,1): # les bretelles
    ys=np.r_[np.linspace(y0+.1,5.0,12)]; f=shell(top,np.c_[s*(.95+0*ys),ys,0*ys],[[0,0,1]]*12,.05); bkk=shell(top,np.c_[s*(.8+0*ys),ys[::-1],0*ys],[[0,0,-1]]*12,.05); tp=shell(top,[[s*1.0,4.3,.75],[s*1.02,4.3,.35],[s*1.,4.3,-.1]],[Y]*3,.05); path=smooth(np.r_[f,tp,bkk],2,False); a.add('bretelle',*tube(path,.36,.07,X),BK,on=top)
    a.add('boucle',*onsurf(top,[s*.95,3.6,0],[0,0,1],[.5,.24,.12],.1),'#8d9196',on=top)
for s in (-1,1): P,T=onsurf(top,[0,-1.3,.1],[s,0,.12],[.95,1.25,.22],.03); a.add('cargo',P,T,camo(P),on=top); P,T=onsurf(top,[0,-.72,.1],[s,0,.12],[1.,.34,.27],.04); a.add('rabat2',P,T,camo(P+3)*.92,on=top)
for s in (-1,1):
    if s>0: continue
    K,F=a.J['lowerleg01.R'],a.J['foot.R']; ax=un(F-K); u=un(np.cross(ax,Z)); v=np.cross(ax,u); an=np.linspace(0,2*np.pi,24,endpoint=False); d=np.outer(np.cos(an),u)+np.outer(np.sin(an),v)
    for o,wd,th,c in ((.05,1.5,.14,'#24282a'),(1.35,.3,.12,'#7d7655'),(2.1,.3,.12,'#7d7655')): a.add('jambe',*tube(smooth(shell(top,np.tile(K+ax*o,(24,1)),d,.03,True),2,True),wd,th,ax,closed=True),c,on=top)

# ---- L'officier : béret, foulard, uniforme sombre ----
b=Fig({**MALE('averagemuscle','averageweight',1.),**KISS,'head/head-oval':.4,'nose/nose-scale-horiz-decr':.3,'nose/nose-hump-decr':.3,'cheek/l-cheek-bones-incr':.6,'cheek/r-cheek-bones-incr':.6,'cheek/l-cheek-volume-decr':.4,'cheek/r-cheek-volume-decr':.4})
hand=grp('wrist','metacarpal','finger'); m,q=load('proxies/outfit_male_elegantsuit01.pack'); dele=np.zeros(NV,bool); dele[q['deleteVerts']]=True; dele[load('proxies/shoes_shoes03.pack')[1]['deleteVerts']]=True
RED=hexa('#6c1c26'); OL=hexa('#4b4c42'); DK=hexa('#37372f'); LEA=hexa('#1f1c1a')
def bcol(P,uv,w,i):
    c=sample('skin_young_caucasian_male.jpg',uv)*[1.05,1.03,1.03]; g=hand[i]>.35; c[g]=RED*(1+.25*(noise(P[g]*3,9)-.5))[:,None]; return c
Nb=normals(b.V,np.r_[fs[okf][:,[0,1,2]],fs[okf][:,[0,2,3]]]); g=hand>.35; b.V[g]+=Nb[g]*.03; b.body(~dele|(hand>.2),bcol)
kn=b.J['lowerleg01.L'][1]; bootY=kn-.35
def suit(P,uv,w):
    t=sample('outfit_male_elegantsuit01.jpg',uv); l=t.mean(1); c=OL*np.clip(.75+l/.155*.25,.6,1.2)[:,None]; sh=(l>.32)|((t[:,2]-t[:,0])>.05); c[sh&(P[:,1]>2.5)&(abs(P[:,0])<1.3)]=RED; pants=(P[:,1]<1.2)&(np.hypot(P[:,0]/1.,P[:,2])<99)&(uv[:,1]<.54); c[pants]=DK; c[P[:,1]<bootY]=LEA; return c
jk=b.wear('outfit_male_elegantsuit01',suit); P=jk.P; N=normals(P,jk.T); pants=(jk.C-DK).__abs__().sum(1)<.02; boot=P[:,1]<bootY
t=np.clip((P[:,1]-bootY)/(-.3-bootY),0,1); P[pants]+=(N*(.27*np.sin(np.pi*t**.75)*np.clip(1.4*abs(N[:,0])+.3,0,1))[:,None])[pants]
jk.P=P; jk.T=jk.T[~(P[:,1]<bootY-.35)[jk.T].any(1)]
lg=(grp('lowerleg','foot')>.5)&(b.V[:,1]<bootY+.12)&(b.V[:,1]>-7.75); V0=b.V.copy(); q=np.clip((b.V[:,1]+7.6)/3.2,0,1); b.V[lg]+=(Nb*(.1+.13*q)[:,None])[lg]; bt=b.body(lg,lambda P,uv,w,i:np.tile(LEA,(len(P),1))*(1+.3*(noise(P*2.5,14)-.5))[:,None]); bt.n='botte'; bt.UV*=0; b.V=V0
b.wear('shoes_shoes03',lambda P,uv,w:np.tile(LEA*.95,(len(P),1)))
for s in 'LR':
    K=b.J['lowerleg01.'+s]; F=b.J['foot.'+s]; ax=un(F-K); u=un(np.cross(ax,Z)); v=np.cross(ax,u); an=np.linspace(0,2*np.pi,20,endpoint=False); d=np.outer(np.cos(an),u)+np.outer(np.sin(an),v)
    for o,wd,th,c in ((.45,.22,.12,'#2a2623'),(3.55,.16,.1,'#322c27')): b.add('botte',*tube(smooth(shell(bt,np.tile(K+ax*o,(20,1)),d,.03,True),2,True),wd,th,ax,closed=True),c,on=bt)
ey=b.J['eye.L']; tilt=lambda P:P[:,1]-(ey[1]+.62-.28*(P[:,2]-.3)*0-.16*(P[:,2]-1.2)*-1*.35)
ash=lambda P,uv,w:np.clip((sample('hair_short02.png',uv).mean(1)*1.15+.2+.1*(noise(P*[12,2,12],3)-.5))[:,None],.2,.62)*np.array([1.1,.98,.76])
hr=b.wear('hair_short02',ash); hd=b.all(['peau','hair'])
an=np.linspace(0,2*np.pi,40,endpoint=False); band=lambda yo,off:smooth(shell(hd,[[0,ey[1]+yo,.3]]*40,np.c_[np.sin(an),0*an,np.cos(an)],off),3,True)
r=band(.66,.04); r[:,1]+=.10*(r[:,2]-.3)*-1; 
up=hr.P[:,1]>ey[1]+.75; cen=np.array([0,ey[1]+.6,.3]); hr.P[up]=cen+(hr.P[up]-cen)*.9
b.add('lisere',*tube(r,.17,.1,Y,closed=True),'#141314',bone='head')
R=[r+[0,.05,0]]; # le béret : une couronne qui gonfle puis retombe sur le côté droit (vers l'arrière)
c0=r.mean(0)
for k,(g,h) in enumerate(((1.12,.2),(1.24,.42),(1.24,.62),(1.08,.78),(.78,.88),(.4,.93),(.05,.94))):
    q=c0+(r-c0)*g; lean=(-(q[:,0]-c0[0])*.2+(q[:,2]-c0[2])*.1); q=q+np.c_[.22*h*np.ones(40),h*.8+lean*min(1,h*1.6)*1.2,-.12*h*np.ones(40)]; q+=np.c_[0*an,.05*np.sin(an*5+k*.8)*(k in(1,2,3)),0*an]; R.append(q)
P=np.concatenate(R); n=40; T=[]
for i in range(len(R)-1):
    for j in range(n): k=(j+1)%n; T+=[(i*n+j,i*n+k,(i+1)*n+k),(i*n+j,(i+1)*n+k,(i+1)*n+j)]
b.add('beret',P,np.array(T),hexa('#74202a')*(1+.22*(noise(P*2.2,12)-.5))[:,None],bone='head')
H=lambda y:np.interp(y,[-7.45,-3.69,.49,4.33,5.89,6.97],[b.J[n][1] for n in('foot.L','lowerleg01.L','upperleg01.L','spine01','neck01','head')]); print('H',[round(float(H(y)),2) for y in(2.15,4.05,4.75,5.55,5.9,6.2)]); # le foulard, trois tours lâches
bd=b.all(['peau','suit'])
for k,(yo,off,wd,th,tl,c) in enumerate(((H(5.62),.1,.6,.36,.12,'#651a24'),(H(5.98),.12,.5,.3,-.12,'#7a242e'),(H(6.22),.1,.36,.24,.08,'#6a1c26'))):
    zc=np.interp(yo,[b.J['neck01'][1],b.J['neck03'][1]],[b.J['neck01'][2],b.J['neck03'][2]])+.02; rr=(.98,.88,.76)[k]; q=np.c_[np.sin(an)*rr,yo+tl*np.sin(an+.6)+.045*np.sin(an*4+k)-.1*np.cos(an),zc+np.cos(an)*rr*1.02]; b.add('foulard',*tube(q,wd,th*(1+.25*np.sin(an*3+k*2)),Y,closed=True),c,on=b.parts[0])
P,T=blob(np.array([.02,H(5.2),b.J['neck01'][2]+1.02]),[.62,.75,.26]); b.add('foulard2',P,T,'#6f1f29',on=jk)
y0=2.15; w=belt(jk,y0,.03,tilt=0); b.add('ceinturon',*tube(w,.5,.12,Y,closed=True),'#211c19',on=jk); b.add('boucle',*onsurf(jk,[0,y0,.1],[.0,0,1],[.6,.6,.16],.05),'#a8843f',on=jk)
for sx in (-1,1):
    b.add('poche',*onsurf(jk,[0,.95,.1],[sx*.9,0,.62],[.95,1.05,.2],.03),'#45463c',on=jk); b.add('rabat',*onsurf(jk,[0,1.42,.1],[sx*.9,0,.62],[1.,.34,.26],.04),'#50514a',on=jk)
b.add('etui',*onsurf(jk,[0,1.25,.1],[1,0,.05],[.62,1.35,.42],.16),'#2b2421',on=jk); b.add('etui2',*onsurf(jk,[0,1.66,.1],[1,0,.05],[.74,.55,.5],.17),'#372e29',on=jk)
t=np.linspace(0,1,34); hip=np.array([1.35,2.25,.1]); # la cartouchière, de l'épaule droite à la hanche gauche
o=np.c_[-1.05+2.2*t,4.9-2.5*t,.1+0*t]; f=shell(jk,o,np.c_[-.15+.9*t**2,.25*(1-t)**3,1-.45*t**2],.07); f=smooth(f,3,False); bb=shell(jk,o[::-1],np.c_[.6-.7*t,0*t,-1+0*t],.07); tp=shell(jk,[[-1.1,4.3,.55],[-1.12,4.3,.2],[-1.1,4.3,-.15]],[Y]*3,.07); path=smooth(np.r_[tp[::-1],f],3,False); u=un([.75,.66,0]); b.add('cartouchiere',*tube(path,.44,.09,u),'#2a2420',on=jk); b.add('dos',*tube(smooth(np.r_[bb,tp[::-1][:1]],3,False),.4,.08,un([.75,-.66,0])),'#2a2420',on=jk)
for k in range(1,21):
    c=path[k]; d=un(path[k+1]-path[k-1]); n_=un(np.cross(u,d)); n_=n_ if n_[2]>-.2 else -n_; b.add('douille',*tube([c+n_*.09-u*.2,c+n_*.1+u*.06,c+n_*.09+u*.2],[.1,.1,.04],[.1,.1,.04],d,n=6),'#b08d45',on=jk)
c=path[26]; b.add('boucle2',*onsurf(jk,[c[0],c[1],.1],[.35,0,1],[.5,.5,.14],.1,-40),'#9a8a62',on=jk)
for sx in (-1,1):
    S=shell(jk,[[sx*x,4.2,.12] for x in np.linspace(.95,1.8,6)],[Y]*6,.07); b.add('epaulette',*tube(S,.42,.07,Z),'#8a2630',on=jk); S=S+[0,.05,0]; b.add('galon',*tube(S,.1,.07,Z),'#b18c42',on=jk)
    b.add('patte',*onsurf(jk,[sx*.78,H(4.72),.1],[sx*.25,.0,1],[.3,.52,.08],.07,sx*-18),'#8a2630',on=jk)
for k,c in enumerate(('#7a2028','#b18c42','#486b52','#b18c42','#7a2028')): b.add('ruban',*onsurf(jk,[.72+k*.13,H(3.95),.1],[.1,0,1],[.14,.1,.05],.03),c,on=jk)
FIG=(a,b)
# l'atlas : treillis (512), visage A (256), visage B (256). Chaque texel retrouve son point du corps.
def bake(p,box,size,col,f=None):
    u0,v0,u1,v1=box; q=(p.UV-[u0,v0])/[u1-u0,v1-v0]*size; im=np.full((size,size,3),np.nan); pos=np.zeros((size,size,3)); hit=np.zeros((size,size),bool)
    for t in p.T:
        a_,b_,c_=q[t]; lo=np.maximum(np.floor(np.minimum(np.minimum(a_,b_),c_)-1),0).astype(int); hi=np.minimum(np.ceil(np.maximum(np.maximum(a_,b_),c_)+1),size-1).astype(int); 
        if (hi<lo).any(): continue
        det=(b_[0]-a_[0])*(c_[1]-a_[1])-(c_[0]-a_[0])*(b_[1]-a_[1])
        if abs(det)<1e-9: continue
        gx,gy=np.meshgrid(np.arange(lo[0],hi[0]+1),np.arange(lo[1],hi[1]+1)); x,y=gx+.5,gy+.5; w1=((x-a_[0])*(c_[1]-a_[1])-(c_[0]-a_[0])*(y-a_[1]))/det; w2=((b_[0]-a_[0])*(y-a_[1])-(x-a_[0])*(b_[1]-a_[1]))/det; e=1.2/np.sqrt(abs(det)); k=(w1>-e)&(w2>-e)&(w1+w2<1+e); core=(w1>=0)&(w2>=0)&(w1+w2<=1); k&=core|~hit[gy,gx]
        P=p.P[t[0]]+w1[k][:,None]*(p.P[t[1]]-p.P[t[0]])+w2[k][:,None]*(p.P[t[2]]-p.P[t[0]]); pos[gy[k],gx[k]]=P; im[gy[k],gx[k]]=0; hit[gy[core],gx[core]]=True
    m=~np.isnan(im[...,0]); yy,xx=np.nonzero(m); uv=np.c_[(xx+.5)/size*(u1-u0)+u0,(yy+.5)/size*(v1-v0)+v0]; out_=np.full((size,size,3),.3); out_[m]=np.clip(col(pos[m],uv),0,1); return out_
def split(f):
    p=f.parts[0]; h=(p.W[:,[i for b_,i in BI.items() if b_ in('head','jaw') or b_.startswith(('neck','oris','levator','special','risorius','orbicularis','temporalis','oculi','eye','tongue'))]].sum(1)>.5)[p.T].all(1)
    def cutp(T,n): k,i=np.unique(T,return_inverse=True); return Part(n,p.P[k],i.reshape(-1,3),p.W[k],p.C[k],p.UV[k])
    f.parts[0]=cutp(p.T[~h],'peau'); f.parts[0].UV*=0; q=cutp(p.T[h],'peau visage'); f.parts.append(q); return q
at_=np.ones((512,1024,3))
box=lambda p:np.r_[p.UV.min(0)-.004,p.UV.max(0)+.004]
def slot(p,bx,x,y,size): p.UV=((p.UV-bx[:2])/(bx[2:]-bx[:2])*size+[x,y])/[1024,512]; p.C=np.ones((len(p.P),3)); p.tex=1
bx=np.array([0,0,1.,1.]); base=sample('outfit_male_casualsuit03_solid.jpg',sh_.UV).mean(); at_[:512,:512]=bake(sh_,bx,512,lambda P,uv:camo(P)*np.clip(lum('outfit_male_casualsuit03_solid.jpg',uv,base),.7,1.2)[:,None]); slot(sh_,bx,0,0,512)
for f,cf,y in ((a,acol,0),(b,bcol,256)):
    p=split(f); bx=box(p); zero=np.zeros(1,int); I=int(np.argmax(f.V[:,1])); at_[y:y+256,512:768]=bake(p,bx,256,lambda P,uv:cf(P,uv,None,np.full(len(P),I))); slot(p,bx,512,y,256)
for f in FIG:
    for p in f.parts:
        if not p.tex: p.UV[:]=[900/1024,.5]
Image.fromarray((at_[::-1]*255).astype('u1')).save('../../src/assets/room/kiss.webp',quality=88,method=6)
print('barbe',a.J['eye.L'],a.J['head'])
