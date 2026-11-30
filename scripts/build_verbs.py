# Tạo js/verbs-data.js từ data/dong-tu-A1-B2.xlsx (10 sheet loại động từ, A1–B2).
# Chạy: python3 scripts/build_verbs.py
import json, re, sys, unicodedata
import openpyxl

SRC = 'data/dong-tu-A1-B2.xlsx'
OUT = 'js/verbs-data.js'
GROUPS = {  # tiền tố tên sheet -> mã nhóm
  '1_': 'thuong', '2_': 'manh', '3_': 'tro', '4_': 'modal', '5_': 'tach',
  '6_': 'khong_tach', '7_': 'dativ', '8_': 'sich', '9_': 'hon_hop', '10': 'gioi_tu'}

def slug(s):
  s = s.lower().replace('ä', 'ae').replace('ö', 'oe').replace('ü', 'ue').replace('ß', 'ss')
  s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode()
  return re.sub(r'[^a-z0-9]+', '-', s).strip('-')

def clean(x):
  return re.sub(r'\s+', ' ', str(x if x is not None else '')).strip()

ORDER = {'A1': 0, 'A2': 1, 'B1': 2, 'B2': 3}
# Sửa lỗi chia sai trong file gốc (đã kiểm tra theo Duden/Goethe Wortliste).
CORRECTIONS = {
  'ueberweisen': {'p': ['überweise', 'überweist', 'überweist', 'überweisen', 'überweist', 'überweisen'],
                  'pt': 'überwies', 'pf': 'hat überwiesen', 'g': ['manh']},
  'erschliessen': {'p': ['erschließe', 'erschließt', 'erschließt', 'erschließen', 'erschließt', 'erschließen'],
                   'pt': 'erschloss', 'pf': 'hat erschlossen', 'g': ['manh']},
  'gewaehrleisten': {'pf': 'hat gewährleistet'},
}

wb = openpyxl.load_workbook(SRC, data_only=True)
verbs, by_id, skipped = [], {}, []
for ws in wb.worksheets[1:]:
  g = GROUPS[ws.title[:2]]
  for i, r in enumerate(ws.iter_rows(min_row=5, values_only=True), 5):
    if not r[3]:
      continue
    row = [clean(x) for x in r[:15]]
    forms = row[6:14]
    # Dòng hỏng (vd. 'bleiben (s.)' ở sheet 1: cột chia bị lỗi, đã có bản đúng ở sheet 2) -> bỏ.
    if any('(' in f for f in forms):
      skipped.append('%s dòng %d: %s' % (ws.title, i, row[3]))
      continue
    vid = slug(row[3])
    if vid in by_id:  # cùng động từ ở 2 nhóm -> gộp nhãn nhóm, lấy trình độ thấp hơn
      old = by_id[vid]
      if g not in old['g']:
        old['g'].append(g)
      if ORDER.get(row[1], 9) < ORDER.get(old['lv'], 9):
        old['lv'] = row[1]
      if g == 'manh' and 'thuong' in old['g']:  # bản ở sheet ĐT mạnh chính xác hơn (vd. schließen)
        old.update({'m': row[4], 'r': row[5], 'p': forms[:6], 'pt': forms[6], 'pf': forms[7]})
        old['g'].remove('thuong')
      continue
    v = {'id': vid, 'v': row[3], 'lv': row[1], 'g': [g], 'src': row[2], 'm': row[4], 'r': row[5],
         'p': forms[:6], 'pt': forms[6], 'pf': forms[7], 'ex': row[14]}
    by_id[vid] = v
    verbs.append(v)

for vid, fix in CORRECTIONS.items():
  by_id[vid].update(fix)
verbs.sort(key=lambda v: (ORDER.get(v['lv'], 9), v['v'].replace('sich ', '').lower()))
with open(OUT, 'w', encoding='utf-8') as f:
  f.write('// TỰ ĐỘNG TẠO bởi scripts/build_verbs.py từ data/dong-tu-A1-B2.xlsx. Không sửa tay.\n')
  f.write('// %d động từ A1–B2, 10 nhóm.\n' % len(verbs))
  f.write('(function (root) {\n  var V = ')
  f.write(json.dumps(verbs, ensure_ascii=False, separators=(',', ':')))
  f.write(';\n  if (typeof module !== "undefined" && module.exports) module.exports = V;\n  else root.TW_VERBS = V;\n})(this);\n')
print(len(verbs), 'động từ;', 'bỏ:', skipped, file=sys.stderr)
