from pathlib import Path
from converter21 import humdrum as hum
import re,json
from concurrent.futures import ProcessPoolExecutor
def read(f):
 name=f.stem
 dest=Path('facts')/(name+'.json')
 
 try:
  h=hum.HumdrumFile()
  assert h.read(str(f)),name
  text=f.read_text()
  assert '!!!LOR: Durand 1915' in text
  def metadata(key):
   m=re.search('^!!!'+key+': *(.*)',text,re.M)
   return m[1].strip() if m else ''
  records=[];notes=[];label={};seq=[];bars=[];graces=0;ties=0
  for ln in h.lines():
   t=float(ln.durationFromStart)
   line=str(ln)
   a=line.split('\t')[0]
   if not a or a.startswith('!'):continue
   if a.startswith('='):
    bars.append([t,a]);continue
   if a.startswith('*'):
    if a.startswith('*>[') and not seq:seq=a[3:-1].split(',')
    elif a.startswith('*>') and '[' not in a:label[a[2:]]=t
    for item in set(line.split('\t')):
     if re.match(r'^\*MM\d',item):records.append([t,'tempo',float(item[3:])])
     if re.match(r'^\*M\d+/\d+$',item):records.append([t,'time',list(map(int,item[2:].split('/')))])
     if item.startswith('*k['):records.append([t,'key',item.count('#')-item.count('-')])
    continue
   for k in ln.tokens():
    if k.track==3 and k.isNonNullData: records.append([t,'dyn',k.text])
    if not k.isKern or not k.isNonNullData or k.isRest:continue
    for v in k.text.split():
     if 'r' in v or v=='.':continue
     n=hum.Convert.kernToMidiNoteNumber(v)
     assert 20<n<109,(n,v,t)
     g='q' in v.lower()
     graces+=int(g)
     tied=']' in v or '_' in v
     ties+=int(tied)
     notes.append([t,round(float(k.duration),10) if not g else 0,n,k.track-1,int(tied),int("''" in v or chr(96) in v or "'" in v),int('z' in v),int(g)])
  fields=dict(ops=metadata('OPS'),num=metadata('ONM'),movement=metadata('OMD'),notes=notes,marks=records,labels=label,seq=seq,bars=bars,duration=float(h.scoreDuration))
  dest.write_text(json.dumps(fields,separators=(',',':')))
  print(name,len(notes),graces,ties,round(float(h.scoreDuration),3),set(label)-set(seq),set(seq)-set(label),flush=True)
 except Exception as e:raise ValueError(name) from e
if __name__=='__main__':
 Path('facts').mkdir(exist_ok=True)
 project=Path(__file__).resolve().parents[3]
 source_ids=json.loads((project/'tests/score-proof.json').read_text())
 assert len(source_ids)==76
 files=[Path('raw')/('sonata'+('14-1' if k=='moon' else k[1:])+'.krn') for k in source_ids]
 with ProcessPoolExecutor(4) as pool:list(pool.map(read,files))
