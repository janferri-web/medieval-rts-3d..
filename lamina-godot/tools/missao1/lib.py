import numpy as np, heapq, math
B=np.load('/tmp/claude-0/s/871126873025/scratchpad/B.npy'); H=np.load('/tmp/claude-0/s/871126873025/scratchpad/H.npy')
def ij(x,z): return int((x+200)/0.5), int((z+215)/0.5)
def b(x,z):
    i,j=ij(x,z); return int(B[j,i])
def h(x,z):
    fx=x+200; fz=z+215; i=int(fx); j=int(fz); u=fx-i; v=fz-j
    return float(H[j,i]*(1-u)*(1-v)+H[j,i+1]*u*(1-v)+H[j+1,i]*(1-u)*v+H[j+1,i+1]*u*v)
def segok(a,c):
    n=int(math.dist(a,c)/0.25)+1; bad=[]
    for k in range(n+1):
        t=k/n; x=a[0]+(c[0]-a[0])*t; z=a[1]+(c[1]-a[1])*t
        if b(x,z)!=0: bad.append((round(x,1),round(z,1),b(x,z)))
    return bad
def astar(a,c,allow=(0,)):
    s=ij(*a); g=ij(*c)
    W=np.isin(B,allow)
    dist={s:0}; pq=[(0,0,s)]; prev={}
    while pq:
        f,d,u=heapq.heappop(pq)
        if u==g: break
        if d>dist.get(u,1e18): continue
        for di in(-1,0,1):
            for dj in(-1,0,1):
                if di==dj==0: continue
                v=(u[0]+di,u[1]+dj)
                if not(0<=v[0]<800 and 0<=v[1]<900) or not W[v[1],v[0]]: continue
                nd=d+(0.7071 if di and dj else 0.5)
                if nd<dist.get(v,1e18):
                    dist[v]=nd; prev[v]=u
                    hh=math.dist(v,g)*0.5
                    heapq.heappush(pq,(nd+hh,nd,v))
    if g not in dist: return None,None
    path=[g]
    while path[-1]!=s: path.append(prev[path[-1]])
    return dist[g],[(i*0.5-200+0.25,j*0.5-215+0.25) for i,j in path[::-1]]
def plen(p): return sum(math.dist(p[k],p[k+1]) for k in range(len(p)-1))
import json as _j
_R=_j.load(open('/home/user/medieval-rts-3d../lamina-godot/data/floresta/regiao.json'))
OBS=_R['terreno']['obstaculos']
def tree(x,z,m=0.4):
    for o in OBS:
        if abs(o['x']-x)<6 and abs(o['z']-z)<6 and math.hypot(o['x']-x,o['z']-z)<o['r']+m: return o
    return None
def ok(x,z): return b(x,z)==0 and tree(x,z) is None
