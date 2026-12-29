# À lancer dans ce dossier : ARA3D_ASSETS=… python exporter.py (numpy, scipy, trimesh, embreex, pillow).
from pose import *
P,T,C,Wt,F,UV=merge(); Q=place(P,Wt,F,compose()); N=normals(Q,T); K=.1085; fl=Q[:,1].min(); a_=ao(Q,N,T,48)
DD=[place(P,Wt,F,compose(**k))-Q for k in (dict(turn=5.),dict(lean=1.6),dict(hb=1.),dict(ha=1.))]; print('mouvements',[np.linalg.norm(d,axis=1).max().round(2) for d in DD])
G=[(x,y,z) for x in (-5.5,-2.5,0,2.5,5.5) for y in (7.2,5.4) for z in (6.5,11,20,34)]; ok=np.zeros(len(T),bool)
for R_ in (Q,Q+DD[2],Q+DD[3]):
    m=trimesh.Trimesh(R_,T,process=False)
    for w in ([1/3]*3,[.6,.2,.2],[.2,.2,.6]):
        p=(R_[T]*np.array(w)[:,None]).sum(1)
        for c in G[::1 if R_ is Q else 3]: c=np.array(c,float); hit=m.ray.intersects_first(np.tile(c,(len(p),1)),p-c); ok[hit[hit>=0]]=True
v=np.zeros(len(Q),bool); v[T[ok]]=True; ok|=v[T].sum(1)>=2; T=T[ok]; u,T=np.unique(T,return_inverse=True); T=T.reshape(-1,3)
S=lambda a:a[u]; q=S(Q)*K; q[:,1]-=fl*K; print('sommets',len(u),'triangles',len(T),'hauteur',q.max(0),q.min(0))
c=S(C)**2.2; h=lambda a,t:np.ascontiguousarray(a).astype(t).T.tobytes(); hd=np.array([len(u),len(T)],'<u4').tobytes(); mx=[abs(d).max() for d in DD]; sc=np.array([x*K/127 for x in mx],'<f4').tobytes()
B=hd+sc+h(np.round(q*8000),'<i2')+h(np.round(S(UV)*65535),'<u2')+h(np.round(T),'<u2' if len(u)<65536 else '<u4')+h(np.round(S(N)*127),'i1')+h(np.round(np.c_[np.clip(c,0,1)*255,S(a_)*255]),'u1')+b''.join(h(np.round(S(d)/x*127),'i1') for d,x in zip(DD,mx))
import gzip; open('../../src/assets/room/kiss.bin','wb').write(gzip.compress(B,9,mtime=0)); print(len(B),len(gzip.compress(B)))
