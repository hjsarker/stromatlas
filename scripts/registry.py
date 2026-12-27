"""Read only the public wind unit files in the MaStR bulk export (HTTP range).
Do not retain owner information or individual registration numbers.
"""
import time, io, json, re, sys, zipfile, statistics
from collections import defaultdict
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.request import Request, urlopen

PAGE = 'https://www.marktstammdatenregister.de/MaStR/Datendownload'


class RemoteArchive(io.RawIOBase):
    def __init__(self, url):
        self.url = url
        self.pos = 0
        with self.request('-180000') as response:
            self.length = int(response.headers['Content-Range'].split('/')[-1])
            self.tail = response.read(180000)
            self.chunk = b''
            self.offset = 0

    def request(self, part):
        req = Request(self.url, headers={'Range': 'bytes=' + part, 'Accept-Encoding': 'identity'})
        for wait in [1,3,7,None]:
            try:
                response = urlopen(req, timeout=40)
                break
            except OSError:
                if wait is None:
                    raise
                time.sleep(wait)
        if response.status != 206:
            response.close()
            raise ValueError('MaStR range requests unavailable')
        return response

    def seekable(self):
        return True

    def seek(self, offset, whence=0):
        self.pos = [0, self.pos, self.length][whence] + offset
        return self.pos

    def tell(self):
        return self.pos

    def read(self, n=-1):
        if n < 0:
            n = self.length - self.pos
        if n > 80000000:
            raise ValueError('Unexpected archive member size')
        if not n:
            return b''
        tail = self.length - len(self.tail)
        if self.pos >= tail:
            result = self.tail[self.pos-tail:self.pos-tail+n]
        else:
            if not (self.offset <= self.pos and self.pos+n <= self.offset+len(self.chunk)):
                size = min(self.length-self.pos, max(n, 65536))
                self.offset = self.pos
                with self.request(f'{self.pos}-{self.pos+size-1}') as response:
                    self.chunk = response.read(size)
            result = self.chunk[self.pos-self.offset:self.pos-self.offset+n]
        if len(result) != n:
            raise IOError('Incomplete archive member')
        self.pos += n
        return result


def entries():
    html = urlopen(PAGE, timeout=25).read().decode('utf-8')
    match = re.search(r'https://download\.marktstammdatenregister\.de/Gesamtdatenexport_(\d{8})_[\d.]+\.zip', html, re.I)
    if not match:
        raise ValueError('MaStR download link changed')
    print('MaStR release', match.group(1))
    with zipfile.ZipFile(RemoteArchive(match.group())) as archive:
        for name in archive.namelist():
            if not re.fullmatch(r'EinheitenWind(?:_\d+)?\.xml', name, re.I):
                continue
            with io.BytesIO(archive.read(name)) as f:
                for _, e in ET.iterparse(f):
                    if len(e) > 5 and 'Einheit' in e.tag and e.find('EinheitMastrNummer') is not None:
                        yield match.group(1), {k.tag:k.text for k in e}
                        e.clear()

# Known aliases across registration batches. Keep unrecognised sites as separate groups.
def normalise(s):
    name = re.sub(r'^(?:OWP |Windpark |EnBW )', '', s.strip(), flags=re.I)
    if name.lower().startswith('bard offshore 1'):
        return 'BARD Offshore 1'
    return {
        'Amrumbank-West':'Amrumbank West', 'Arcadis Ost I':'Arcadis Ost 1',
        'Nordsee Ost 1':'Nordsee Ost', 'Nordsee Ost 2':'Nordsee Ost',
        'NC 1':'NC 1',
        'NC 2':'NC 2',
        'Meerwind Süd|Ost':'Meerwind Süd/Ost', 'RIFFGAT':'Riffgat',
        'WIKINGER':'Wikinger','Arkona Becken Süd-Ost':'Arkona',
        'Trianel Windpark Borkum, Bauphase 2':'Trianel Borkum II',
        'Trianel Windpark Borkum':'Trianel Borkum I',
    }.get(name,name)


def build(records):
    parks = defaultdict(list)
    districts = defaultdict(list)
    for release, r in records:
        if r.get('EinheitBetriebsstatus') != '35' or r.get('Land') != '84':
            continue
        x,y,mw,h,d = (float(r.get(k) or 0) for k in ['Laengengrad','Breitengrad','Bruttoleistung','Nabenhoehe','Rotordurchmesser'])
        if not (4.8 < x < 15.5 and 47.1 < y < 56.4 and 0 < mw <= 30000):
            continue
        entry = (round(x,4),round(y,4),mw/1000,h,d)
        if r.get('WindAnLandOderAufSee')=='889':
            if r.get('NameWindpark') and y>53.25:
                parks[normalise(r['NameWindpark'])].append(entry)
        elif r.get('WindAnLandOderAufSee')=='888' and r.get('Landkreis'):
            districts[r['Landkreis']].append(entry)
    def summary(name, group):
        x,y,mw,h,d = zip(*group)
        return [name,round(statistics.mean(x),4),round(statistics.mean(y),4),len(group),round(sum(mw),3)]
    def mid(values):
        good = [i for i in values if i>0]
        return round(statistics.median(good),1) if good else None
    sea = []
    for name,group in sorted(parks.items()):
        if len(group)<2:continue
        row=summary(name,group)
        sea.append(row+[mid([v[3] for v in group]),mid([v[4] for v in group]),sorted([x,y] for x,y,*_ in group)])
    land = [summary(k,v) for k,v in sorted(districts.items()) if len(v)>=3]
    if not (len(sea)>=28 and sum(r[3] for r in sea)>1500 and len(land)>200 and sum(r[3] for r in land)>24000):
        raise ValueError('Insufficient wind coverage. Retain the previous edition.')
    return {'version':1,'date':release,'sea':sea,'land':land}


if __name__=='__main__':
    data=build(entries())
    Path(sys.argv[1] if len(sys.argv)>1 else 'public/fleet.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')))
    for key in ['sea','land']:
        print('MaStR',data['date'],key,len(data[key]),sum(r[3] for r in data[key]),'units')

