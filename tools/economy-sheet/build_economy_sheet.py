"""Build CrystalFill_Economy_Monetization.xlsx (2 sheets) — analog of 'Hệ thống monet hiện tại' + 'Giả định economy theo từng kịch' of FairShot_Economy_Monetization.xlsx.
usage: /tmp/rea_venv/bin/python -I tools/economy-sheet/build_economy_sheet.py <out.xlsx>
Output belongs in private/economy/ (gitignored: internal config). Recalculate/verify with LibreOffice: see README.md."""
import sys
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import openpyxl
from openpyxl.worksheet.properties import PageSetupProperties
from data import level_stats
from consts import SHEET_MAIN, SHEET_SIM
import blocks_a
import blocks_b
import blocks_c

WIDTHS = {"A": 40, "B": 26, "C": 36, "D": 26, "E": 28, "F": 26, "G": 20, "H": 16, "I": 16, "J": 16, "K": 14, "L": 14, "M": 16, "N": 13, "O": 13, "P": 13, "Q": 13, "R": 14}


def main(out):
    S = level_stats()
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = SHEET_MAIN
    ws.sheet_view.showGridLines = False
    for col, w in WIDTHS.items():
        ws.column_dimensions[col].width = w
    blocks_a.title_block(ws, S)
    blocks_a.section1(ws)
    blocks_a.section2(ws, S)
    blocks_a.section3(ws, S)
    blocks_b.section4(ws)
    blocks_b.section5(ws)
    blocks_b.section6(ws)
    blocks_b.section7(ws)
    ws.freeze_panes = "B4"
    ws.page_setup.orientation = "landscape"
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0
    ws.sheet_properties.pageSetUpPr = PageSetupProperties(fitToPage=True)
    blocks_c.build_sim(wb.create_sheet(SHEET_SIM), S)
    wb.save(out)
    print("saved", out, "| tiers", S["count"], S["avg_sec"], "| human fail", round(S["human_fail"], 4))


if __name__ == "__main__":
    main(sys.argv[1])
