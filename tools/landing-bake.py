# Usage: python tools/landing-bake.py terraform-edmonton-lidar.bin.gz   (needs numpy scipy pillow opencv-python-headless)
# The clip is three gzipped uint16 grids, (metres - 600) x 100, 1600 x 1300 at 2 m: DTM, DSM, MRDEM-30, read with terrain-core.js
# for a 3200 x 2600 m frame at 53.5385, -113.4940. Builds the landing page data from the Edmonton clip: 4 m heights, 2 m normals + water, 30 m model, buildings, trees.
import numpy as np,gzip,json,glob,cv2,os,sys
from PIL import Image
from scipy import ndimage as nd
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT=R+'/landing'; os.makedirs(OUT,exist_ok=True)
A=(np.frombuffer(gzip.open(sys.argv[1]).read(),'<u2').reshape(3,1300,1600)/100+600).astype('f4'); X0,Y0=333131.927,5936370.578
NAMED={'edm-28755-3':11,'edm-40212-0':10,'edm-47527-0':12,'edm-30389-0':16,'edm-47670-0':14,'edm-47629-0':15,'edm-47634-0':13}   # facade kinds of named buildings, from alberta.js and building-data.js
px,py,W,H=60,280,1440,1020
dtm,dsm,z30=[A[k][py:py+H,px:px+W].astype('f8') for k in range(3)]
x0=X0+px*2; y0=Y0-py*2                                  # north-west edge
nx,ny=W//2,H//2; ZB=610.0
z4=dtm.reshape(ny,2,nx,2).mean((1,3))
# water: flat, low, connected
sm=nd.uniform_filter(dtm,5); gy,gx=np.gradient(sm,2); sl=np.hypot(gx,gy)
wet=(sm<615.2)&(sl<.05); lab,n=nd.label(nd.binary_opening(wet,iterations=2)); sz=nd.sum(wet,lab,range(1,n+1))
water=nd.binary_dilation(lab==1+int(np.argmax(sz)),iterations=2)&(sm<615.4)
print('water share',water.mean(),'level',np.median(dtm[water]))
gy,gx=np.gradient(dtm,2); l=np.sqrt(1+gx**2+gy**2)
nr=lambda v:np.clip(np.round(v*127.5+127.5),0,255).astype('u1')
wm=(nd.gaussian_filter(water.astype('f4'),.8)*255).astype('u1')
Image.fromarray(np.vstack([nr(-gx/l),nr(-gy/l),wm])).save(OUT+'/detail.webp',quality=88,method=6)   # three grey tiles, top to bottom: east, south, water
# 30 m: every 7th 4 m cell
s=7; zz=z30.reshape(ny,2,nx,2).mean((1,3)); ci=np.arange(0,nx+s,s).clip(max=nx-1); cj=np.arange(0,ny+s,s).clip(max=ny-1)
z3=zz[np.ix_(cj,ci)]; print('z30 grid',z3.shape)
# buildings from the city's 2019 meshes
ground=lambda x,y:dtm[int(np.clip((y0-y)/2,0,H-1)),int(np.clip((x-x0)/2,0,W-1))]
P=[];F=[];BV=[];BK=[];base=0;mask=np.zeros((H,W),'u1');cov=np.zeros((H,W),'u1');nb=0
for p in sorted(glob.glob(R+'/data/ab/edm-*.json')):
    for key,b in json.load(open(p)).items():
        ring=np.array([[(b['o'][0]+q[0]/100-x0)/2,(y0-b['o'][1]-q[1]/100)/2] for q in b['r']])
        if ring[:,0].min()<1 or ring[:,1].min()<1 or ring[:,0].max()>W-2 or ring[:,1].max()>H-2: continue
        v=np.array(b['p'],'f8').reshape(-1,3)/100
        g=min(ground(x0+r[0]*2,y0-r[1]*2) for r in ring)
        cv2.fillPoly(mask,[ring.astype('i4')],1)
        q=np.c_[v[:,0]+b['o'][0]-x0, np.where(v[:,2]<.05,g-1,g+v[:,2])-ZB, y0-b['o'][1]-v[:,1]]
        f=np.array(b['f']).reshape(-1,3)
        P.append(q);F.append(f+base);base+=len(q);nb+=1
        area=cv2.contourArea(ring.astype('f4'))*4; h=b['h']/100; BV.append(len(q)); BK.append(NAMED[key] if key in NAMED else 17 if h>52 else 1 if h>14 else 3 if area>1500 else 0)   # facade kinds, as building-data.js facade()
city=nb
# structures outside the city's mapped area: flat-topped lidar blobs as boxes
E,N=(np.arange(W)*2+x0),(y0-np.arange(H)*2)
inside=np.zeros((H,W),bool); inside[np.ix_((N>5934445),(E>333295)&(E<335950))]=1
can=dsm-dtm; rough=nd.generic_filter(can,np.ptp,3) if 0 else (nd.maximum_filter(can,3)-nd.minimum_filter(can,3))
cand=(can>2.6)&(rough<2.2)&~nd.binary_dilation(mask>0,iterations=3)&~water&~inside
cand=nd.binary_dilation(nd.binary_opening(cand,iterations=1),iterations=1)
lab,n=nd.label(cand)
for i,sli in enumerate(nd.find_objects(lab),1):
    m=lab[sli]==i; a=m.sum()*4
    if a<48 or a>9000: continue
    pts=np.argwhere(m)[:,::-1].astype('f4')+[sli[1].start,sli[0].start]; r=cv2.minAreaRect(pts.astype('f4')); rw,rh=r[1]
    if min(rw,rh)<2 or m.sum()/((rw+1)*(rh+1))<.62: continue
    c=cv2.boxPoints((r[0],(rw+1,rh+1),r[2])); hh=np.median(can[sli][m]); g=min(ground(x0+q[0]*2,y0-q[1]*2) for q in c)
    cv2.fillPoly(mask,[c.astype('i4')],1); c=c*2
    q=np.r_[np.c_[c[:,0],np.full(4,g-1-ZB),c[:,1]],np.c_[c[:,0],np.full(4,g+hh-ZB),c[:,1]]]
    f=[]
    for k in range(4): j=(k+1)%4; f+=[[k,j,k+4],[j,j+4,k+4]]
    f+=[[4,5,6],[4,6,7]]
    P.append(q);F.append(np.array(f)+base);base+=8;nb+=1; BV.append(8); BK.append(17 if hh>52 else 1 if hh>14 else 3 if a>1500 else 0)
P=np.concatenate(P);F=np.concatenate(F); print('buildings',city,nb,P.shape,F.shape,P.min(0),P.max(0))
# trees: canopy peaks
c2=np.where(nd.binary_dilation(mask>0,iterations=2)|water,0,can); c2=nd.gaussian_filter(c2,.7)
pk=(c2==nd.maximum_filter(c2,5))&(c2>3)&(c2<32)&(rough>1.2)
tj,ti=np.nonzero(pk); th=c2[tj,ti]; print('trees',len(th),np.percentile(th,[5,50,95]))
if len(th)>26000:
    k=np.random.default_rng(1).permutation(len(th))[:26000]; tj,ti,th=tj[k],ti[k],th[k]
# pack: column-split and delta coded, so gzip does well
def d2(a,n=2): return planes(np.diff(np.r_[0,a.ravel().astype('i8')]),n)
def planes(d,n=2):                                       # zigzag, then low bytes, then high bytes: about half the size once gzipped
    u=np.where(d<0,-2*d-1,2*d).astype('<u4'); return b''.join(((u>>(8*k))&255).astype('u1').tobytes() for k in range(n))
q4=np.round((z4-ZB)*20).astype('i8'); pd=np.pad(q4,((1,0),(1,0))); dq=q4-(pd[1:,:-1]+pd[:-1,1:]-pd[:-1,:-1])   # 5 cm steps, each cell against the plane of its neighbours
q3=np.round((z3-ZB)*20).astype('i8')
secs={'z':planes(dq),'z30':q3.astype('<i2').tobytes()}
for k,n_ in enumerate(('bx','by','bz')): secs[n_]=d2(np.round(P[:,k]*10))
secs['bf']=d2(F,3); secs['bv']=np.array(BV,'<u2').tobytes(); secs['bk']=bytes(BK)
o=np.lexsort((ti,tj//8)); secs['tx']=d2(ti[o]); secs['tz']=d2(tj[o]); secs['th']=np.round(th[o]*4).astype('u1').tobytes()+b'\0'*(-len(th)%4)
hdr={'nx':nx,'ny':ny,'cell':4,'zb':ZB,'q':20,'n30':[len(ci),len(cj)],'s30':s,'water':round(float(np.median(dtm[water]))-ZB,2),
 'verts':len(P),'tris':len(F),'trees':len(th),'buildings':nb,'cityBuildings':city,'zmin':float(z4.min()),'zmax':float(z4.max()),'secs':{}}
off=0;body=b''
for k,v in secs.items():
    v+=b'\0'*(-len(v)%4); hdr['secs'][k]=[off,len(v)]; body+=v; off+=len(v)
h=json.dumps(hdr).encode(); h+=b' '*(-len(h)%4)
open(OUT+'/edmonton.bin','wb').write(gzip.compress(np.uint32(len(h)).tobytes()+h+body,9))
print({k:len(gzip.compress(v,9)) for k,v in secs.items()}); print(json.dumps(hdr)[:500])
