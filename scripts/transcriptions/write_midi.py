from pathlib import Path
import math,struct
def vl(t):
 a=[t&127]
 while t>127:
  t>>=7;a.insert(0,128|(t&127))
 return bytes(a)
class Sequence:
 def __init__(self,meter,fifths,bpm,minor=0):
  self.tracks=[[],[],[]];self.length=0;self.tempo(0,bpm)
  self.add(0,0,255,88,4,meter[0],int(math.log2(meter[1])),24,8)
  self.add(0,0,255,89,2,fifths%256,minor)
  for j,n in enumerate([b'Right hand',b'Left hand']):self.add(1+j,0,255,3,len(n),*n)
 def add(self,j,t,*data):
  tick=round(480*t);self.length=max(tick,self.length)
  self.tracks[j].append((tick,bytes(data)))
 def note(self,j,t,k,d,v):
  if not k:return
  assert 21<=k<=108 and d>0,(t,k,d)
  self.add(j+1,t,144+j,k,round(v));self.add(j+1,t+d,128+j,k,0)
 def tempo(self,t,bpm):self.add(0,t,255,81,3,*int(60000000/bpm).to_bytes(3,'big'))
 def save(self,name):
  out=b'MThd'+struct.pack('>IHHH',6,1,3,480)
  for row in self.tracks:
   b=b'';p=0
   for t,m in sorted(row):
    b+=vl(t-p)+m;p=t
   b+=vl(self.length-p)+bytes([255,47,0])
   out+=b'MTrk'+len(b).to_bytes(4,'big')+b
  target=Path(__file__).resolve().parents[2] / 'public' / 'scores' / (name+'.mid')
  if name=='moon-1862-legacy':target=Path(name+'.mid')
  print(target.name, len(out), 'bytes')
  target.write_bytes(out)
