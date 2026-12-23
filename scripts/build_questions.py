"""공단 문제은행 PDF → public/data/questions.json + 그림(webp)

사용법:  .venv/bin/python scripts/build_questions.py
- raw/ 의 최신 문제은행 PDF 를 읽어요(문항마다 테두리 상자가 하나씩 있는 양식).
- raw/ 에 2022년 CSV 가 있으면 같은 문항끼리 정답을 대조해 build_report.txt 에 적어요.
- 형식이 어긋난 문항은 review_needed.csv 로 빼고 앱 데이터에는 넣지 않아요.
"""
import csv, io, json, re, sys, unicodedata
from pathlib import Path
import pymupdf
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
RAW, OUT, IMG = ROOT / "raw", ROOT / "public/data", ROOT / "public/assets/q"
BANK_DATE = "2026-11-30"
SOURCE = "한국도로교통공단 학과시험 문제은행(2026-11-30 시행)"
CIRC = "①②③④⑤"
ZOOM = 2.2

# 유형은 PDF 의 번호 구간으로 나뉘어요. 1001번부터는 대형·특수 추가 문항이에요.
def qtype(n, n_answer):
    if 681 <= n <= 780: return "photo"
    if 781 <= n <= 865: return "illust"
    if 866 <= n <= 965: return "sign"
    if 966 <= n <= 1000: return "video"
    return "text2" if n_answer > 1 else "text1"

# 공단 PDF 에는 과목영역 표시가 없어서 유형과 핵심어로 분류해요(앱에도 '자동 분류'로 표시).
def subject(q):
    if q["type"] == "sign": return "표지"
    stem = q["text"]
    if re.search(r"안전표지|노면표시|표지판|규제표지|지시표지|주의표지|보조표지", stem): return "표지"
    if re.search(r"신호등|신호기|등화|수신호|점멸", stem): return "신호"
    if q["type"] in ("photo", "illust", "video"): return "안전운전"
    if re.search(r"도로교통법|법령|법상|과태료|범칙금|벌점|면허|처벌|벌금|시행규칙|시행령", stem): return "교통법규"
    return "안전운전"

TOPICS = {
    "음주·약물": r"음주|혈중알코올|약물|마약|주취|술에|술을",
    "어린이·보호구역": r"어린이|보호구역|통학버스",
    "보행자·횡단보도": r"보행자|횡단보도",
    "고속도로": r"고속도로|자동차전용도로|가속차로|감속차로",
    "교차로": r"교차로|좌회전|우회전|꼬리물기",
    "자전거·킥보드": r"자전거|개인형 이동장치|킥보드",
    "긴급자동차": r"긴급자동차|소방차|구급차",
    "면허·벌점": r"운전면허|벌점|과태료|범칙금|적성검사",
    "주차·정차": r"주차|정차|주정차",
    "앞지르기·차로": r"앞지르기|진로변경|진로 변경|차로변경|차로 변경|끼어들기",
    "악천후·야간": r"빗길|눈길|안개|빙판|야간|강풍|폭우|수막|노면이 젖|결빙|블랙아이스",
    "사고·응급": r"교통사고|응급|부상자|2차 ?사고|고장",
    "차량관리·친환경": r"타이어|엔진오일|배터리|연비|경제운전|친환경|전기자동차|수소|자동차관리법|정기검사|브레이크액",
}

def join(lines, right=None):
    """줄바꿈을 이어 붙여요. 단어 사이에서 줄이 바뀌면 원본 줄 끝에 공백이 남아 있어요.
    right 를 주면 오른쪽 끝까지 차지 않은 줄 뒤에서 문단을 나눠요."""
    s = ""
    for k, (x1, t) in enumerate(lines):
        if k and right and lines[k - 1][0] < right - 45:
            s = s.rstrip() + "\n" + t.lstrip()
        elif s.endswith((".", "?", ",")) and re.match(r"[가-힣]", t):
            s += " " + t
        else:
            s += t
    s = re.sub("\uf000([^\uf000]*)\uf000", r"“\1”", s)          # 글꼴에 없는 따옴표
    s = re.sub(r"□\s*([가-라])(?=\s|운전자)", r"[\1] ", s)  # 네모 글자 가·나·다·라
    s = re.sub(r"[ \t\u00a0]+", " ", s)
    return re.sub(r" *\n *", "\n", s).strip()

def boxes(page):
    """왼쪽 테두리 세로선 = 문항 상자 하나."""
    seen = {(round(d["rect"].y0), round(d["rect"].y1)) for d in page.get_drawings()
            if d["rect"].width < 2 and d["rect"].height > 30 and d["rect"].x0 < 60}
    return sorted(seen)

def parse_page(page):
    draws = [d["rect"] for d in page.get_drawings()]
    imgs = [pymupdf.Rect(i["bbox"]) for i in page.get_image_info()]
    lines = []
    for b in page.get_text("dict")["blocks"]:
        for l in b.get("lines", []):
            t = "".join(s["text"] for s in l["spans"]).replace("ⓛ", "①")  # 39·466번 원본 오타
            lines.append((*l["bbox"], t))
    for y0, y1 in boxes(page):
        inside = [l for l in lines if y0 - 1 <= (l[1] + l[3]) / 2 <= y1 + 1]
        pics = [r for r in imgs if y0 - 2 <= (r.y0 + r.y1) / 2 <= y1 + 2]
        divs = [r for r in draws if r.width < 2 and r.height > 30 and 100 < r.x0 < 760 and r.y0 >= y0 - 2 and r.y1 <= y1 + 2]
        yield (y0, y1), inside, pics, divs

def rows(ls):
    """같은 높이의 조각을 왼쪽부터 읽도록 정렬해요."""
    ls = sorted(ls, key=lambda l: l[1])
    out = []
    for l in ls:
        if out and abs(out[-1][0][1] - l[1]) < 5: out[-1].append(l)
        else: out.append([l])
    return [(max(x[2] for x in r), " ".join(x[4] for x in sorted(r))) if len(r) > 1 else (r[0][2], r[0][4]) for r in out]

def crop(page, rects, name):
    r = rects[0]
    for x in rects[1:]: r |= x
    pm = page.get_pixmap(matrix=pymupdf.Matrix(ZOOM, ZOOM), clip=(r + (1, 1, -1, -1)) & page.rect)
    im = Image.frombytes("RGB", (pm.width, pm.height), pm.samples)
    im.save(IMG / f"{name}.webp", quality=80, method=6)
    return {"src": f"assets/q/{name}.webp", "w": pm.width, "h": pm.height}

def build_box(page, box, ls, pics, divs):
    ans_y = next((l[1] for l in sorted(ls, key=lambda l: l[1]) if re.match(r"\s*■\s*정답", l[4])), None)
    if ans_y is None: return None, "정답 줄 없음"
    def in_pic(l): return any(p.height > 25 and p.contains(pymupdf.Point((l[0] + l[2]) / 2, (l[1] + l[3]) / 2)) for p in pics)
    top = [l for l in ls if l[1] < ans_y - 1 and l[4].strip() and not in_pic(l)]
    bot = [l for l in ls if l[1] >= ans_y - 1 and l[4].strip() and not in_pic(l)]
    cap = [l for l in top if any(l[0] > d.x0 and d.y0 <= (l[1] + l[3]) / 2 <= d.y1 for d in divs)]
    main = [l for l in top if l not in cap]
    body = join(rows(main))
    m = re.match(r"(\d{1,4})\s*\.\s*(.*)", body, re.S)
    if not m: return None, "문항 번호 없음"
    n, rest = int(m[1]), m[2]
    first = rest.find("①")
    marks = [c for c in rest[first:] if c in CIRC]
    if first < 0 or "".join(marks) != CIRC[:len(marks)] or len(marks) not in (4, 5):
        return {"no": n}, f"보기 기호 이상: {''.join(marks)}"
    parts = re.split(f"[{CIRC}]", rest[first:])
    q = {"id": f"q{n:04d}", "no": n, "text": rest[:first].strip(), "choices": [p.strip() for p in parts[1:]]}
    btxt = rows(bot)
    q["answer"] = sorted({int(x) for x in re.findall(r"[1-5]", re.split(r"정답", btxt[0][1], maxsplit=1)[1])})
    if not q["answer"] or q["answer"][-1] > len(q["choices"]) or any(not c for c in q["choices"]):
        return q, f"정답·보기 이상: {btxt[0][1]!r}"
    ex = join(btxt[1:], right=797)
    q["explanation"] = re.sub(r"^■\s*해설\s*[：:]?\s*", "", ex) or None
    q["type"] = qtype(n, len(q["answer"]))
    q["image"], q["conditions"], q["explanationImage"] = None, [], None
    if cap:
        q["conditions"] = [c.strip() for c in join(rows(cap)).split("■") if c.strip()]
    up = [p for p in pics if (p.y0 + p.y1) / 2 < ans_y and p.height > 25]
    dn = [p for p in pics if (p.y0 + p.y1) / 2 >= ans_y and p.height > 25]
    if cap and up and not any("■" in l[4] for l in cap):  # 그림 밑 이름표(A, B 등)는 그림에 포함
        up += [pymupdf.Rect(l[:4]) for l in cap]
        q["conditions"] = []
    if up: q["image"] = crop(page, up, q["id"])
    if dn: q["explanationImage"] = crop(page, dn, q["id"] + "_ex")
    q["subject"] = subject(q)
    blob = q["text"] + " " + " ".join(q["choices"])
    q["topics"] = [k for k, v in TOPICS.items() if re.search(v, blob)]
    q["group"] = "common" if n <= 1000 else "heavy"
    q["source"] = SOURCE
    problem = None
    if q["type"] in ("photo", "illust", "sign") and not q["image"]: problem = "그림 없음"
    want = {"photo": 2, "illust": 2, "sign": 1, "video": 1}.get(q["type"])
    if want and len(q["answer"]) != want: q["_note"] = f"정답 수 {len(q['answer'])}"
    return q, problem

def norm(s):
    s = unicodedata.normalize("NFKC", s)
    return re.sub(r"[\W_]+", "", re.sub(r"^\s*\d+\s*\.", "", s))

def check_csv(qs):
    f = next((p for p in RAW.glob("*.csv")), None)
    if not f: return ["CSV 없음: 대조 생략"]
    for enc in ("utf-8-sig", "cp949"):
        try: data = list(csv.reader(io.StringIO(f.read_text(encoding=enc)))); break
        except UnicodeDecodeError: continue
    key = lambda t, cs: (norm(t), tuple(norm(re.sub(f"[{CIRC}]", "", c)) for c in cs))
    old = {}
    for r in data[1:]:
        nums = sorted({int(x) for x in re.findall(r"\d", r[6].split("정답")[-1])})
        old[key(r[0], [c for c in r[1:6] if c.strip()])] = nums
    same = [(q, old[k]) for q in qs if (k := key(q["text"], q["choices"])) in old]
    diff = [(q["no"], q["answer"], a) for q, a in same if q["answer"] != a]
    return [f"2022 CSV {len(old)}문항 중 문제·보기가 완전히 같은 문항 {len(same)}개", f"그중 정답이 다른 문항 {len(diff)}개: {diff}"]

def main():
    pdf = sorted(RAW.glob("*.pdf"))
    if not pdf: sys.exit("raw/ 에 문제은행 PDF 를 넣어 주세요.")
    OUT.mkdir(parents=True, exist_ok=True); IMG.mkdir(parents=True, exist_ok=True)
    qs, bad = {}, []
    doc = pymupdf.open(pdf[-1])
    for page in doc:
        for box in parse_page(page):
            q, err = build_box(page, *box)
            if err: bad.append((page.number + 1, (q or {}).get("no", ""), err, " ".join(l[4] for l in box[1])[:200]))
            else: qs[q["no"]] = q
    out = [qs[k] for k in sorted(qs)]
    notes = [f"{q['no']}: {q.pop('_note')}" for q in out if "_note" in q]
    meta = {"version": BANK_DATE, "source": SOURCE, "publisher": "한국도로교통공단", "effective": BANK_DATE, "count": len(out)}
    (OUT / "questions.json").write_text(json.dumps({"meta": meta, "questions": out}, ensure_ascii=False, separators=(",", ":")), "utf-8")
    with open(ROOT / "review_needed.csv", "w", newline="", encoding="utf-8-sig") as f:
        csv.writer(f).writerows([("쪽", "번호", "이유", "내용"), *bad])
    from collections import Counter
    missing = sorted(set(range(1, max(qs) + 1)) - set(qs))
    rep = [f"문항 {len(out)}개, 확인 필요 {len(bad)}개, 빠진 번호 {missing}",
           f"유형 {dict(Counter(q['type'] for q in out if q['no'] <= 1000))} (1~1000번)",
           f"과목 {dict(Counter(q['subject'] for q in out))}",
           f"그림 {sum(bool(q['image']) for q in out)}개, 해설 그림 {sum(bool(q['explanationImage']) for q in out)}개, 해설 없음 {[q['no'] for q in out if not q['explanation']]}",
           f"유형과 정답 수가 다른 문항 {notes}", *check_csv(out)]
    (ROOT / "build_report.txt").write_text("\n".join(rep), "utf-8")
    print("\n".join(rep))
    for b in bad: print("확인 필요:", b)

if __name__ == "__main__": main()
