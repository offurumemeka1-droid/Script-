#!/usr/bin/env python3
# decoy.py <out.pdf> -- two-page believable invoice
import zlib, sys

OUT = sys.argv[1]
ITEMS = [
    ("A-1182", "Hex bolt M12x80 galv.", 400, 1.24),
    ("A-2041", "Flange gasket DN50", 120, 3.85),
    ("B-7710", "Steel bracket 120mm", 60, 9.40),
    ("C-3390", "Threaded rod M10 1m", 25, 6.10),
    ("D-0042", "Assembly labour (h)", 6, 68.00),
]

def body(page):
    L = ["BT /F1 22 Tf 60 790 Td (Acme Industrial Supply GmbH) Tj ET",
         "BT /F1 9 Tf 60 772 Td (Industriestrasse 14 - 70565 Stuttgart - VAT DE811907980) Tj ET",
         "0.7 w 60 762 m 535 762 l S"]
    if page == 1:
        L += ["BT /F1 18 Tf 60 726 Td (Rechnung 0412) Tj ET",
              "BT /F1 10 Tf 60 706 Td (Kunde: Nordwerk Fertigung AG, Werk 2) Tj ET",
              "BT /F1 10 Tf 60 690 Td (Bestellung: PO-2026-88413 vom 24.11.2026) Tj ET",
              "BT /F1 10 Tf 60 674 Td (Zahlungsziel: 14 Tage netto) Tj ET",
              "BT /F1 9 Tf 60 646 Td (Pos) Tj ET",
              "BT /F1 9 Tf 110 646 Td (Artikel) Tj ET",
              "BT /F1 9 Tf 300 646 Td (Menge) Tj ET",
              "BT /F1 9 Tf 370 646 Td (Einzel) Tj ET",
              "BT /F1 9 Tf 450 646 Td (Summe) Tj ET",
              "0.4 w 60 640 m 535 640 l S"]
        y = 622
        for sku, name, qty, price in ITEMS:
            L.append("BT /F1 9 Tf 60 %d Td (%s) Tj ET" % (y, sku))
            L.append("BT /F1 9 Tf 110 %d Td (%s) Tj ET" % (y, name))
            L.append("BT /F1 9 Tf 300 %d Td (%d) Tj ET" % (y, qty))
            L.append("BT /F1 9 Tf 370 %d Td (%.2f) Tj ET" % (y, price))
            L.append("BT /F1 9 Tf 450 %d Td (%.2f) Tj ET" % (y, qty * price))
            y -= 20
        L += ["0.4 w 60 %d m 535 %d l S" % (y + 10, y + 10),
              "BT /F1 10 Tf 370 %d Td (Netto) Tj ET" % (y - 10),
              "BT /F1 10 Tf 450 %d Td (1.849,40) Tj ET" % (y - 10),
              "BT /F1 10 Tf 370 %d Td (19%% USt.) Tj ET" % (y - 30),
              "BT /F1 10 Tf 450 %d Td (351,39) Tj ET" % (y - 30),
              "BT /F1 12 Tf 370 %d Td (Gesamt) Tj ET" % (y - 56),
              "BT /F1 12 Tf 450 %d Td (2.200,79 EUR) Tj ET" % (y - 56)]
    else:
        L += ["BT /F1 16 Tf 60 726 Td (Zahlungsinformationen) Tj ET",
              "BT /F1 10 Tf 60 700 Td (IBAN: DE44 5001 0517 5407 3249 31) Tj ET",
              "BT /F1 10 Tf 60 684 Td (BIC: INGDDEFFXXX - Bank: ING-DiBa) Tj ET",
              "BT /F1 10 Tf 60 668 Td (Verwendungszweck: 0412 / PO-2026-88413) Tj ET",
              "BT /F1 10 Tf 60 630 Td (Die Rechnung entspricht den vereinbarten) Tj ET",
              "BT /F1 10 Tf 60 614 Td (Liefer- und Zahlungsbedingungen.) Tj ET",
              "BT /F1 9 Tf 60 560 Td (Hinweis: Der Rechnungsanhang liegt als) Tj ET",
              "BT /F1 9 Tf 60 546 Td (Archiv bei und ist separat zu oeffnen.) Tj ET"]
    L.append("BT /F1 8 Tf 60 80 Td (Seite %d von 2 - Amtsgericht Stuttgart HRB 71 442) Tj ET" % page)
    return "\n".join(L).encode("latin-1")

def st(d):
    z = zlib.compress(d)
    return b"<< /Length %d /Filter /FlateDecode >>\nstream\n" % len(z) + z + b"\nendstream"

o = {
 1: b"<< /Type /Catalog /Pages 2 0 R >>",
 2: b"<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>",
 3: b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 7 0 R >>",
 4: b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 8 0 R >>",
 5: b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
 6: b"<< /Producer (Acme ERP 4.2) /Title (Rechnung 0412) >>",
 7: st(body(1)),
 8: st(body(2)),
}
b = bytearray(b"%PDF-1.4\n")
off = {}
for n in sorted(o):
    off[n] = len(b)
    b += b"%d 0 obj\n" % n + o[n] + b"\nendobj\n"
x = len(b)
b += b"xref\n0 %d\n0000000000 65535 f \n" % (len(o) + 1)
for n in sorted(o):
    b += b"%010d 00000 n \n" % off[n]
b += b"trailer\n<< /Size %d /Root 1 0 R /Info 6 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(o) + 1, x)
open(OUT, "wb").write(b)
print("wrote", OUT)
