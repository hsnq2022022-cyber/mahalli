#!/usr/bin/env python3
"""Runs the pgbench workloads against the LOCAL test database and prints throughput + latency percentiles (from pgbench's per-transaction log).
   python3 loadtest/db/run-pgbench.py <clients> <seconds> <mix|join|login|card|program|earn>"""
import subprocess, sys, glob, os, shutil, statistics
clients, secs, which = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3]
rate = sys.argv[4] if len(sys.argv) > 4 else None      # target transactions per second (open model: users think between operations)
here = os.path.dirname(os.path.abspath(__file__)); tmp = '/tmp/pgb-log'; shutil.rmtree(tmp, ignore_errors=True); os.makedirs(tmp)
os.chmod(tmp, 0o777)
files = {'join': 'join.pgb', 'login': 'login.pgb', 'card': 'card.pgb', 'program': 'program.pgb', 'earn': 'earn.pgb'}
mix = [('card', 50), ('login', 25), ('program', 10), ('earn', 10), ('join', 5)]
sel = mix if which == 'mix' else [(which, 1)]
cmd = ['pgbench', '-h', '127.0.0.1', '-p', '55432', '-U', 'pgtest', '-n', '-M', 'simple', '-c', str(clients), '-j', '4', '-T', str(secs), '-l', '--log-prefix=' + tmp + '/run']
if rate: cmd += ['-R', rate]
for name, w in sel: cmd += ['-f', os.path.join(here, files[name]) + '@' + str(w)]
cmd.append('mahalli_test')
p = subprocess.run(cmd, capture_output=True, text=True)
out = p.stdout + p.stderr
tps = [l for l in out.splitlines() if l.startswith('tps') or 'failed' in l.lower() or 'error' in l.lower()]
lat = {i: [] for i in range(len(sel))}
for f in glob.glob(tmp + '/run*'):
    for line in open(f):
        c = line.split()
        if len(c) >= 6: lat[int(c[3])].append((int(c[2]) + (int(c[6]) if len(c) > 6 else 0)) / 1000.0)    # microseconds -> ms (+ schedule lag when throttled)
def pct(a, q):
    a = sorted(a); return a[min(len(a) - 1, int(round(q / 100 * len(a) + 0.5)) - 1)] if a else float('nan')
total = sum(len(v) for v in lat.values())
print(f"{which:7s} clients={clients:4d} rate={rate or 'max'} {secs}s  transactions={total}  tps={total / secs:8.1f}   " + ' | '.join(tps)[:120])
for i, (name, w) in enumerate(sel):
    v = lat[i]
    if v: print(f"    {name:8s} n={len(v):7d} p50={pct(v,50):8.1f} ms  p95={pct(v,95):8.1f} ms  p99={pct(v,99):8.1f} ms  max={max(v):8.1f} ms")
