# fit-g2.py: fit the browser superellipse corner to Figma's corner smoothing (see README.md)
import math
def rad(d): return d*math.pi/180
def corner(R,s,budget):
    p=(1+s)*R; s=max(0,min(s,budget/R-1)); p=min(p,budget)
    arcM=90*(1-s); arcL=math.sin(rad(arcM/2))*R*math.sqrt(2); alpha=(90-arcM)/2
    p34=R*math.tan(rad(alpha/2)); beta=45*s; c=p34*math.cos(rad(beta)); d=c*math.tan(rad(beta))
    b=(p-arcL-c-d)/3; a=2*b
    return a,b,c,d,p,arcL
def figma_pts(R,s):
    # top-right corner of a big box, corner at (0,0); edge along y=0 going +x... use local coords:
    # start at (-p,0) moving +x, end at (0,p)... build like the path: from (W-p,0) with W=0
    a,b,c,d,p,arcL=corner(R,s,1e9)
    pts=[]
    def cub(P0,P1,P2,P3):
        for i in range(41):
            t=i/40;u=1-t
            pts.append((u**3*P0[0]+3*u*u*t*P1[0]+3*u*t*t*P2[0]+t**3*P3[0], u**3*P0[1]+3*u*u*t*P1[1]+3*u*t*t*P2[1]+t**3*P3[1]))
    P0=(-p,0); cub(P0,(P0[0]+a,0),(P0[0]+a+b,0),(P0[0]+a+b+c,d))
    s0=(P0[0]+a+b+c,d); e0=(s0[0]+arcL,s0[1]+arcL)
    # arc radius R from s0 to e0, centre on the inner side
    mx,my=(s0[0]+e0[0])/2,(s0[1]+e0[1])/2; dx,dy=e0[0]-s0[0],e0[1]-s0[1]; L=math.hypot(dx,dy); h=math.sqrt(max(0,R*R-(L/2)**2))
    cx,cy=mx-dy/L*h, my+dx/L*h
    a0=math.atan2(s0[1]-cy,s0[0]-cx); a1=math.atan2(e0[1]-cy,e0[0]-cx)
    for i in range(41):
        t=a0+(a1-a0)*i/40; pts.append((cx+R*math.cos(t),cy+R*math.sin(t)))
    cub(e0,(e0[0]+d,e0[1]+c),(e0[0]+d,e0[1]+b+c),(e0[0]+d,e0[1]+a+b+c))
    return pts,p
def se_curve(q,K):
    n=2**K; out=[]
    for i in range(1201):
        th=(math.pi/2)*i/1200
        cx,cy=-q,q   # centre of the corner box
        x=cx+q*(math.cos(th)**(2/n)); y=cy-q*(math.sin(th)**(2/n))
        out.append((x,y))
    return out
def dev(A,B):
    return max(min(math.hypot(a[0]-b[0],a[1]-b[1]) for b in B) for a in A)
R=100
for s in (0.6,0.5,0.4,0.3,0.2,0.1):
    F,p=figma_pts(R,s)
    best=None
    for qs in [1+s+k*0.01 for k in range(-25,26)]:
        for K in [1+0.02*j for j in range(0,80)]:
            d=dev(F[::4],se_curve(R*qs,K)[::2])
            if best is None or d<best[0]: best=(d,qs,K)
    print(f"s={s}: p/R={1+s:.2f} best q/R={best[1]:.2f} K={best[2]:.2f} maxdev={best[0]:.2f}px at R=100 (round: {dev(F[::4],se_curve(R*(1),1)[::2]):.1f})")
