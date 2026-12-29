import gzip,struct,json,numpy as np
import os
A=os.environ['ARA3D_ASSETS'].rstrip('/')+'/' # le dossier `assets` du paquet npm ara3d-data
def load(f):
    b=gzip.open(A+f).read(); n=struct.unpack('<I',b[4:8])[0]; h=json.loads(b[8:8+n]); s=(8+n+3)//4*4; T=dict(Uint32Array='<u4',Float32Array='<f4',Uint8Array='u1',Uint16Array='<u2',Int16Array='<i2',Int32Array='<i4',Int8Array='i1')
    return h['meta'],{a['name']:np.frombuffer(b,T[a['type']],a['length'],s+a['offset']) for a in h['arrays']}
BM,BA=load('base.pack'); TM,TA=load('targets.pack'); BASE=BA['positions'].reshape(-1,3).astype(float); NV=len(BASE)
def target(name):
    s,n,q=TM['targets'][name]; i=np.add.accumulate(TA['idx'][s:s+n].astype(np.int64))
    g=lambda c:np.cumsum(TA[c+'lo'][s:s+n].astype(int)|(TA[c+'hi'][s:s+n].astype(int)<<8)).astype(np.uint16).view(np.int16)*q
    return i,np.c_[g('x'),g('y'),g('z')]
def shape(w):
    V=BASE.copy()
    for k,x in w.items():
        i,d=target(k); np.add.at(V,i,d*x)
    return V
def fit(kind,V):
    m,a=load('proxies/'+kind+'.pack'); r=a['refs'].reshape(-1,3); w=a['weights'].reshape(-1,3); o=a['offsets'].reshape(-1,3).copy()
    if m.get('scale'):
        for c,(i,j,k) in enumerate(m['scale']): o[:,c]*=abs(V[int(i),c]-V[int(j),c])/k
    P=(V[r]*w[:,:,None]).sum(1)+o
    return m,a,P,r,w
def tris(a):
    fs=a['faceSizes'] if 'faceSizes' in a else np.full(len(a['faceVerts'])//4,4); s=np.r_[0,np.cumsum(fs.astype(int))]; fv=a['faceVerts'].astype(int); fu=a['faceUVs'].astype(int); T=[];U=[]
    for n in (3,4):
        k=s[:-1][fs==n]
        for q in ([0,1,2],[0,2,3])[:n-2]: T.append(np.c_[fv[k+q[0]],fv[k+q[1]],fv[k+q[2]]]); U.append(np.c_[fu[k+q[0]],fu[k+q[1]],fu[k+q[2]]])
    return np.concatenate(T),np.concatenate(U)
def weights():
    nb=len(BM['bones']); W=np.zeros((NV,nb)); o=BA['wOff']
    v=np.repeat(np.arange(NV),np.diff(o)); np.add.at(W,(v,BA['wBone'].astype(int)),BA['wVal']); return W/np.maximum(W.sum(1,keepdims=True),1e-9)
W=weights(); BI={b['name']:i for i,b in enumerate(BM['bones'])}
def rot(axis,deg):
    a=np.asarray(axis,float); a/=np.linalg.norm(a); t=np.radians(deg); K=np.array([[0,-a[2],a[1]],[a[2],0,-a[0]],[-a[1],a[0],0]]); return np.eye(3)+np.sin(t)*K+(1-np.cos(t))*K@K
def pose(V,R):
    """R : rotation monde (dans la pose de repos) par os, composée avec celle du parent."""
    J={b['name']:V[BM['joints'][b['head']]].mean(0) for b in BM['bones']}; par={b['name']:b['parent'] for b in BM['bones']}; M={}
    def get(n):
        if n in M: return M[n]
        G=get(par[n]) if par[n] else np.eye(4); r=np.eye(4); r[:3,:3]=R.get(n,np.eye(3)); h=J[n]; r[:3,3]=h-r[:3,:3]@h; M[n]=G@r; return M[n]
    A=np.array([get(b['name']) for b in BM['bones']]); return A,J
def skin(P,WP,A):
    H=np.c_[P,np.ones(len(P))]; return np.einsum('vb,bij,vj->vi',WP,A[:,:3],H,optimize=True)
def wfit(r,w): return np.clip((W[r]*w[:,:,None]).sum(1),0,None)/np.maximum(np.clip((W[r]*w[:,:,None]).sum(1),0,None).sum(1,keepdims=True),1e-9)
MALE=lambda mus='averagemuscle',wei='averageweight',f=1.: {'macrodetails/caucasian-male-young':1.,f'macrodetails/universal-male-young-{mus}-{wei}':f}
def out(path,parts):
    H=[];B=b''
    for name,P,T,uv,U,tex,opt in parts:
        p=P[T].reshape(-1,3).astype('<f4'); u=uv.reshape(-1,2)[U].reshape(-1,2).astype('<f4')
        e1=P[T[:,1]]-P[T[:,0]]; e2=P[T[:,2]]-P[T[:,0]]; f=np.cross(e1,e2); N=np.zeros_like(P); [np.add.at(N,T[:,i],f) for i in range(3)]; N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9); n=N[T].reshape(-1,3).astype('<f4')
        H.append(dict(name=name,n=len(p),at=len(B),tex=tex,**opt)); B+=p.tobytes()+n.tobytes()+u.tobytes()
    open(path+'.bin','wb').write(B); json.dump(H,open(path+'.json','w'))
