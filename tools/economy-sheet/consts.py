"""Names / addresses shared by the two sheets (kept apart to avoid circular imports)."""
SHEET_MAIN = "Hệ thống monet CrystalFill"
SHEET_SIM = "Giả định economy"
SIM_FIRST, SIM_LAST = 7, 106        # rows of level 1..100 in SHEET_SIM (row 6 = level 0 / start gold)
Q_MAIN = "'" + SHEET_MAIN + "'!"    # quoted prefix for formulas
Q_SIM = "'" + SHEET_SIM + "'!"
# reward table of SHEET_MAIN (rows 31-33 = Normal / Hard / Super Hard)
KEYS, NOW, X3, OLD = "$A$31:$A$33", "$B$31:$B$33", "$C$31:$C$33", "$D$31:$D$33"
ADMULT = "$B$35"
