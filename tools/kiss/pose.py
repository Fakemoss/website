from couple import *
import time
def solve(f,R,Gl):
    J=f.J; par={x['name']:x['parent'] for x in BM['bones']}; M={}
    def get(n):
        if n in M: return M[n]
        G=get(par[n]) if par[n] else np.eye(4); h=J[n]; r=np.eye(4); r[:3,:3]=R.get(n,np.eye(3)) if n not in Gl else G[:3,:3].T@Gl[n]; r[:3,3]=h-r[:3,:3]@h; M[n]=G@r; return M[n]
    return np.array([get(x['name']) for x in BM['bones']]),M
at=lambda M,n,p:(M[n]@np.r_[p,1])[:3]
def basis(d,n): d=un(d); n=un(np.asarray(n)-np.dot(n,d)*d); return np.c_[d,n,np.cross(d,n)]
def arm(f,R,Gl,s,T,hint,hd,hn):
    A_,M=solve(f,R,Gl); J=f.J; S,E,Wr=J['upperarm01.'+s],J['lowerarm01.'+s],J['wrist.'+s]; S1=at(M,'upperarm01.'+s,S); l1,l2=np.linalg.norm(E-S),np.linalg.norm(Wr-E); d=T-S1; D=min(np.linalg.norm(d),(l1+l2)*.985); u=un(d); h=un(hint-np.dot(hint,u)*u); c=(l1*l1+D*D-l2*l2)/(2*l1*D); E1=S1+u*l1*c+h*l1*np.sqrt(max(0,1-c*c)); W1=S1+u*D
    n0=np.cross(E-S,Wr-E); n1=np.cross(E1-S1,W1-E1); Gl['upperarm01.'+s]=basis(E1-S1,n1)@basis(E-S,n0).T; Gl['lowerarm01.'+s]=basis(W1-E1,n1)@basis(Wr-E,n0).T
    F=J['finger3-1.'+s]-Wr; pn=np.cross(J['finger2-1.'+s]-Wr,J['finger5-1.'+s]-Wr); pn=pn if np.dot(pn,[(-1 if s=='L' else 1),-1,0])>0 else -pn; Gl['wrist.'+s]=basis(hd,hn)@basis(F,pn).T; Gl['lowerarm02.'+s]=blend(Gl['lowerarm01.'+s],Gl['wrist.'+s],un(W1-E1)); return un(pn)
def blend(A,B,ax):
    Q=B@A.T; t=np.arctan2(np.dot(ax,[Q[2,1]-Q[1,2],Q[0,2]-Q[2,0],Q[1,0]-Q[0,1]]),np.trace(Q)-np.dot(ax,Q@ax)*1.); return rot(ax,np.degrees(t)*.5)@A
def curl(f,R,s,pn,deg,thumb=10):
    for k in range(2,6):
        for j in (1,2,3):
            n=f'finger{k}-{j}.{s}'; d=un(f.J[f'finger{k}-{min(j+1,3)}.{s}']-f.J[f'finger{k}-{min(j,2)}.{s}']); R[n]=rot(np.cross(d,pn),deg*(.7 if j==1 else 1))
YA,YB=rot(Y,78),rot(Y,-78) # A regarde vers la droite, B vers la gauche, un peu ouverts vers la porte
mix=lambda a_,b_,t:np.asarray(a_,float)*(1-t)+np.asarray(b_,float)*t
def compose(turn=0.,lean=0.,hb=0.,ha=0.):
    Ra={'spine05':rot(X,3+lean),'spine03':rot(X,2),'spine01':rot(X,3),'neck01':rot(X,7),'neck02':rot(X,3),'head':rot(Z,14+turn)@rot(X,-9)@rot(Y,-3)}
    Rb={'spine05':rot(X,1-lean*.6),'spine03':rot(X,1),'spine01':rot(X,3),'neck01':rot(X,5),'neck02':rot(X,4),'head':rot(Z,13+turn*.8)@rot(X,-4)@rot(Y,6)}
    for R,p in ((Ra,(-3,-8)),(Rb,(-9,-4))):
        for s,g in (('L',-1),('R',1)):
            q=p[0] if s=='L' else p[1]; R['upperleg01.'+s]=rot(Z,g*6)@rot(X,-q-3); R['lowerleg01.'+s]=rot(X,abs(q)*.9+2); R['foot.'+s]=rot(X,-abs(q)*.9+q+1)@rot(Z,-g*5)
    Ga,Gb={},{}; out=[]
    lip=lambda f,M:np.mean([at(M,'head',f.V[i]) for i in LIP],0)
    Ma,Mb=solve(a,Ra,Ga)[1],solve(b,Rb,Gb)[1]; ta=-YA@lip(a,Ma); tb=-YB@lip(b,Mb); ta[0]+=.06; tb[0]-=.06; tb[1]=ta[1]=0; dy=(YA@lip(a,Ma))[1]-(YB@lip(b,Mb))[1]; tb[1]=dy; SB=.978; YS=YB*SB; l=YB@lip(b,Mb)+tb; tb=l-YS@lip(b,Mb)
    inA=lambda p:YA.T@(np.asarray(p,float)-ta); inB=lambda p:YB.T@(np.asarray(p,float)-tb)/SB; wa=lambda n,p:YA@at(Ma,n,p)+ta; wb=lambda n,p:YS@at(Mb,n,p)+tb
    e=wa('head',(a.V[EARR])); th=Ma
    pn=arm(b,Rb,Gb,'L',inB(e+mix([.8,-.8,.8],[.74,0.,.62],hb)),YB.T@un([.25,-1,.8]),YB.T@un(mix([-.62,1,-.1],[-.5,1,-.02],hb)),YB.T@un([-.3,.05,-1])); curl(b,Rb,'L',pn,9)
    c=wb('spine04',b.J['spine04']); pn=arm(a,Ra,Ga,'R',inA(c+mix([-.25,.2,1.72],[.0,1.5,1.72],ha)),YA.T@un([-.55,-1,.75]),YA.T@un(mix([1,.12,-.28],[1,.5,-.32],ha)),YA.T@un([-.2,-.05,-1])); curl(a,Ra,'R',pn,17)
    c=wb('spine01',b.J['spine01']); pn=arm(a,Ra,Ga,'L',inA(c+[1.2,-.9,-1.25]),YA.T@un([-.4,-1,-.8]),YA.T@un([.12,.35,1]),YA.T@un([-1,0,.2])); curl(a,Ra,'L',pn,16)
    c=wa('spine01',a.J['spine01']); pn=arm(b,Rb,Gb,'R',inB(c+[-1.3,-.5,-1.25]),YB.T@un([.4,-1,-.8]),YB.T@un([-.12,.35,1]),YB.T@un([1,0,.2])); curl(b,Rb,'R',pn,16)
    return (solve(a,Ra,Ga)[0],YA,ta),(solve(b,Rb,Gb)[0],YS,tb)
Vb=BASE; e=a.J['eye.L']; fr=[i for i in np.unique(fs[okf]) if abs(a.V[i,0])<.06 and abs(a.V[i,1]-(e[1]-.68))<.1]; z=max(a.V[i,2] for i in fr); LIP=[i for i in fr if a.V[i,2]>z-.08]
hv=np.unique(fs[okf]); hv=hv[(a.V[hv,1]>6.5)]; EARR=hv[np.argmin(a.V[hv,0])]
def merge(L=.28):
    P=[];T=[];C=[];Wt=[];F=[];UV=[];o=0
    for k,f in enumerate(FIG):
        for p in f.parts:
            divide(p,.16 if p.n in('cargo','rabat2') else 9 if p.tex or len(p.P)>400 else .5)
            P.append(p.P);T.append(p.T+o);C.append(p.C);Wt.append(p.W);UV.append(p.UV);F.append(np.full(len(p.P),k));o+=len(p.P)
    return map(np.concatenate,(P,T,C,Wt,F,UV))
def place(P,Wt,F,ps):
    Q=np.zeros_like(P)
    for k in (0,1): m=F==k; A_,Yw,t=ps[k]; Q[m]=skin(P[m],Wt[m],A_)@Yw.T+t
    return Q
def ao(Q,N,T,n=72,far=7.):
    m=trimesh.Trimesh(Q,T,process=False); r=np.random.RandomState(1); k=np.arange(n)+.5; ph=np.arccos(np.sqrt(1-k/n)); th=np.pi*(1+5**.5)*k; H=np.c_[np.cos(th)*np.sin(ph),np.sin(th)*np.sin(ph),np.cos(ph)]
    h=np.where(abs(N[:,:1])<.9,[[1.,0,0]],[[0,1.,0]]); u=np.cross(N,h); u/=np.maximum(np.linalg.norm(u,axis=1,keepdims=True),1e-9); v=np.cross(N,u); s=np.zeros(len(Q))
    for d in H: D=u*d[0]+v*d[1]+N*d[2]; loc=m.ray.intersects_first(Q+N*.05,D); s+=loc<0
    return s/n
