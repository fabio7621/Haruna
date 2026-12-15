"""REDLINE 33 • Original instrumental, 160 BPM. Python 3 + numpy + scipy.
Render a stereo master with python3 score/redline.py redline.wav.
"""
import numpy as np, sys
from scipy import signal
from scipy.io import wavfile
from functools import lru_cache
R=48000
U=4500 # sixteenth
bars=96
N=bars*U*16
pi=np.pi
rng=np.random.default_rng(333)
drums,bass,back,lead,fx=[np.zeros((N,2),'f') for _ in range(5)]
def sec(d):return np.arange(round(R*d))/R
def freq(m):return 440*2**((m-69)/12)
def filt(x,hz,kind='low',order=2):return signal.sosfilt(signal.butter(order,hz,kind,fs=R,output='sos'),x,axis=0)
def noise(t):return rng.standard_normal(len(t))
def sine(phase):return np.sin(phase*2*pi)
def saw(phase):return (phase%1)*2-1
def env(t,a,d,s,g,r):
 return np.minimum(t/a,1)*(s+(1-s)*np.exp(-np.maximum(0,t-a)/d))*np.exp(-np.maximum(t-g,0)/r)
def put(bus,i,y,vol=1,pan=0):
 n=int(i*U)%N
 if y.ndim==1:y=y[:,None]
 a=y*np.array([1-pan,1+pan])*vol
 z=min(N-n,len(y))
 bus[n:n+z]+=a[:z]
 if z<len(y):bus[:len(y)-z]+=a[z:]
t=sec(.35)
kick=np.tanh(1.8*(sine(48*t+3.9*(1-np.exp(-t*34))+.37*(1-np.exp(-t*600)))*np.exp(-t*11)+.31*noise(t)*np.exp(-t*350)))*np.minimum(1,t*1600)
t=sec(.32)
clap=sum(filt(noise(t),[970,9800],'band')*np.where(t>=k,np.exp(-np.maximum(0,t-k)*d),0) for k,d in [(0,145),(.009,160),(.019,140),(.029,23)])
snare=np.tanh(1.2*sine(t*185+1.5*(1-np.exp(-t*90)))*np.exp(-t*24)+clap*.74+filt(noise(t),[2000,12000],'band')*np.exp(-t*23))
t=sec(.31)
hat=filt(noise(t),[6500,16000],'band',3)
closed=hat*np.exp(-t*75)
opened=hat*np.exp(-t*17)*np.minimum(1,t*530)
t=sec(1.7)
crash=np.stack([filt(noise(t),[4700,18000],'band')*np.exp(-t*3.5) for i in range(2)],axis=1)
@lru_cache(None)
def synth(mode,m,d,bend=0):
 g=d*U/R
 t=sec(g+(.17 if mode!='pad' else .55))
 f=freq(m)
 p=t*f
 if mode=='bass':
  v=env(t,.0015,.047,.59,g,.009)
  x=.8*sine(p)+.27*saw(p+.45)+.19*saw(p*2+.45)+.24*np.tanh(sine(p)*4)
  x=filt(np.tanh(x*1.7),1550)+.16*filt(saw(p*3),2800)*np.exp(-t*46)
  return v*x
 if mode=='keys':
  v=env(t,.002,.13,.18,g,.028)
  return v*(.7*sine(p+.105*sine(3*p)*np.exp(-t*13))+.3*sine(p*2.002)+.11*sine(p*4.003))
 if mode=='gtr':
  v=env(t,.002,.093,.27,g,.014)
  x=np.tanh(4*(.7*saw(p+.43)+.52*saw(p*1.499)+.38*sine(p*2.001)))
  return filt(x*v,[285,4100],'band')
 if mode=='lead':
  ph=f*np.cumsum(2**((bend*np.exp(-t*92)+.16*sine(6.1*t)*np.clip((t-.1)*9,0,1))/12))/R
  v=env(t,.004,.097,.71,g,.021)
  # Layered brass, subtle upward scoop and a vibrating high octave.
  def brass(side):
   x=.44*saw(ph)+.28*saw(ph*(1+side*.006)+.12)+.24*saw(ph*(1-side*.0038)+.27)+.16*saw(ph*(1+side*.0103)*2)+.19*sine(ph)+.19*sine(ph*.5)
   x=.57*filt(x,6350)+.43*filt(x,2600)
   return np.tanh(1.7*x)*v
  return np.stack([brass(-1),brass(1)],axis=1)
 if mode=='pad':
  v=env(t,.089,.2,.66,g,.091)
  return np.stack([filt((saw(p*(1-.005*j))+.73*saw(p*(1+.009*j)+.1)+.58*sine(p))*v,1800) for j in [-1,1]],axis=1)
 if mode=='stab':
  v=env(t,.002,.045,.3,g,.015)
  return v*filt(.63*saw(p)+.26*saw(p*1.008+.2)+.32*saw(p*2),4200)
def tone(bus,i,mode,m,d,vol,pan=0,bend=0):put(bus,i,synth(mode,m,d,bend),vol,pan)
# The phrases use sixteenth-note onset, MIDI pitch and gate length.
hook=[
 [(0,76,2),(3,79,1),(4,83,2.6),(7,81,1),(8,79,2),(10,76,1.6),(13,74,1),(14,76,2)],
 [(0,72,3),(4,76,1.5),(6,79,1.5),(8,83,3),(11,81,1),(12,79,1),(14,76,1.7)],
 [(0,78,2),(3,81,1),(4,86,2.6),(7,84,1),(8,83,2),(10,81,1.6),(12,78,1),(14,74,1.6)],
 [(0,75,3),(4,71,1.6),(6,75,1.6),(8,78,3.5),(12,81,1),(13,83,1),(14,81,1),(15,78,1)],
 [(0,79,3),(3,78,1),(4,76,1.5),(6,79,1.6),(8,83,3),(11,86,1),(12,88,3.3)],
 [(0,84,2.8),(3,83,1),(4,81,1.6),(6,79,1.6),(8,76,3),(12,72,1.6),(14,76,1.6)],
 [(0,78,2.6),(3,79,1),(4,81,2.6),(7,83,1),(8,86,2),(10,84,1.7),(12,83,1.7),(14,81,1.7)],
 [(0,83,5.5),(6,78,1.6),(8,75,2.4),(11,71,1),(12,75,1),(13,78,1),(14,83,1),(15,87,1)]]
verse=[
 [(0,71,5),(6,74,1.7),(8,76,2.6),(11,74,1),(12,71,2)],
 [(0,72,4),(6,71,1.6),(8,69,4),(14,67,1.6)],
 [(0,66,2),(3,69,2),(6,74,4),(10,72,2),(12,69,2)],
 [(0,71,6),(8,66,2.6),(11,68,1),(12,71,3)],
 [(0,72,3),(4,71,1.7),(6,69,5),(12,72,3)],
 [(0,74,3),(4,76,1.7),(6,79,5),(12,76,2),(14,74,1.5)],
 [(0,72,2),(2,76,2),(4,79,2),(6,81,3),(10,79,2),(12,76,2)],
 [(0,75,5),(6,71,1.7),(8,78,4),(12,75,3)]]
lift=[[(0,76,3),(4,79,3),(8,84,5),(14,83,1.7)],[(0,81,3),(4,78,3),(8,74,5),(14,78,1.7)],[(0,79,3),(4,83,3),(8,86,5),(14,83,1.7)],[(0,88,6),(6,86,2),(8,83,5)],[(0,84,3),(4,83,1.5),(6,81,5),(12,76,3)],[(0,79,3),(4,81,1.6),(6,86,5),(12,83,3)],[(0,84,2),(2,83,2),(4,81,2),(6,79,2),(8,78,3),(12,76,3)],[(0,75,6),(6,78,2),(8,83,2),(10,87,2)]]
sections=['hook','verse','lift','hook','solo','break','verse','lift','hook','solo','lift','hook']
for bar in range(bars):
 section=bar//8
 part=sections[section]
 j=bar%8
 i=bar*16
 prog={'verse':[40,36,38,35,33,31,36,35],'lift':[36,38,31,40,33,38,36,35],'break':[33,36,31,38,33,36,38,35]}
 root=prog.get(part,[40,36,38,35,40,36,38,35])[j]
 third=3 if root in (40,33) else 4
 tri=[root+12+q for q in [0,third,7,12]]
 breaking=part=='break'
 fill=j==7
 solo=part=='solo'
 build=part=='lift'
 if j==0 or j==4 and not breaking:put(drums,i,crash,.21 if j==0 else .115)
 if not breaking or j>=6:
  for k in range(0,16,4):
   if not (fill and k==12 and (build or solo)):put(drums,i+k,kick,.91)
  for k in [4,12]:
   if not (fill and k==12 and build):
    put(drums,i+k,snare,.62)
    put(drums,i+k+.08,clap,.145,-.48)
  for k in range(16):
   if fill and k>=12:continue
   if k%4==2:put(drums,i+k+.025,opened,.245,.14)
   else:put(drums,i+k+.01,closed,.095 if k%2 else .13,-.28)
  if fill or j==3:
   for k in ([10,11,12,13,14,14.5,15] if fill else [14,15]):
    put(drums,i+k,snare,.28+.17*(k-10)/5,.29*np.sin(k*2))
  if build and j==6:
   for k in range(8,16):put(drums,i+k,snare,.18+.02*(k-8),-.16)
  for k in range(16):
   if fill and k>=12:break
   if k%4:
    pitch=root+(12 if k%4==2 else 0)
    if k==15 and j%2==1:pitch=root+7
    tone(bass,i+k,'bass',pitch,.81 if k%4!=2 else .66,.49 if k%4!=2 else .34)
  for k in [2,6,10,14]:
   for a,m in enumerate(tri[1:]):tone(back,i+k,'stab',m,1.28,.13,(-.53,.46,-.17)[a])
  if part in ['hook','solo','lift']:
   for k in [0,3,4,7,8,11,12,14]:
    tone(back,i+k,'gtr',root+12,.84,.096,-.46)
    tone(back,i+k+.085,'gtr',root+12.08,.92,.085,.48)
 for a,m in enumerate(tri):
  tone(back,i,'pad',m+(12 if a==2 else 0),15.7,.078 if not breaking else .145)
 if part in ['verse','break','lift'] or section in [8,11]:
  for k in range(0,16,1 if breaking or build else 2):
   pitch=tri[[0,2,3,2,1,2,3,1][k%8]]+12
   tone(back,i+k,'keys',pitch,1.45,.18 if breaking else .09,.45*np.sin(k))
 phrase=(hook if part=='hook' or solo else lift if build or breaking else verse)[j]
 for idx,(k,m,d) in enumerate(phrase):
  if breaking:
   tone(lead,i+k,'keys',m-12,d+.8,.45)
   tone(lead,i+k,'keys',m,d+.6,.2,-.18)
  else:
   pitch=m if not solo else m-12
   if solo and k>=8:pitch+=12
   tone(lead,i+k,'lead',pitch,d-.08,.38 if part!='verse' else .31,0,-2.5 if idx==0 or d>=3 else -.35)
   if (part=='hook' and (section>0 or j>=4)) or build:
    # third below in E minor, with a major dominant
    scale=[0,2,4,6,7,9,11] if root!=35 else [0,3,4,6,7,9,11]
    notes=[x for x in range(m-6,m) if x%12 in scale]
    tone(lead,i+k+.034,'lead',notes[-2],d-.1,.124,-.27,-.5)
   if solo:
    tone(lead,i+k+.03,'gtr',pitch-12,d,.14,.12)
 if j==6:
  t=sec(2.94)
  x=noise(t)
  riser=np.zeros(len(t))
  for a in range(60):
   k=slice(a*2352,(a+1)*2352)
   riser[k]=filt(x[k],[450+100*a,1700+125*a],'band')
  put(fx,i,riser*(t/3)**2,.33)
 if j==7:
  t=sec(.36)
  for k,f in enumerate([187,152,116]):
   put(drums,i+12+k*1.25,sine(f*t+1.43*(1-np.exp(-t*46)))*np.exp(-t*16),.33,.4-k*.4)
# Stereo returns with wrapped echoes keep the loop boundary musical.
for bus,dry,send in [(lead,1,.24),(back,1,.11)]:
 for k in range(1,5):
  fx+=np.roll(bus[:,::-1] if k%2 else bus,3*U*k,axis=0)*send*(.54**(k-1))
t=sec(.92)
for channel in range(2):
 impulse=filt(noise(t)*np.exp(-t*7)*np.minimum(t*39,1),[350,7400],'band')
 impulse=impulse/np.linalg.norm(impulse)
 a=signal.oaconvolve(lead[:,channel]*.16+drums[:,channel]*.057+back[:,channel]*.09,impulse)
 fx[:,channel]+=a[:N]
 fx[:len(a)-N,channel]+=a[N:]
duck=(1-.78*np.exp(-np.arange(4*U)/2750))[:,None]
for bus in (lead,bass,back,fx):
 bus.reshape(-1,4*U,2)[:]*=duck
audio=filt(drums+.94*bass+back+1.16*lead+fx,26,'high')
audio+=.12*filt(audio,6300,'high')
audio=np.tanh(audio*1.33)*.93
print('duration',N/R,'rms',np.sqrt(np.mean(audio**2)),'peak',np.abs(audio).max())
wavfile.write(sys.argv[1],R,(audio*32767).astype(np.int16))
