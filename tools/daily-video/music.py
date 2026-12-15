import numpy as np, wave
import sys
sr=44100;dur=float(sys.argv[2]) if len(sys.argv)>2 else 46.0;N=int(sr*dur);L=np.zeros(N);rng=np.random.default_rng(11)
bpm=78;s16=60/bpm/4
def add(sig,t,g=1.0):
    i=int(t*sr)
    if i>=N or i<0:return
    j=min(N,i+len(sig));L[i:j]+=sig[:j-i]*g
mf=lambda m:440*2**((m-69)/12)
def ep(f,d,vol):  # soft electric piano
    n=int(d*sr);t=np.arange(n)/sr;e=np.minimum(1,t/.03)*np.exp(-t/(d*.45))
    trem=1+.12*np.sin(2*np.pi*4.5*t)
    return (np.sin(2*np.pi*f*t)+.25*np.sin(2*np.pi*2.003*f*t)*np.exp(-t*3))*e*trem*vol
def bass(f,d,vol):
    n=int(d*sr);t=np.arange(n)/sr;e=np.minimum(1,t/.01)*np.exp(-t/(d*.6));return np.sin(2*np.pi*f*t)*e*vol
def kick():
    n=int(.35*sr);t=np.arange(n)/sr;f=42+68*np.exp(-t*28);return np.sin(2*np.pi*np.cumsum(f)/sr)*np.exp(-t*9)
def noise(d,k):
    n=int(d*sr);x=rng.standard_normal(n);x=np.convolve(x,np.ones(k)/k,'same') if k>1 else np.diff(np.concatenate([[0],x]));return x
def snare():
    n=int(.22*sr);t=np.arange(n)/sr;return noise(.22,3)*np.exp(-t*16)*.5
def hat():
    n=int(.05*sr);t=np.arange(n)/sr;return noise(.05,1)*np.exp(-t*70)*.25
PROG=[[53,57,60,64,67],[52,55,59,62,64],[50,53,57,60,64],[48,52,55,59,62]]
PENTA=[69,72,74,76,79,81,84]
steps=int(dur/s16)
mel=[]
for st in range(steps):
    bar=st//16;b16=st%16;ch=PROG[bar%4];t=st*s16+(s16*.28 if b16%2 else 0)
    if b16==0:
        for i,m in enumerate(ch):add(ep(mf(m),s16*15,.05),t+i*.018)
        add(bass(mf(ch[0]-12),s16*7,.16),t)
    if b16==10:add(bass(mf(ch[0]-12),s16*5,.12),t)
    if b16==8 and bar%2:
        for i,m in enumerate(ch[1:4]):add(ep(mf(m),s16*6,.035),t+i*.02)
    if bar>=1:
        if b16 in(0,7):add(kick(),t,.45)
        if b16 in(4,12):add(snare(),t,.35)
    if b16%2==0:add(hat(),t,.6 if b16%4 else 1)
    if b16==0 and bar%4==0:
        mel=[];k=3
        for i in range(16):
            if rng.random()<.32:k=int(np.clip(k+round((rng.random()-.5)*3),0,len(PENTA)-1));mel.append((i,PENTA[k]))
    if bar%8>=4:
        for i,m in mel:
            if i==b16:add(ep(mf(m),s16*3,.035),t)
# warm low-pass and vinyl
k=6;L=np.convolve(L,np.ones(k)/k,'same')
L+=noise(dur,1)[:N]*.004
for c in rng.integers(0,N,int(dur*3)):L[c:c+30]+=rng.standard_normal(30)*.03
L=L/np.max(np.abs(L))*.8
fi=int(.6*sr);L[:fi]*=np.linspace(0,1,fi)
import sys;w=wave.open(sys.argv[1] if len(sys.argv)>1 else 'lofi.wav','wb');w.setnchannels(1);w.setsampwidth(2);w.setframerate(sr);w.writeframes((L*32767).astype(np.int16).tobytes());w.close();print('ok')
