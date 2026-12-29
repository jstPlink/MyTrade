# Prezzi giornalieri di 10 titoli americani, da novembre 2019 a dicembre 2022. Il 2023 e gli anni dopo non si leggono.
# Fonte: raccolta "defeatbeta/yahoo-finance-data" su Hugging Face, licenza ODC-By, per studio e ricerca; i prezzi vengono da Yahoo Finance e sono gia corretti per i frazionamenti.
import duckdb, json, pathlib
F = 'https://huggingface.co/datasets/defeatbeta/yahoo-finance-data/resolve/main/data/US/'
T = ['NVDA', 'AAPL', 'GOOGL', 'AMZN', 'META', 'TSLA', 'MSTR', 'SPY', 'QQQ', 'GLD']
c = duckdb.connect(); c.execute('install httpfs; load httpfs')
print(c.execute(f"describe select * from read_parquet('{F}stock_prices.parquet')").fetchall())
r = c.execute(f"select symbol, cast(report_date as varchar) d, cast(open as double), cast(high as double), cast(low as double), cast(close as double), cast(volume as double) from read_parquet('{F}stock_prices.parquet') where symbol in ({','.join(repr(x) for x in T)}) and cast(report_date as date) between date '2019-10-01' and date '2022-12-31' order by 1, 2").fetchall()
o = {t: [] for t in T}
for s, d, *x in r: o[s].append([d[:10], *x])
s = c.execute(f"select * from read_parquet('{F}stock_split_events.parquet') where symbol in ({','.join(repr(x) for x in T)}) and cast(report_date as date) >= date '2019-10-01'").fetchall()
pathlib.Path('dati/allenamento/azioni/giorni.json').write_text(json.dumps(o)); print({k: (len(v), v[0][0], v[-1][0], max(abs(b[4] / a[4] - 1) for a, b in zip(v, v[1:]))) for k, v in o.items() if v}); print(s)
