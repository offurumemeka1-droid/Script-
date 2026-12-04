#!/usr/bin/env python3
"""decoy.py <out.pdf> - the benign two-page invoice placed on the ISO."""
import sys
import invoice

OUT = sys.argv[1]
W, H = 595, 842

pdf = invoice.write_pdf(OUT, [invoice.page1(W, H), invoice.page2(W, H)])
open(OUT, "wb").write(pdf)
print("wrote", OUT, len(pdf), "bytes")
