"""Styling helpers that reproduce the look of Crystal_Fill_Level_Design_Deconstruction_v1.xlsx
(header Calibri 12 bold white on 1F497D / 2E75B6, thin borders, wrapped text, freeze panes, autofilter)."""
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.cell.cell import ILLEGAL_CHARACTERS_RE

DARK, MID = "1F497D", "2E75B6"
HARD, VHARD = "FCE4D6", "F4B084"
THIN = Side(style="thin", color="000000")
BORDER = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)
HFONT = Font(name="Calibri", size=12, bold=True, color="FFFFFF")
BFONT = Font(name="Calibri", size=11)
CENTER = Alignment(horizontal="center", vertical="center", wrap_text=True)
CENTER_B = Alignment(horizontal="center", vertical="bottom")
WRAP = Alignment(vertical="center", wrap_text=True)
WRAP_TOP = Alignment(vertical="top", wrap_text=True)


def header(ws, headers, widths, fill=DARK, height=45, row=1, col0=1):
    for i, (h, w) in enumerate(zip(headers, widths)):
        c = ws.cell(row, col0 + i, h)
        c.fill = PatternFill("solid", fgColor=fill)
        c.font, c.alignment, c.border = HFONT, CENTER, BORDER
        ws.column_dimensions[get_column_letter(col0 + i)].width = w
    ws.row_dimensions[row].height = height


def body(c, center=False, wrap=True, fmt=None):
    c.font, c.border = BFONT, BORDER
    c.alignment = CENTER_B if center else (WRAP if wrap else Alignment(vertical="center"))
    if fmt:
        c.number_format = fmt


def put(ws, r, col, v, center=False, wrap=True, fmt=None, fill=None):
    if isinstance(v, str):
        v = ILLEGAL_CHARACTERS_RE.sub("□", v)   # control chars from game strings are not allowed in xlsx
        if len(v) > 32000:
            v = v[:32000] + " ...[truncated]"
    c = ws.cell(r, col, v)
    body(c, center, wrap, fmt)
    if fill:
        c.fill = PatternFill("solid", fgColor=fill)
    return c


def table(ws, headers, widths, rows, fill=DARK, height=28, center_cols=(), freeze="A2", autofilter=True, row_height=None, fmts=None):
    header(ws, headers, widths, fill=fill, height=height)
    fmts = fmts or {}
    for r, row in enumerate(rows, start=2):
        for ci, v in enumerate(row, start=1):
            put(ws, r, ci, v, center=(ci in center_cols), fmt=fmts.get(ci))
        if row_height:
            ws.row_dimensions[r].height = row_height
    if freeze:
        ws.freeze_panes = freeze
    if autofilter and rows:
        ws.auto_filter.ref = f"A1:{get_column_letter(len(headers))}{len(rows) + 1}"
