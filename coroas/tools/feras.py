"""Gera os protótipos anteriores ao Meshy, em metros, frente +Z.
Python 3 com numpy, scikit-image e fast-simplification. Execute na pasta coroas.
Os GLB prontos são versionados e não precisam de Python no aparelho.
"""
import json, struct, math, pathlib
import numpy as np
from skimage.measure import marching_cubes
from fast_simplification import simplify

out=pathlib.Path('build/feras-prototipo')
out.mkdir(parents=True,exist_ok=True)
def rig(name):
    global parts,bones,meshes,beast,rand
    parts=[];bones={};meshes=[];beast=name;rand=np.random.default_rng(223)
def bone(name,parent,p):
    bones[name]=(parent,np.array(p,dtype=float))
def oval(b,p,r,tilt=0):
    parts.append((b,np.array(p),np.array(r),tilt))
def span(b,p,q,r):
    a=np.array(p);d=np.array(q)-a
    oval(b,a+.5*d,(r,np.linalg.norm(d)*.5+r*.6,r),math.atan2(d[2],d[1]))
def color(hex):
    return np.array([(hex>>16)&255,(hex>>8)&255,hex&255])/255
def add(v,f,C,b):
    B=np.zeros((len(v),len(bones)))
    B[:,list(bones).index(b)]=1
    meshes.append((np.array(v),np.array(f),np.broadcast_to(C,(len(v),3)),B))
def tube(b,path,radii,shade,n=9):
    path=np.array(path);v=[];f=[];C=[]
    for i,p in enumerate(path):
        tangent=path[min(i+1,len(path)-1)]-path[max(0,i-1)]
        tangent/=np.linalg.norm(tangent)
        axis=np.cross(tangent,[0,0,1] if abs(tangent[2])<.85 else [0,1,0])
        axis/=np.linalg.norm(axis)
        axis2=np.cross(tangent,axis)
        for j in range(n):
            a=2*math.pi*j/n
            v.append(p+radii[i]*(axis*math.cos(a)+axis2*math.sin(a)))
            C.append(color(shade)*(.7+i*.36/(len(path)-1)))
            if i:
                k=i*n+j; l=i*n+(j+1)%n
                f.extend([[k-n,l-n,l],[k-n,l,k]])
    add(v,f,C,b)
def detail(b,p,r,shade,n=12):
    v=[];f=[]
    for i in range(8):
        th=math.pi*i/7
        for j in range(n):
            a=math.pi*2*j/n
            v.append(np.array(p)+np.array(r)*[math.sin(th)*math.cos(a),math.cos(th),math.sin(th)*math.sin(a)])
            if i:
                k=i*n+j;l=i*n+(j+1)%n
                f.extend([[k-n,k,l],[k-n,l,l-n]])
    add(v,f,color(shade),b)
def sculpture(mn,mx,step,budget,blend):
    # União suave e pesos por distância aos volumes anatômicos.
    xyz=np.ogrid[tuple(slice(a,b,step) for a,b in zip(mn,mx))]
    def sdf(x,y,z,c,r,t):
        x=x-c[0];y=y-c[1];z=z-c[2]
        co,si=np.cos(t),np.sin(t)
        if not t:Y,Z=y,z
        else:Y,Z=co*y+si*z,-si*y+co*z
        return (np.sqrt((x/r[0])**2+(Y/r[1])**2+(Z/r[2])**2)-1)*min(r)
    field=100
    for _,c,r,t in parts:
        d=sdf(*xyz,c,r,t)
        field=np.minimum(field,d)-np.maximum(blend-abs(field-d),0)**2/(4*blend)
    if beast=='golem':
        x,y,z=xyz
        field+=.022*np.sin(24*x+7*y)*np.sin(19*y+3*z)*np.cos(21*z+x)+.024*np.sin(13*x+11*z)*np.cos(13*y)
    V,F,_,_=marching_cubes(field,0,spacing=(step,)*3,allow_degenerate=False)
    V,F=simplify(np.array(V,dtype=np.float64),np.array(F,dtype=np.int32),target_count=budget)
    V+=mn
    x,y,z=V.T
    B=np.zeros((len(V),len(bones)))
    for b,c,r,t in parts:
        w=np.exp(-sdf(x,y,z,c,r,t)/(.033 if beast!='golem' else .045))
        j=list(bones).index(b)
        B[:,j]=np.maximum(B[:,j],w)
    C=np.zeros_like(V)
    def paint(k,m):
        m=np.clip(m,0,1)
        C[:]=C*(1-m[:,None])+color(k)*m[:,None]
    if beast=='golem':
        C[:]=color(0x595750)
        vein=np.sin(x*8+y*5+z*6)+np.cos(11*z-y*9+x*7)
        paint(0xa09886,.3+.32*vein)
        paint(0x253038,.8-np.abs(vein)*4)
        paint(0x678038,(y-2.35)*1.9+vein*.33)
        paint(0x303640,1-y*2)
    elif beast=='boar':
        C[:]=color(0x59352a)
        paint(0x986042,.5+np.sin(z*6+x*2)*.35)
        paint(0x301e1b,(y-1.18)*3)
        paint(0x221d20,(.6-y)*2.8)
        paint(0x412827,(z-.98)*5)
        paint(0xb78062,(z-1.45)*7)
        paint(0xc2976d,(np.sin(y*13+z*9)+.45)*.45*np.clip((z-.92)*9,0,1))
    else:
        C[:]=color(0x743e24)
        paint(0xbb8050,(y-1.13)*1.6+np.cos(z*5)*.17)
        paint(0x39231c,(.95-y)*1.45)
        paint(0x553221,(z-1.07)*4)
        paint(0xd4aa74,(z-1.41)*6)
        paint(0xe6c28f,(.16-abs(y-1.22))*6*np.clip((z-.74)*4,0,1))
    C*=np.clip(rand.normal(1,.115,(len(V),1)),.65,1.3)
    # Orientação externa verificada por volume assinado.
    if (V[F[:,0]]*np.cross(V[F[:,1]],V[F[:,2]])).sum()<0:F=F[:,::-1]
    meshes.append((V,F,C,B))
    if beast!='golem':
        # Mechas direcionadas nas espáduas, flancos e crina.
        for j,(p,c) in enumerate(zip(V,C)):
            a,h,d=p
            if d>1.11 or h<.62 or abs(a)<.23 and h<1.4:continue
            ridge=beast=='boar' and h>1.36 and abs(a)<.16
            if not ridge and rand.random()>.6:continue
            size=rand.uniform(.06,.16)*(.8 if beast=='boar' else 1)
            delta=np.array([a*.12,.13 if ridge else -.095,-size])
            side=np.array([.028 if ridge else 0,0 if ridge else .024,.018])
            v=np.array([p-side,p+side,p+delta])
            meshes.append((v,np.array([[0,1,2],[2,1,0]]),np.array([c*.8,c*.8,c*1.18]),np.tile(B[j],(3,1))))
def animal(name):
    rig(name);bear=name=='bear'
    bone('body',None,[0,1.03,0]);bone('neck','body',[0,1.23,.59])
    bone('head','neck',[0,1.35 if bear else 1.02,1.03]);bone('jaw','head',[0,1.21 if bear else .78,1.19])
    bone('tail','body',[0,1.00,-.9])
    oval('body',[0,1.04,.21],[.52,.65,.93])
    oval('body',[0,.98,-.42],[.435,.475,.73])
    oval('body',[0,1.06,-.78],[.44,.48,.41])
    oval('neck',[0,1.25,.61],[.49,.62 if bear else .48,.54],-.3)
    if bear:
        oval('neck',[0,1.37,.94],[.39,.4,.55])
        oval('head',[0,1.42,1.24],[.386,.365,.4])
        oval('head',[0,1.33,1.57],[.227,.18,.28])
        oval('jaw',[0,1.175,1.54],[.185,.082,.245])
        oval('tail',[0,1.15,-1.12],[.12,.13,.18])
    else:
        oval('neck',[0,1.01,.96],[.425,.46,.55])
        oval('head',[0,.97,1.27],[.33,.34,.39],-.4)
        oval('head',[0,.835,1.57],[.2,.17,.37],-.3)
        oval('jaw',[0,.67,1.47],[.2,.11,.33])
    for s,l in [(-1,'L'),(1,'R')]:
        x=s*.32
        for fore in [True,False]:
            b=('f' if fore else 'h')+l
            z=.62 if fore else -.73
            a=[x,1.13,z];k=[x,.54,z+(-.15 if fore else .13)]
            d=[x,.2,z+(.02 if fore else -.06)]
            bone(b,'body',a);bone(b+'K',b,k);bone(b+'P',b+'K',d)
            oval(b,[x,1,z],[.265 if bear else .215,.525,.335 if bear else .295],.12 if fore else -.18)
            span(b,a,k,.23 if bear else .17)
            span(b+'K',k,d,.146 if bear else .092)
            oval(b+'P',[x,.131,d[2]+.085],[.17 if bear else .115,.122,.235 if bear else .142])
            for j in range(4 if bear else 2):
                xx=x+(j-(1.5 if bear else .5))*(.068 if bear else .09)
                zz=d[2]+(.25 if bear else .18)
                detail(b+'P',[xx,.082,zz],[.05,.067,.104],0x261918,7)
                if bear:tube(b+'P',[[xx,.095,zz+.05],[xx,.08,zz+.138],[xx,.046,zz+.172]],[.023,.016,.001],0xddc7a0,6)
        if bear:
            oval('head',[s*.28,1.687,1.18],[.136,.147,.116])
            detail('head',[s*.288,1.713,1.252],[.09,.099,.055],0x321c18)
        else:
            oval('head',[s*.247,1.247,1.031],[.14,.208,.092],-.55)
            tube('head',[[s*.245,1.29,1.02],[s*.338,1.412,.936],[s*.369,1.52,.838]],[.132,.085,.002],0x432622)
            tube('jaw',[[s*.123,.68,1.62],[s*.245,.689,1.71],[s*.322,.769,1.75],[s*.354,.913,1.753],[s*.355,1.026,1.735]],[.071,.066,.049,.026,.001],0xffefba,10)
        ey=[s*(.217 if bear else .238),1.497 if bear else 1.057,1.555 if bear else 1.493]
        detail('head',ey,[.066,.052,.061],0x140e09)
        detail('head',np.array(ey)+[s*.017,.006,.047],[.023,.017,.012],0xffcc65)
    if not bear:
        tube('tail',[[0,1.1,-1.09],[0,1,-1.31],[0,.76,-1.35],[0,.61,-1.30]],[.05,.044,.029,.017],0x442b21)
        detail('tail',[0,.62,-1.31],[.064,.12,.066],0x201916)
    z=1.815 if bear else 1.91;y=1.39 if bear else .819
    detail('head',[0,y,z],[.15,.098 if bear else .141,.081],0x251921 if bear else 0x975852)
    for s in [-1,1]:detail('head',[s*.064,y,z+.071],[.029,.039,.018],0x150d10)
    detail('jaw',[0,1.211 if bear else .72,1.58],[.19,.044,.22],0x291014)
    sculpture([-.81,-.09,-1.48],[.81,2.02,2.08],.033,6700,.074)
def golem():
    rig('golem')
    bone('body',None,[0,1.25,0]);bone('neck','body',[0,1.94,.02]);bone('head','neck',[0,2.42,.22])
    oval('body',[0,1.38,0],[.60,.43,.46])
    oval('body',[0,1.84,.02],[.52,.56,.412])
    oval('neck',[0,2.25,.02],[.91,.623,.589])
    oval('neck',[0,2.53,-.28],[.78,.44,.49])
    oval('head',[0,2.56,.48],[.415,.444,.32])
    oval('head',[0,2.37,.58],[.29,.28,.23])
    for s,l in [(-1,'L'),(1,'R')]:
        bone('f'+l,'neck',[s*.895,2.34,0])
        bone('f'+l+'K','f'+l,[s*1.26,1.66,.113])
        bone('f'+l+'P','f'+l+'K',[s*1.30,.959,.45])
        bone('h'+l,'body',[s*.375,1.364,0])
        bone('h'+l+'K','h'+l,[s*.46,.696,.12])
        bone('h'+l+'P','h'+l+'K',[s*.50,.213,0])
        oval('f'+l,[s*.985,2.398,0],[.534,.562,.56])
        oval('f'+l,[s*1.18,1.999,-.03],[.361,.487,.39])
        oval('f'+l+'K',[s*1.27,1.641,.138],[.294,.29,.334])
        oval('f'+l+'K',[s*1.32,1.34,.324],[.407,.521,.463],-.41)
        oval('f'+l+'P',[s*1.31,.821,.531],[.41,.359,.419])
        for j in range(3):
            oval('f'+l+'P',[s*(1.102+.192*j),.717,.779],[.114,.215,.20])
        oval('h'+l,[s*.37,1.039,-.058],[.343,.437,.363])
        oval('h'+l+'K',[s*.46,.688,.125],[.281,.263,.279])
        oval('h'+l+'K',[s*.49,.42,.004],[.294,.29,.285])
        oval('h'+l+'P',[s*.493,.204,.111],[.355,.218,.51])
        # Cristais de âmbar nas espáduas, fendas luminosas nos punhos.
        for j in range(3):
            x=s*(.75+j*.27);z=-.16+j*.08
            tube('f'+l,[[x,2.68,z],[x+s*.13,2.965,z-.09],[x+s*.28,3.2+.18*(j%2),z-.21]],[.18,.155,.001],0xffa12c,5)
        detail('head',[s*.159,2.57,.774],[.118,.048,.084],0xffc348)
        oval('head',[s*.202,2.683,.691],[.226,.082,.148])
        for joint,y,z,x in [('f'+l+'K',1.578,.18,1.28),('h'+l+'K',.70,.11,.45)]:
            detail(joint,[s*x,y,z],[.323,.089,.328],0xff8718)
    tube('neck',[[0,1.722,.445],[0,2.01,.609],[0,2.249,.565]],[.002,.215,.001],0xffb026,6)
    sculpture([-1.96,-.14,-.96],[1.96,3.32,1.26],.046,7800,.015)
def save():
    v=[];f=[];c=[];b=[];n=0
    for V,F,C,B in meshes:
        v.append(V);f.append(F+n);c.append(C);b.append(np.pad(B,((0,0),(0,len(bones)-B.shape[1]))) if B.shape[1]!=len(bones) else B);n+=len(V)
    V=np.vstack(v);F=np.vstack(f);B=np.vstack(b);C=np.vstack(c)
    ids=np.argsort(-B,axis=1)[:,:4]
    weights=np.take_along_axis(B,ids,axis=1)
    weights/=weights.sum(axis=1,keepdims=True)
    views=[];accessors=[];nodes=[];binary=bytearray()
    def attr(array,kind='VEC3',dtype='<f4',normal=False):
        data=np.ascontiguousarray(array,dtype=dtype)
        meta=dict(bufferView=len(views),count=len(data),componentType={'<f4':5126,'u1':5121,'<u2':5123}[dtype],type=kind)
        if not accessors:meta.update(min=data.min(axis=0).tolist(),max=data.max(axis=0).tolist())
        if normal:meta['normalized']=True
        accessors.append(meta)
        views.append(dict(buffer=0,byteOffset=len(binary),byteLength=data.nbytes))
        binary.extend(data.tobytes());binary.extend(bytes(-len(binary)%4))
        return len(accessors)-1
    attrs=dict(POSITION=attr(V),COLOR_0=attr(np.column_stack((np.clip(C,0,1)**2.2,np.ones(n)))*255,'VEC4','u1',True),JOINTS_0=attr(ids,'VEC4','u1'),WEIGHTS_0=attr(weights,'VEC4'))
    # Normais suavizadas, com faces duplas das mechas orientadas para fora.
    a,b,c=V[F[:,0]],V[F[:,1]],V[F[:,2]]
    norm=np.cross(b-a,c-a);N=np.zeros_like(V)
    for k in range(3):np.add.at(N,F[:,k],norm)
    short=np.linalg.norm(N,axis=1)<1e-8
    N[short]=V[short]-[0,1,0]
    N/=np.maximum(1e-8,np.linalg.norm(N,axis=1,keepdims=True))
    attrs['NORMAL']=attr(N)
    primitive=dict(attributes=attrs,indices=attr(F.flatten(),'SCALAR','<u2'),material=0)
    matrices=[]
    for boneName,(parent,p) in bones.items():
        if parent:nodes[list(bones).index(parent)].setdefault('children',[]).append(len(nodes))
        nodes.append(dict(name=boneName,translation=(p-(bones[parent][1] if parent else 0)).tolist()))
        m=np.eye(4);m[:3,3]=-p;matrices.append(m.T.flatten())
    skin=dict(joints=list(range(len(nodes))),inverseBindMatrices=attr(matrices,'MAT4'),skeleton=0)
    nodes.append(dict(name=beast,mesh=0,skin=0))
    mat=dict(doubleSided=True,pbrMetallicRoughness=dict(metallicFactor=0,roughnessFactor=.84))
    doc=dict(asset=dict(version='2.0',generator='Tres Coroas'),scene=0,scenes=[dict(nodes=[0,len(nodes)-1])],nodes=nodes,skins=[skin],meshes=[dict(primitives=[primitive])],materials=[mat],buffers=[dict(byteLength=len(binary))],bufferViews=views,accessors=accessors)
    raw=json.dumps(doc,separators=(',',':')).encode();raw+=b' '*(-len(raw)%4)
    (out/(beast+'.glb')).write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(raw)+len(binary),len(raw),b'JSON')+raw+struct.pack('<I4s',len(binary),b'BIN\0')+binary)
    print(beast,n,len(F))
for n in ['boar','bear','golem']:
    if n=='golem':golem()
    else:animal(n)
    save()
