"""Generate playable events for the 1915 Durand print, with separate staff channels.
Input contains only the musical facts extracted from this print's Humdrum transcription.
"""
from pathlib import Path
import json,re,math,hashlib,collections,bisect
import mido
from mido import MidiFile,Message,MetaMessage,MidiTrack
ppq=3360
def tick(x):return round(x*ppq)
out=Path('prepared')
def ranges(d,nm):
 labels=d['labels']
 seq=d['seq']
 if nm=='14-3':seq=['I','A','A1','A','A2','B']
 if nm=='29-1':seq=['A','A1','A','A2','B']
 if nm=='30-3':seq.insert(seq.index('1B2'),'1B')
 if not seq:return [(0,d['duration'],'all')]
 assert set(labels)==set(seq) and min(labels.values())==0, nm
 coords=list(labels.values())+[d['duration']]
 bounds={k:(a,b,k) for k,a,b in zip(labels,coords,coords[1:])}
 return [bounds[k] for k in seq]
def generate(name,d,id):
 src=ranges(d,name)
 shift=0;notes=[];marks=[];bars={};order=[]
 defaults={'time':[4,4],'tempo':96,'key':0,'dyn':'mp'}
 for start,end,section in src:
  base=shift-start
  order.append([section,tick(shift),tick(start),tick(end)])
  state=defaults.copy()
  for at,k,val in d['marks']:
   if at>start:break
   if k!='dyn' or val in ['p','pp','ppp','mp','mf','f','ff','fff']:state[k]=val
  for k,val in state.items():marks.append((tick(shift),k,val))
  for at,k,val in d['marks']:
   if start<=at<end:marks.append((tick(at+base),k,val))
  for at,mark in d['bars']:
   nr=re.search('^=+(\\d+)',mark)
   if nr and start<=at<end:bars[tick(at+base)]=int(nr[1])
  for t,dur,p,hand,tied,stac,sfz,grace in d['notes']:
   if start<=t<end: notes.append([tick(t+base),tick(dur),p,hand,tied,stac,sfz,grace])
  shift+=end-start
 stop=tick(shift)
 bars.setdefault(0,0)
 bars=dict(sorted(bars.items()))
 times=list(bars)
 lanes=[[],[],[]]
 def add(i,t,m,priority=2):lanes[i].append((t,priority,m))
 values={k:{} for k in defaults}
 for t,k,v in marks:values[k][t]=v
 for t,(a,b) in values['time'].items():
  add(0,t,MetaMessage('time_signature',numerator=a,denominator=b))
 for t,n in values['key'].items():
  add(0,t,MetaMessage('key_signature',key='Cb Gb Db Ab Eb Bb F C G D A E B F# C#'.split()[n+7]))
 for t,n in bars.items():add(0,t,MetaMessage('marker',text='XJ|'+str(n)))
 # Interpretation: the rubato is an explicit tempo map, never random note timing.
 tempos=values['tempo']
 if name=='14-1':
  for i,bpm in [(4,56),(14,54),(22,56),(30,58),(35,55),(39,52),(40,55),(56,53),(58,50),(60,54),(64,51),(65,47),(66,44),(67,39),(68,34)]:tempos[tick(i*4)]=bpm
 if name=='14-2':
  for t in list(tempos):tempos[t]=164 if t<tick(168) or t>=tick(312) else 155
 if name=='14-3':
  for t in list(tempos):tempos[t]=154
  for t,n in bars.items():
   if n in [187,188,189,190,191,192,193,194,195,200,201]:tempos[t]={187:144,188:134,189:58,190:58,191:150,192:154,193:154,194:154,195:154,200:144,201:134}[n]
 for t,v in sorted(tempos.items()):add(0,t,MetaMessage('set_tempo',tempo=mido.bpm2tempo(v)))
 dyn=values['dyn']
 levels={'p':50,'pp':40,'ppp':33,'mp':60,'mf':72,'f':85,'ff':99,'fff':112}
 v=65;beg=0;grad=0;used={}
 velocity={}
 for at,txt in sorted(dyn.items()):
  for word in txt.split():
   if word in levels:v=levels[word];grad=0
   if word in ('>','<'):grad=1 if word=='<' else -1;beg=at
   if word in ('[',']',']]','[['):v+=grad*min(15,(at-beg)/ppq*4);grad=0
   if word in ('fp','sfp','ffp'):v=52;grad=0
  velocity[at]=(v,grad,beg,txt)
 dynkeys=sorted(velocity)
 # Ties can cross repeated sections. Merge only contiguous noteheads.
 events=[];prev={};ornaments=collections.Counter((a,h)for a,_,p,h,_,_,_,g in notes if g)
 placed=collections.Counter();count=collections.Counter((a,h)for a,_,p,h,ti,_,_,g in notes if not ti and not g)
 for a,dt,p,h,ti,short,accent,grace in notes:
  # D.&F. 9327, p.256 system 1. Continue the spelled double-sharp and A sharp
  # of the rolled chord over the barline without re-striking a natural.
  if name=='14-3' and ti and h==0 and a-tick(252) in (tick(655),tick(656)) and p in (42,45):
   p+=1
  key=(p,h);orig=a
  # The short rolled notes in Op.10 and Op.109 are tied to the held chord.
  # Join the full value to the rolled attack, including any further tie links.
  if ti:
   rolled=next((e for e in reversed(events[-24:]) if e[6] and e[7]==a and (e[2],e[3])==key),None)
   if rolled is not None:
    rolled[1]=max(rolled[1],a+dt)
    prev[key]=rolled
    continue
   # Cross-staff ties marked N at 4/II m.7, 5/II m.111, 12/I m.107.
   if (name,bars[times[bisect.bisect_right(times,a)-1]],p) in {('04-2',7,50),('05-2',111,44),('12-1',107,57)}:
    other=next(e for e in reversed(events) if (e[2],e[3],e[1])==(p,1-h,a))
    assert other[1]==a,(name,h,p,a,other)
    other[1]=a+dt
    prev[key]=other
    continue
   # 7/IV: the repeated low D cuts into a held unison in the other voice.
   # Keep one hammer attack for that repeat, then hold over the barline.
   if name=='07-4' and p==38 and bars[times[bisect.bisect_right(times,a)-1]]==109:
    prev[key][1]=a+dt
    continue
  if ti and key in prev and -tick(.25)<=a-prev[key][1]<=tick(.55):
   prev[key][1]=max(prev[key][1],a+dt)
   continue
  if ti and key in prev and a-prev[key][1]<=tick(2) and prev[key][0]<a:
   prev[key][1]=max(prev[key][1],a+dt)
   continue
  if grace:
   j=placed[a,h];placed[a,h]+=1
   unit=max(1,min(ppq//17,int(.35*ppq/ornaments[a,h])))
   a=max(0,a-(ornaments[a,h]-j)*unit) if a else j*unit
   dt=unit
  if not grace and not a and ornaments[a,h]:
   a+=ornaments[a,h]*min(ppq//17,int(.35*ppq/ornaments[a,h]))
   dt=max(1,dt-a)
  at=dynkeys[bisect.bisect_right(dynkeys,orig)-1];base,grad,beg,txt=velocity[at]
  strength=base+grad*min(17,(orig-beg)*4/ppq)
  if accent or (orig==at and txt in ('sf','sfz','fp','sfp','ffp','rfz')):strength+=22
  bar=times[bisect.bisect_right(times,orig)-1]
  strength+=(2 if not h else 6)+(3 if orig==bar else -1)+4*math.sin(orig/ppq*.38)-min(10,(count[orig,h]-1)*3)
  if name=='14-1':
   if h and dt>tick(.49):strength+=14
   elif h:strength-=5
  if grace:strength-=13
  row=[a,a+max(1,dt),p,h,max(22,min(119,round(strength))),short,grace,orig]
  events.append(row)
  if not grace:prev[key]=row
 # Exact unison attacks in one hand are a single physical key. Retain the longest duration.
 unique={}
 for r in events:
  k=r[0],r[2],r[3]
  if k in unique:unique[k][1]=max(unique[k][1],r[1])
  else:unique[k]=r
 events=sorted(unique.values())
 # Unique MIDI channels per hand, avoid overlapping note-offs at the same key.
 nxt={}
 for a,b,p,h,v,stac,grace,orig in reversed(events):
  off=min(b,nxt.get((p,h),stop),stop)
  if stac and not grace and off-a>tick(.12):off=a+max(1,round((off-a)*.59))
  if off<=a:raise ValueError((name,a,p))
  nxt[p,h]=a
  add(h+1,a,Message('note_on',channel=h,note=p,velocity=v))
  add(h+1,off,Message('note_off',channel=h,note=p,velocity=0),1)
 if name=='14-1':
  for h in [0,1]:
   for t in range(0,stop,tick(2)):
    for tm,val in [(t,108),(t+tick(1.94),0)]:add(h+1,tm,Message('control_change',channel=h,control=64,value=val),0)
 midi=MidiFile(type=1,ticks_per_beat=ppq)
 for ix,lane in enumerate(lanes):
  tr=MidiTrack();tr.name=['Durand 1915','Left','Right'][ix]
  at=0
  for t,_,msg in sorted(lane,key=lambda r:r[:2]):
   msg.time=t-at;at=t;tr.append(msg)
  tr.append(MetaMessage('end_of_track',time=max(0,stop-at)));midi.tracks.append(tr)
 midi.save(out/(id+'.mid'))
 # Verify round-trip to a new MIDI parse including grace placements; compare the unornamented core separately.
 check=MidiFile(out/(id+'.mid'))
 actual=[]
 for tr in check.tracks:
  tickpos=0
  for msg in tr:
   tickpos+=msg.time
   if msg.type=='note_on' and msg.velocity:actual.append((tickpos,msg.note,msg.channel))
 expected=sorted((r[0],r[2],r[3])for r in events)
 assert sorted(actual)==expected
 target={(a,p,h)for a,dur,p,h,ti,st,ac,g in notes if not ti and not g}
 output={(orig,p,h)for a,b,p,h,v,s,g,orig in events if not g}
 assert not target-output,(name,len(target-output))
 first=sorted(events,key=lambda x:(x[0],x[3]))[0][3]
 # 32/II: at the second entrance of m.64 there is no preceding A to tie from.
 repeat_attacks=output-target
 if name=='32-2':
  assert len(repeat_attacks)==1
  t,pitch,hand=next(iter(repeat_attacks))
  assert (bars[t],pitch,hand)==(64,33,0)
 else:assert not repeat_attacks,(name,repeat_attacks)
 proof=dict(notes=len(expected),printed=len(set((t,p,h) for t,dur,p,h,ti,st,ac,g in d['notes'] if not ti and not g)),core=len(target),extra=len(output-target),grace=sum(1 for r in events if r[6]),bars=len(bars),form=' '.join(m[0] for m in order),onsets=hashlib.sha256(''.join('%s,%s,%s\n'%r for r in expected).encode()).hexdigest())
 return ('lr' if first==0 else 'rl'),proof

def verify():
 project=Path(__file__).resolve().parents[3]
 proof=json.loads((project/'tests/score-proof.json').read_text())
 entries={e['id']:e for e in json.loads((project/'src/library/editions.json').read_text())}
 out.mkdir(exist_ok=True)
 for ident,baseline in proof.items():
  name='14-1' if ident=='moon' else ident[1:]
  data=json.loads((Path('facts')/('sonata'+name+'.json')).read_text())
  hands,check=generate(name,data,ident)
  assert hands==entries[ident]['hands'] and check==baseline,ident
  assert (out/(ident+'.mid')).read_bytes()==(project/'public/scores'/(ident+'.mid')).read_bytes(),ident
 print('Verified',len(proof),'Durand performance files')
if __name__=='__main__':verify()
