# SAA-C03 Practice Exams

10 full practice exams × 65 questions (650 total), weighted 20/17/15/13 by domain like the official guide; Practice and Exam modes; Light/Dark/Auto theme.

Plain HTML/CSS/JS. No build step, no server, no dependencies.

**Live site:** https://yashrank4.github.io/aws-saa-c03-practice-exams/ (once GitHub Pages is enabled)

**Run locally:** double-click `index.html` (homepage) or `app.html` (exam dashboard). Or serve it: `python3 -m http.server` → http://localhost:8000

- `index.html`: SEO homepage (meta, Open Graph, JSON-LD FAQ, sample question)
- `app.html`, `styles.css`, `app.js`: the app (dashboard, Practice/Exam modes, results, analytics)
- `data.js`: domain weights and the 14 task statements from the official exam guide
- `exams/exam-NN.js`: built question banks (loaded with script tags so `file://` works)
- `exams/manifest.js`: which exams are ready
- `src/eNN/d1..d4.json`: question sources per domain
- `build.py`: validates sources (domain counts 20/17/15/13, answer counts, Select TWO/THREE wording), shuffles question order, balances answer positions, writes `exams/exam-NN.js` and the manifest

Rebuild an exam after editing its source: `python3 build.py <n>` (sources in `src/eNN/*.json`).

Progress is stored in browser localStorage (reset per exam from its card, or everything from the dashboard footer) (key `saa-c03-attempts-v1`). Scaled score is an unofficial estimate (≈70% raw → 720).
