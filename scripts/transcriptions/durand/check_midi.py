import mido,json,hashlib,collections
from pathlib import Path
proj=Path(__file__).resolve().parents[3]
def inspect(e):
 path=proj/'public/scores'/(e['id']+'.mid')
 if not path.exists():return {}
 x=mido.MidiFile(path)
 times=[];attacks=[];measures=0
 for i,tr in enumerate(x.tracks):
  t=0; pitches=[]; first=None
  for m in tr:
   t+=m.time
   if m.type=='note_on' and m.velocity:
    pitches.append(m.note)
    if first==None:first=t
    attacks.append([t,m.note,i])
   if m.type=='marker' and m.text.startswith('XJ|'):measures+=1
  if pitches:times.append((first,i,round(sum(pitches)/len(pitches),1),tr.name[:15]))
 times.sort()
 if len(times)!=len(e['hands']):print('count',e['id'],times)
 hands={r[1]:e['hands'][i]for i,r in enumerate(times)}
 if len(times)==2 and ((times[0][2]>times[1][2])!=(e['hands']=='rl')):print('reversed?',e['id'],e['title'],e['hands'],times)
 canonical=sorted((at,n,0 if hands[tr]=='l' else 1)for at,n,tr in attacks)
 digest=hashlib.sha256(''.join('%s,%s,%s\n'%r for r in canonical).encode()).hexdigest()
 return dict(ppq=x.ticks_per_beat,count=len(attacks),bars=measures,digest=digest)
items={e['id']:inspect(e)for e in json.load(open(proj/'src/library/editions.json'))}
for n,record in json.load(open(proj/'tests/score-proof.json')).items():
 assert record['onsets']==items[n]['digest']and record['bars']==items[n]['bars'],n
print('independent checks',len(items)-1)
assert items==json.loads((proj/'tests/midi-reference.json').read_text())
