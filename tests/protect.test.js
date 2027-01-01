// Bảo vệ dữ liệu: người dùng chỉ xoá/sửa được dữ liệu do chính họ tạo; nội dung chung của app chỉ chủ app sửa được.
// Đọc mọi migration và báo lỗi nếu có bảng nào không bật RLS hoặc có quyền xoá/sửa mở quá rộng.
const fs = require('fs'), path = require('path'), assert = require('assert');
const dir = path.join(__dirname, '..', 'supabase', 'migrations');
const OWN = /user_id = \(select auth\.uid\(\)\)|\(storage\.foldername\(name\)\)\[1\] = \(select auth\.uid\(\)\)::text/;
const ADMIN = /is_admin\(\)|is_app_owner\(\)/;
// Mỗi nhánh "or" đều phải đòi chủ dữ liệu hoặc quản trị viên.
function safe(expr) { return expr.split(/\bor\b/).every(function (x) { return OWN.test(x) || ADMIN.test(x); }); }

function audit(sql) {
  const bad = [], tables = new Set(), rls = new Set(); let n = 0;
  sql.replace(/--.*$/gm, '').split(';').forEach(function (raw) {
    const s = raw.replace(/\s+/g, ' ').trim().toLowerCase(); let m;
    if ((m = s.match(/^create table (?:if not exists )?(public\.\w+)/))) tables.add(m[1]);
    if ((m = s.match(/^alter table (public\.\w+) enable row level security/))) rls.add(m[1]);
    if ((m = s.match(/^drop table (?:if exists )?(public\.\w+)/))) tables.delete(m[1]);
    if (!(m = s.match(/^(create|alter) policy "?(\w+)"? on ([\w.]+)(.*)$/))) return;
    const name = m[2] + ' on ' + m[3], rest = m[4], cmd = (rest.match(/ for (\w+)/) || [])[1];
    if (m[1] === 'create' && (cmd === 'select' || cmd === 'insert')) return;
    if (m[1] === 'alter' && /read|select/.test(m[2])) return;
    n++;
    const using = (rest.match(/ using (.*?)(?: with check .*)?$/) || [])[1];
    if (!using || !safe(using)) bad.push(name);
  });
  tables.forEach(function (t) { if (!rls.has(t)) bad.push(t + ' chưa bật RLS'); });
  return { bad: bad, n: n, tables: tables.size };
}

const all = fs.readdirSync(dir).filter(function (f) { return /\.sql$/.test(f); }).sort().map(function (f) { return fs.readFileSync(path.join(dir, f), 'utf8'); }).join('\n;\n');
const r = audit(all);
assert.deepStrictEqual(r.bad, [], 'Quyền xoá/sửa quá rộng: ' + r.bad.join('; '));
assert(r.n >= 25 && r.tables >= 25, 'Đọc thiếu migration');

// Xoá tài khoản (0036) dựa vào "on delete cascade": bảng nào có user_id cũng phải nối với auth.users như vậy, nếu không dữ liệu sẽ sót lại.
const loose = [];
all.replace(/--.*$/gm, '').split(';').forEach(function (raw) {
  const s = raw.replace(/\s+/g, ' ').trim().toLowerCase(), m = s.match(/^create table (?:if not exists )?(public\.\w+)/);
  if (m && /[(,] ?user_id uuid/.test(s) && !/user_id uuid[^,]*references auth\.users ?\(id\) on delete cascade/.test(s)) loose.push(m[1]);
});
assert.deepStrictEqual(loose, [], 'Bảng không tự xoá theo tài khoản: ' + loose.join(', '));

// Bản thân bộ kiểm tra phải bắt được lỗi.
const T = 'create table public.exams (id int); alter table public.exams enable row level security;';
assert.strictEqual(audit(T + 'create policy "x" on public.exams for delete to authenticated using (true)').bad.length, 1);
assert.strictEqual(audit(T + 'create policy "x" on public.exams for all to authenticated using (user_id = (select auth.uid()) or shared)').bad.length, 1);
assert.strictEqual(audit(T + 'create policy "x" on public.exams for delete to authenticated using ((select public.is_admin()))').bad.length, 0);
assert.strictEqual(audit('create table public.exams (id int)').bad.length, 1);
console.log('protect: OK (' + r.tables + ' bảng, ' + r.n + ' quyền sửa/xoá)');
