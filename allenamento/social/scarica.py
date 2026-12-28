# Archivio Reddit (open-index/arctic): un file alla volta per ogni corsia. Scarica, filtra per comunità, conta con conta.js, cancella il grezzo.
# Riprende da dove era: un file già contato non si riscarica. Uso: python -I scarica.py <cartella> <anno> [mesi, es. 1-12] [corsie]
import sys, os, re, json, subprocess, threading, shutil, time, urllib.request, urllib.error, pathlib
from concurrent.futures import ThreadPoolExecutor
import duckdb
QUI = pathlib.Path(__file__).resolve().parent; CASA = pathlib.Path(sys.argv[1]).resolve(); ANNO = int(sys.argv[2])
M0, M1 = (list(map(int, sys.argv[3].split('-'))) * 2)[:2] if len(sys.argv) > 3 else (1, 12); CORSIE = int(sys.argv[4]) if len(sys.argv) > 4 else 12
MARGINE = 80e9; TETTO = float(os.environ.get('TETTO_MB', '60')) * 1e6  # banda massima; scende da sola se la rete di casa perde pacchetti
REPO = 'https://huggingface.co/datasets/open-index/arctic/resolve/main/'; API = 'https://huggingface.co/api/datasets/open-index/arctic/tree/main/'
grezzi = CASA / 'grezzi'; conti = CASA / 'reddit' / str(ANNO); grezzi.mkdir(parents=True, exist_ok=True); conti.mkdir(parents=True, exist_ok=True)
SUB = subprocess.run(['node', '-e', "process.stdout.write(require(process.argv[1]).TUTTE.join(' '))", str(QUI / 'comunita.js')], capture_output=True, text=True, check=True).stdout.split()
elenco = ','.join(f"'{s}'" for s in SUB); stato = {'fatti': 0, 'byte': 0, 'traffico': 0, 'testi': 0, 'errori': []}; luc = threading.Lock(); t0 = time.time()
def lista(tipo, mese):
    for k in range(5):
        try:
            with urllib.request.urlopen(f'{API}data/{tipo}/{ANNO}/{mese:02d}', timeout=60) as r: return [(x['path'], x['size']) for x in json.load(r) if x['path'].endswith('.parquet')]
        except urllib.error.HTTPError as e:
            if e.code == 404: return []
            time.sleep(10 * (k + 1))
        except Exception: time.sleep(10 * (k + 1))
    raise RuntimeError(f'elenco {tipo} {mese} non leggibile')
# Un solo rubinetto per tutte le corsie: chi legge prende il suo turno, così il totale non supera mai il tetto.
class Rubinetto:
    def __init__(self, v): self.v = v; self.t = time.time(); self.l = threading.Lock()
    def prendi(self, n):
        with self.l: self.t = max(self.t, time.time() - .5) + n / self.v; a = self.t - time.time()
        if a > 0: time.sleep(a)
rub = Rubinetto(TETTO); SERVE = {'author', 'subreddit', 'body', 'title', 'selftext', 'created_utc'}
def pezzo(url, da, a, f, conta):
    r = urllib.request.Request(url, headers={'Range': f'bytes={da}-{a - 1}'})
    with urllib.request.urlopen(r, timeout=60) as x:
        if x.status != 206: raise RuntimeError(f'risposta {x.status} invece di 206')
        f.seek(da); resta = a - da
        while resta:
            b = x.read(min(262144, resta))
            if not b: raise RuntimeError('risposta troncata')
            f.write(b); resta -= len(b); conta[0] += len(b); rub.prendi(len(b))
        return x.geturl()
# Prende solo le colonne che servono: prima la coda del file (l'indice), poi i tratti giusti, scritti al loro posto. Il resto del file resta vuoto e non viene mai letto.
def prendi(percorso, peso, g):
    for k in range(5):
        conta = [0]
        try:
            with open(g, 'wb') as f:
                f.truncate(peso); coda = min(peso, 262144); url = pezzo(REPO + percorso, peso - coda, peso, f, conta); f.flush(); f.seek(0); f.write(b'PAR1'); f.flush()
                with open(g, 'rb') as h: h.seek(peso - 8); lungo = int.from_bytes(h.read(4), 'little') + 8
                if lungo > coda: pezzo(url, peso - lungo, peso - coda, f, conta); f.flush()
                c = duckdb.connect(); righe = c.execute(f"select path_in_schema, coalesce(nullif(dictionary_page_offset, 0), data_page_offset), data_page_offset, total_compressed_size from parquet_metadata('{g.as_posix()}')").fetchall(); c.close()
                tratti = []
                for n, d, p, z in sorted(righe, key=lambda r: min(r[1], r[2])):
                    if n not in SERVE: continue
                    da = min(d, p)
                    if tratti and da - tratti[-1][1] < 400_000: tratti[-1][1] = da + z
                    else: tratti.append([da, da + z])
                for da, a in tratti: pezzo(url, da, a, f, conta)
            return conta[0]
        except urllib.error.HTTPError as e: ultimo = e; time.sleep(max(int(e.headers.get('Retry-After') or 0), 20 * (k + 1)))
        except Exception as e: ultimo = e; time.sleep(8 * (k + 1))
    raise RuntimeError(f'scaricamento non riuscito: {ultimo}')
filtri = threading.Semaphore(6)
def uno(voce):
    percorso, peso = voce; _, tipo, _, mese, nome = percorso.split('/'); chiave = f'{mese}-{tipo[0]}-{nome[:-8]}'; fine = conti / f'{chiave}.json'
    if fine.exists(): return
    if shutil.disk_usage(CASA).free < MARGINE: raise RuntimeError('spazio libero sotto il margine: mi fermo')
    g = grezzi / f'{ANNO}-{chiave}.parquet'; j = grezzi / f'{ANNO}-{chiave}.jsonl'
    try:
        letti = prendi(percorso, peso, g); filtri.acquire()
        try: d = filtra(tipo, g, j)
        finally: filtri.release()
        tmp = fine.with_suffix('.tmp'); tmp.write_text(json.dumps(d, separators=(',', ':'))); tmp.replace(fine)
        with luc: stato['fatti'] += 1; stato['byte'] += peso; stato['traffico'] += letti; stato['testi'] += d['letti']
    except Exception as e:
        with luc: stato['errori'].append(f'{chiave}: {e}')
        if 'margine' in str(e): raise
    finally:
        for x in (g, j): x.unlink(missing_ok=True)
def filtra(tipo, g, j):
    c = duckdb.connect(); c.execute('set threads=2'); c.execute("set timezone='UTC'"); f = g.as_posix(); testo = 'body' if tipo == 'comments' else "concat_ws(' . ', title, case when selftext in ('[removed]','[deleted]') then '' else selftext end)"
    # Via moderatori automatici, bot e profili che scrivono più di 20 volte in un'ora; lo stesso testo lungo ripetuto conta una volta. Punteggi e numero di risposte non si leggono: sono arrivati dopo.
    c.execute(f"""copy (with b as (select created_utc t, lower(subreddit) s, left({testo}, 1500) x, author a from read_parquet('{f}') where lower(subreddit) in ({elenco}) and author <> 'AutoModerator' and not regexp_matches(author, '(?i)(bot|_mod|modteam)$')),
      u as (select t, s, x, row_number() over (partition by case when a = '[deleted]' then concat(a, t, x) else a end, t // 3600 order by t) q, case when length(x) > 40 then row_number() over (partition by lower(left(x, 200)) order by t) else 1 end d from b where x not in ('[removed]', '[deleted]', ''))
      select t, s, x from u where q <= 20 and d = 1) to '{j.as_posix()}' (format json)""")
    tot = dict(c.execute(f"select created_utc // 3600 * 3600 h, count(*) from read_parquet('{f}') group by 1").fetchall()); c.close()
    r = subprocess.run(['node', str(QUI / 'conta.js'), str(j)], capture_output=True, text=True, encoding='utf-8')
    if r.returncode: raise RuntimeError(r.stderr[-300:])
    d = json.loads(r.stdout); d['tutto'] = tot; return d
voci = [v for m in range(M0, M1 + 1) for t in ('submissions', 'comments') for v in lista(t, m)]; da_fare = [v for v in voci if not (conti / f"{v[0].split('/')[3]}-{v[0].split('/')[1][0]}-{v[0].split('/')[4][:-8]}.json").exists()]
print(f'{ANNO}: {len(voci)} file, da fare {len(da_fare)}, {sum(v[1] for v in da_fare) / 1e9:.0f} GB', flush=True)
def segna():
    s = time.time() - t0; resta = sum(v[1] for v in da_fare) - stato['byte']; v = stato['byte'] / s if s else 0
    (CASA / f'stato-{ANNO}.json').write_text(json.dumps({**stato, 'totale': len(da_fare), 'mb_s': round(v / 1e6, 1), 'rete_mb_s': round(stato['traffico'] / s / 1e6, 1) if s else 0, 'tetto': round(rub.v / 1e6), 'persi': perdita[0], 'minuti_mancanti': round(resta / v / 60) if v else None, 'libero_gb': round(shutil.disk_usage(CASA).free / 1e9), 't': time.time()}))
vivo = True; perdita = [0]
# Ogni minuto 20 prove verso il router: se se ne perdono più di due il tetto si dimezza, altrimenti risale piano.
def rete():
    router = os.environ.get('ROUTER')
    while vivo and router:
        o = subprocess.run(['ping', '-n', '20', router], capture_output=True, text=True, errors='ignore').stdout; m = re.search(r'(\d+)%', o); perdita[0] = int(m.group(1)) if m else -1
        rub.v = max(8e6, rub.v / 2) if perdita[0] > 10 else min(TETTO, rub.v * 1.25); time.sleep(40)
def orologio():
    while vivo: segna(); time.sleep(10)
threading.Thread(target=orologio, daemon=True).start(); threading.Thread(target=rete, daemon=True).start()
with ThreadPoolExecutor(CORSIE) as p: list(p.map(uno, da_fare))
vivo = False; segna(); print(json.dumps({k: (v if k != 'errori' else v[:10]) for k, v in stato.items()}), 'errori', len(stato['errori'])); sys.exit(1 if stato['errori'] else 0)
