#!/usr/bin/env python3
"""Dựng HTML tự chứa (có mục lục, sáng/tối) từ một file .md trong private/. NỘI BỘ.
   python3 md2html.py [TÊN.md]      # mặc định LEVEL_RULEBOOK.md → private/LEVEL_RULEBOOK.html; vd. LEVEL_DESIGN_HUB.md"""
import re, sys, pathlib, markdown

ROOT = pathlib.Path(__file__).resolve().parents[4] / 'private'
NAME = sys.argv[1] if len(sys.argv) > 1 else 'LEVEL_RULEBOOK.md'
src = (ROOT / NAME).read_text(encoding='utf-8')
TITLE = next((l[2:].strip() for l in src.splitlines() if l.startswith('# ')), NAME)
md = markdown.Markdown(extensions=['tables', 'toc', 'fenced_code'], extension_configs={'toc': {'toc_depth': '2-3', 'permalink': False}})
body = md.convert(src)
toc = md.toc
# liên kết sang file .md khác → giữ nguyên (mở bằng trình soạn thảo)
# badge mức rule
body = body.replace('🔴', '<span class="lv lv-r" title="Bắt buộc">●</span>').replace('🟠', '<span class="lv lv-o" title="Nên">●</span>').replace('⚪', '<span class="lv lv-g" title="Tham khảo">●</span>')
toc = toc.replace('🔴', '').replace('🟠', '').replace('⚪', '')
# bọc bảng để cuộn ngang trên màn nhỏ
body = body.replace('<table>', '<div class="tw"><table>').replace('</table>', '</table></div>')

html = f'''<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{TITLE}</title>
<style>
:root {{ --bg:#fafafa; --fg:#1b1f24; --mut:#5b6572; --line:#d9dee5; --card:#fff; --acc:#1f6feb; --r:#d1242f; --o:#e08a00; --g:#8b949e; --head:#eef2f7; }}
@media (prefers-color-scheme: dark) {{ :root {{ --bg:#0f1318; --fg:#e6e9ee; --mut:#9aa5b1; --line:#2a323c; --card:#161b22; --acc:#58a6ff; --r:#ff6b6b; --o:#ffb454; --g:#8b949e; --head:#1c232c; }} }}
* {{ box-sizing:border-box; }}
body {{ margin:0; background:var(--bg); color:var(--fg); font:16px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif; }}
.wrap {{ display:grid; grid-template-columns:260px minmax(0,1fr); gap:32px; max-width:1280px; margin:0 auto; padding:24px 16px 80px; }}
nav {{ position:sticky; top:16px; align-self:start; max-height:calc(100vh - 32px); overflow:auto; font-size:14px; border-right:1px solid var(--line); padding-right:16px; }}
nav ul {{ list-style:none; margin:0; padding-left:12px; }} nav > .toc > ul {{ padding-left:0; }}
nav a {{ color:var(--mut); text-decoration:none; display:block; padding:3px 0; }} nav a:hover {{ color:var(--acc); }}
main {{ min-width:0; }}
h1 {{ font-size:28px; margin:0 0 8px; }} h2 {{ font-size:22px; margin:40px 0 12px; padding-top:12px; border-top:1px solid var(--line); }} h3 {{ font-size:17px; margin:24px 0 8px; }}
p, li {{ max-width:78ch; }}
a {{ color:var(--acc); }}
code {{ background:var(--head); padding:1px 5px; border-radius:4px; font:13px ui-monospace,Menlo,Consolas,monospace; }}
pre {{ background:var(--head); padding:12px 14px; border-radius:8px; overflow:auto; }} pre code {{ background:none; padding:0; }}
.tw {{ overflow-x:auto; margin:12px 0 20px; border:1px solid var(--line); border-radius:8px; background:var(--card); }}
table {{ border-collapse:collapse; width:100%; font-size:14.5px; }}
th, td {{ padding:8px 10px; text-align:left; vertical-align:top; border-bottom:1px solid var(--line); }}
th {{ background:var(--head); font-weight:600; white-space:nowrap; }} tr:last-child td {{ border-bottom:0; }}
td:first-child {{ white-space:nowrap; font-weight:600; }}
blockquote {{ margin:12px 0; padding:8px 14px; border-left:3px solid var(--acc); background:var(--head); border-radius:0 8px 8px 0; }}
hr {{ border:0; border-top:1px solid var(--line); margin:28px 0; }}
.lv {{ font-size:13px; }} .lv-r {{ color:var(--r); }} .lv-o {{ color:var(--o); }} .lv-g {{ color:var(--g); }}
.legend {{ display:flex; gap:16px; flex-wrap:wrap; padding:8px 12px; border:1px solid var(--line); border-radius:8px; background:var(--card); font-size:14px; margin:12px 0; }}
@media (max-width: 860px) {{ .wrap {{ grid-template-columns:1fr; }} nav {{ position:static; max-height:none; border-right:0; border-bottom:1px solid var(--line); padding:0 0 12px; }} }}
@media print {{ nav {{ display:none; }} .wrap {{ display:block; }} }}
</style></head>
<body><div class="wrap">
<nav><strong>Mục lục</strong>{toc}</nav>
<main>
<div class="legend"><span><span class="lv lv-r">●</span> Bắt buộc</span><span><span class="lv lv-o">●</span> Nên</span><span><span class="lv lv-g">●</span> Tham khảo</span><span>Nội bộ · thang bot</span></div>
{body}
</main></div></body></html>'''
out = ROOT / (pathlib.Path(NAME).stem + '.html')
out.write_text(html, encoding='utf-8')
print('đã ghi', out, len(html) // 1024, 'KB')
