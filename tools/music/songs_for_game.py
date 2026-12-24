"""python songs_for_game.py    finished songs -> the game: exact beat grid, where the drops are, a loop cut on bars that can't be heard, even loudness, mp3"""
import json,sys,os,subprocess,numpy as np,soundfile as sf,scipy.signal as ss,librosa,pyloudnorm as pl
S=os.environ.get('SONGS_DIR','.')+'/';sr=44100;os.makedirs(S+'pack',exist_ok=True)
def grid(x,bpm):
    """tempo to a hundredth and the first beat, from where the kicks, snares and hats really are"""
    m=x.mean(1);o=[]
    for lo,hi in((35,120),(150,900),(2500,9000)):
        q=ss.sosfiltfilt(ss.butter(3,[lo,hi],'band',fs=sr,output='sos'),m);e=np.sqrt(np.convolve(q**2,np.ones(264)/264,'same'))[::88];d=np.maximum(0,np.diff(np.log(e+e.mean()*.05)));o.append(d/d.std())
    e=sum(o);fr=sr/88;t=np.arange(len(e))/fr;z=lambda b:np.abs((e*(np.exp(-2j*np.pi*t*b/60)+.7*np.exp(-2j*np.pi*t*b/30)+.5*np.exp(-2j*np.pi*t*b/15))).sum())
    G=np.arange(bpm*.95,bpm*1.05,.01);Z=[z(b) for b in G];b=float(G[int(np.argmax(Z))]);b=round(b) if abs(b-round(b))<.045 else b;beat=60/b;w=o[0]*1.5+o[1]+o[2]*.6;lags=np.arange(0,beat,1/fr);sc=[np.interp(np.arange(l,t[-1],beat),t,w).mean() for l in lags];return b,float(lags[int(np.argmax(sc))]),max(Z)/np.median(Z)
def bars(x,b,f):
    """which beat is ONE: the one where harmony and low end change"""
    beat=60/b;y=librosa.resample(x.mean(1).astype(np.float32),orig_sr=sr,target_sr=22050);C=librosa.feature.chroma_stft(y=y,sr=22050,hop_length=512);n=int((len(x)/sr-f)/beat)-1;B=np.array([C[:,int((f+i*beat)*22050/512):max(int((f+i*beat)*22050/512)+1,int((f+(i+1)*beat)*22050/512))].mean(1) for i in range(n)]);D=np.r_[0,np.abs(np.diff(B,axis=0)).sum(1)];lo=ss.sosfilt(ss.butter(4,110,'low',fs=sr,output='sos'),x.mean(1))**2;E=np.array([lo[int((f+i*beat)*sr):int((f+i*beat+beat*.5)*sr)].mean() for i in range(n)]);J=np.r_[0,np.maximum(0,np.diff(np.log(E+1e-6)))]
    k=int(np.argmax([(D/D.mean())[o::4].mean()+.6*(J/(J.mean()+1e-9))[o::4].mean() for o in range(4)]));return k,B,E
def song(src,name,title,feel,bpm,key,menu,gain=.60):
    x,r=sf.read(S+f'raw/{src}.wav',always_2d=True);x=ss.resample_poly(x,147,160,axis=0) if r==48000 else x;b,f,sc=grid(x,bpm);beat=60/b;one,B,E=bars(x,b,f);t1=f+one*beat;bar=4*beat;nb=int((len(x)/sr-t1)/bar);rms=np.array([np.sqrt((x[int((t1+i*bar)*sr):int((t1+(i+1)*bar)*sr)]**2).mean()) for i in range(nb)]);dbs=20*np.log10(rms+1e-9);body=np.median(dbs)
    # the loop: from A to Z, both on bar lines eight bars apart in the pattern, as alike as possible, without intro and outro
    mf=librosa.feature.mfcc(y=librosa.resample(x.mean(1).astype(np.float32),orig_sr=sr,target_sr=22050),sr=22050,n_mfcc=20,hop_length=512);V=[mf[:,int((t1+i*bar)*22050/512):int((t1+(i+1)*bar)*22050/512)].mean(1) for i in range(nb)];best=None;end=nb-1
    while end>8 and dbs[end]<body-4:end-=1
    for a in range(0,min(nb//3,17)):
        for z in range(end+1,max(end-9,a+24),-1):
            if (z-a)%4:continue
            d=sum(np.linalg.norm(V[a+q]-V[z+q]) for q in (0,1) if z+q<nb and a+q<nb)/max(1,sum(z+q<nb for q in(0,1)))+ (np.linalg.norm(V[a-1]-V[z-1]) if a else 12)+.35*abs(dbs[a]-dbs[z-1])-.10*(z-a)
            if best is None or d<best[0]:best=(d,a,z)
    _,a,z=best;A=t1+a*bar;Z=t1+z*bar;ia,iz=int(round(A*sr)),int(round(Z*sr));xf=int(min(.045,beat/4)*sr);y=x[:iz].copy();w=np.sqrt(np.linspace(0,1,xf))[:,None]
    if ia>=xf:y[iz-xf:iz]=y[iz-xf:iz]*w[::-1]+x[ia-xf:ia]*w
    M=pl.Meter(sr);g=10**((-13-M.integrated_loudness(y))/20);y=y*g;c=np.abs(y).max();y=np.where(np.abs(y)>.8,np.sign(y)*(.8+.17*np.tanh((np.abs(y)-.8)/.17)),y)
    # drops: bars that are clearly louder than the two before them, on a 4-bar line; the first strong bar if there are none
    cues=[];
    for i in range(a+1,z-7):
        up=dbs[i:i+4].mean()-dbs[max(0,i-2):i].mean()
        if up>1.6 and dbs[i:i+4].mean()>body-1.2:cues.append((up,i))
    pick=[]
    for up,i in sorted(cues,reverse=True):
        if all(abs(i-j)>=8 for j in pick):pick.append(i)
    for i in range(a,z-7,8):
        if len(pick)<3 and dbs[i:i+4].mean()>body-.8 and all(abs(i-j)>=8 for j in pick):pick.append(i)
    pick=sorted(pick[:4]);L=Z-A;start=A
    pad=int(.1*sr);out=np.concatenate([y[max(0,ia-pad):iz],y[ia:ia+pad]]) if ia>=pad else np.concatenate([np.zeros((pad-ia,2)),y[:iz],y[ia:ia+pad]])
    f_=S+f'pack/{name}';sf.write(f_+'.wav',out,sr,subtype='PCM_16');subprocess.run(['ffmpeg','-y','-v','error','-i',f_+'.wav','-c:a','libmp3lame','-b:a','136k','-metadata','title='+title,'-metadata','artist=Daily Marble',f_+'.mp3'],check=True)
    cu=[round((i-a)*bar,4) for i in pick];d2=np.abs(np.diff(np.concatenate([out[-pad-200:-pad],out[pad:pad+200]]).mean(1)))
    print(f"{name:14} {b:.2f} bpm (grid {sc:.1f}) one={one} bars {nb} loop {a}-{z} = {L:.2f}s cues {cu} seam {d2[195:205].max():.3f}/{d2.max():.3f} size {os.path.getsize(f_+'.mp3')//1000} KB",flush=True)
    return [name,title,feel,gain,round(L,5),None if menu else cu,.1,key,1]
if __name__=='__main__':
    T=json.load(open(S+'tracklist.json'));out=[song(*q) for q in T];json.dump(out,open(S+'pack/songs.json','w'))
