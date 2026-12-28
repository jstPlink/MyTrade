# Tweet (ExponentialScience/DLT-Tweets, CC-BY-NC): conta per giorno, o per ora dove l'ora c'è. Uso: python -I tweet.py <cartella> <anno>
import sys, json, subprocess, pathlib, duckdb
QUI = pathlib.Path(__file__).resolve().parent; CASA = pathlib.Path(sys.argv[1]).resolve(); ANNO = int(sys.argv[2]); j = CASA / 'grezzi' / f'tweet-{ANNO}.jsonl'; j.parent.mkdir(exist_ok=True)
c = duckdb.connect(); c.execute("set timezone='UTC'")
sola = "(length(timestamp) <= 10 or timestamp like '%00:00:00%')"
for nome, dove in (('giorno', sola), ('ora', f'not {sola}')):
    c.execute(f"copy (select epoch(try_cast(left(timestamp, 19) as timestamp))::bigint t, 'cryptocurrency' s, left(tweet, 600) x from read_parquet('{(CASA / 'tweet').as_posix()}/*.parquet') where year = '{ANNO}' and {dove} and t is not null qualify row_number() over (partition by lower(left(tweet, 200)) order by timestamp) = 1) to '{j.as_posix()}' (format json)")
    r = subprocess.run(['node', str(QUI / 'conta.js'), str(j)], capture_output=True, text=True, encoding='utf-8'); j.unlink()
    if r.returncode: raise SystemExit(r.stderr[-400:])
    (CASA / f'tweet-{nome}-{ANNO}.json').write_text(r.stdout); print(ANNO, nome, json.loads(r.stdout)['letti'])
