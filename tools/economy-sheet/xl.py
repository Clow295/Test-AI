"""Tiny styling helpers; palette copied from FairShot_Economy_Monetization.xlsx ('Hệ thống monet hiện tại')."""
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

FILL = {"title": "A4C2F4", "head": "C9DAF8", "input": "FFF2CC", "calc": "B7E1CD", "val": "FCE8B2", "bundle": "F6F8F9", "warn": "F4CCCC"}
_thin = Side(style="thin", color="999999")
BORDER = Border(left=_thin, right=_thin, top=_thin, bottom=_thin)
FMT = {"int": "#,##0", "d1": "#,##0.0", "d2": "#,##0.00", "d3": "0.000", "usd": '"$"#,##0.00', "vnd": "#,##0[$ ₫]", "pct": "0.0%"}


def put(ws, addr, value, kind=None, fmt=None, bold=False, align="center", wrap=False, size=None, color=None, border=True):
    """kind: title|head|input|calc|val|bundle|warn|None. input = number typed/taken from config (editable); calc/val = formula."""
    c = ws[addr]
    c.value = value
    c.font = Font(name="Arial", bold=bold or kind in ("title", "head"), size=size or (24 if kind == "title" else None), color=color)
    if kind in FILL:
        c.fill = PatternFill("solid", fgColor=FILL[kind])
    c.alignment = Alignment(horizontal=align, vertical="center", wrap_text=wrap)
    if fmt:
        c.number_format = FMT.get(fmt, fmt)
    if border and kind is not None:
        c.border = BORDER
    return c


def text(ws, addr, value, bold=False, wrap=False, size=None, color=None, align="left"):
    return put(ws, addr, value, None, None, bold, align, wrap, size, color, border=False)


def merge(ws, rng, value, kind=None, **kw):
    first = rng.split(":")[0]
    put(ws, first, value, kind, **kw)
    ws.merge_cells(rng)
    if kind:  # border on every cell of the merged area
        for row in ws[rng]:
            for c in row:
                c.border = BORDER
                if kind in FILL:
                    c.fill = PatternFill("solid", fgColor=FILL[kind])


def banner(ws, row, label, last_col="R"):
    merge(ws, f"A{row}:{last_col}{row}", label, "title", size=13, align="left")
    ws.row_dimensions[row].height = 22


def header_row(ws, row, labels, start_col=1, height=32):
    for i, lab in enumerate(labels):
        put(ws, f"{get_column_letter(start_col + i)}{row}", lab, "head", wrap=True)
    ws.row_dimensions[row].height = height
