"""Validate source banks, shuffle question order, balance answer positions, emit exam JSON."""
import json, random, sys, collections, pathlib

ROOT = pathlib.Path(__file__).parent
TARGET = {1: 20, 2: 17, 3: 15, 4: 13}
TASKS = {"1.1","1.2","1.3","2.1","2.2","3.1","3.2","3.3","3.4","3.5","4.1","4.2","4.3","4.4"}

def load(exam):
    qs = []
    for f in sorted((ROOT / "src").glob(f"e{exam:02d}/d*.json")):
        qs += json.loads(f.read_text())
    return qs

def validate(qs):
    errs = []
    ids = set()
    for q in qs:
        i = q["id"]
        if i in ids: errs.append(f"dup id {i}")
        ids.add(i)
        n, o, a, w = q["n"], q["o"], q["a"], q["why"]
        if len(o) != len(w): errs.append(f"{i}: options/why mismatch")
        if len(a) != n: errs.append(f"{i}: answer count {len(a)} != n {n}")
        if n == 1 and len(o) != 4: errs.append(f"{i}: single needs 4 options")
        if n > 1 and len(o) < 5: errs.append(f"{i}: multi needs >=5 options")
        if q["t"] not in TASKS or not q["t"].startswith(str(q["d"])): errs.append(f"{i}: bad task {q['t']}")
        if any(x >= len(o) for x in a): errs.append(f"{i}: answer out of range")
        if n > 1 and f"Select {['','','TWO','THREE'][n]}" not in q["q"]: errs.append(f"{i}: stem missing Select hint")
    c = collections.Counter(q["d"] for q in qs)
    for d, t in TARGET.items():
        if c[d] != t: errs.append(f"domain {d}: {c[d]} != {t}")
    return errs

def arrange(qs, seed):
    rng = random.Random(seed)
    rng.shuffle(qs)
    singles = [q for q in qs if q["n"] == 1]
    slots = [k % 4 for k in range(len(singles))]
    rng.shuffle(slots)
    out = []
    si = 0
    for q in qs:
        k = len(q["o"])
        if q["n"] == 1:
            want = slots[si]; si += 1
            others = [j for j in range(k) if j != q["a"][0]]
            rng.shuffle(others)
            perm = others[:want] + [q["a"][0]] + others[want:]
        else:
            perm = list(range(k)); rng.shuffle(perm)
        q2 = dict(q)
        q2["o"] = [q["o"][j] for j in perm]
        q2["why"] = [q["why"][j] for j in perm]
        q2["a"] = sorted(perm.index(x) for x in q["a"])
        out.append(q2)
    return out

if __name__ == "__main__":
    exam = int(sys.argv[1]) if len(sys.argv) > 1 else 1
    qs = load(exam)
    errs = validate(qs)
    if errs:
        print("\n".join(errs)); sys.exit(1)
    qs = arrange(qs, 1000 + exam)
    pos = collections.Counter(q["a"][0] for q in qs if q["n"] == 1)
    print("questions", len(qs), "multi", sum(q["n"] > 1 for q in qs), "single answer positions", dict(sorted(pos.items())))
    print("tasks", dict(sorted(collections.Counter(q["t"] for q in qs).items())))
    data = {"exam": exam, "title": f"Practice Exam {exam}", "minutes": 130, "questions": qs}
    outdir = ROOT / "exams"; outdir.mkdir(parents=True, exist_ok=True)
    js = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    # .js wrapper so index.html works when opened straight from disk (file://), no server needed
    (outdir / f"exam-{exam:02d}.js").write_text(f"(window.SAA_EXAMS=window.SAA_EXAMS||{{}})[{exam}]={js};\n")
    ready = sorted(int(p.stem[5:]) for p in outdir.glob("exam-*.js"))
    (outdir / "manifest.js").write_text(f"window.SAA_READY={json.dumps(ready)};\n")
    print("wrote", outdir / f"exam-{exam:02d}.js", "ready", ready)
