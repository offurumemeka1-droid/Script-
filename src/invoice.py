"""Minimal PDF content-stream builder for a believable German invoice."""

def esc(s):
    return (s.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
             .replace("\r", " ").replace("\n", " "))

def _w(s, size):
    return len(s) * size * 0.52

class G:
    def __init__(self):
        self.o = []

    def text(self, x, y, size, s, bold=False, gray=0.0):
        self.o.append("BT /%s %g Tf %g g 1 0 0 1 %.2f %.2f Tm (%s) Tj ET"
                      % ("F2" if bold else "F1", size, gray, x, y, esc(s)))

    def right(self, xr, y, size, s, bold=False, gray=0.0):
        self.text(xr - _w(s, size), y, size, s, bold, gray)

    def line(self, x1, y1, x2, y2, w=0.5, gray=0.55):
        self.o.append("%g w %g g %.2f %.2f m %.2f %.2f l S" % (w, gray, x1, y1, x2, y2))

    def box(self, x, y, w, h, gray):
        self.o.append("%g g %.2f %.2f %.2f %.2f re f" % (gray, x, y, w, h))

    def frame(self, x, y, w, h, gray=0.6, lw=0.5):
        self.o.append("%g w %g g %.2f %.2f %.2f %.2f re S" % (lw, gray, x, y, w, h))

    def button(self, x, y, w, h, label):
        self.box(x, y, w, h, 0.84)
        self.frame(x, y, w, h, 0.2, 1.1)
        size = 11.5
        tw = _w(label, size)
        self.text(x + (w - tw) / 2.0, y + h / 2.0 - size / 3.0, size, label, bold=True, gray=0.04)

    def raw(self, s):
        self.o.append(s)

    def out(self):
        return "\n".join(self.o).encode("latin-1", "replace")

ITEMS = [
    ("A-1182", "Hex bolt M12x80 galv.", "Stk", 400, 1.24),
    ("A-2041", "Flange gasket DN50 EPDM", "Stk", 120, 3.85),
    ("B-7710", "Steel bracket 120mm sendz.", "Stk", 60, 9.40),
    ("C-3390", "Threaded rod M10 1m", "Stk", 25, 6.10),
    ("D-0042", "Assembly labour", "h", 6, 68.00),
]

def money(v):
    s = "%.2f" % v
    whole, frac = s.split(".")
    out = ""
    while len(whole) > 3:
        out = "." + whole[-3:] + out
        whole = whole[:-3]
    return whole + out + "," + frac

def head(g, w, title):
    g.box(0, 782, w, 60, 0.93)
    g.text(45, 812, 17, "Acme Industrial Supply GmbH", bold=True)
    g.text(45, 798, 7.5, "Industriestrasse 14 - 70565 Stuttgart", gray=0.35)
    g.text(45, 789, 7.5, "Tel. +49 711 45 89 12-0 - VAT DE811907980", gray=0.35)
    g.right(w - 45, 806, 20, title, bold=True, gray=0.15)
    g.right(w - 45, 792, 8, "Nr. 0412 / 2026", gray=0.4)

def page1(w, h):
    g = G()
    head(g, w, "RECHNUNG")

    g.text(45, 742, 9, "Nordwerk Fertigung AG", bold=True)
    g.text(45, 730, 9, "Werk 2 / Wareneingang")
    g.text(45, 718, 9, "Hafenstrasse 88")
    g.text(45, 706, 9, "70376 Stuttgart")

    g.text(w - 210, 742, 8.5, "Rechnungsdatum", gray=0.45)
    g.right(w - 45, 742, 8.5, "04.12.2026")
    g.text(w - 210, 728, 8.5, "Bestellung", gray=0.45)
    g.right(w - 45, 728, 8.5, "PO-2026-88413")
    g.text(w - 210, 714, 8.5, "Kundennummer", gray=0.45)
    g.right(w - 45, 714, 8.5, "K-4471")
    g.text(w - 210, 700, 8.5, "Zahlungsziel", gray=0.45)
    g.right(w - 45, 700, 8.5, "14 Tage netto")

    g.text(45, 672, 9, "Sehr geehrte Damen und Herren,")
    g.text(45, 658, 9, "vereinbarungsgemaess berechnen wir die folgende Lieferung vom 28.11.2026:")

    top = 630
    g.box(45, top - 14, w - 90, 14, 0.88)
    g.text(50, top - 10.5, 8, "Pos", bold=True)
    g.text(75, top - 10.5, 8, "Artikel", bold=True)
    g.text(300, top - 10.5, 8, "Bezeichnung", bold=True)
    g.text(415, top - 10.5, 8, "Menge", bold=True)
    g.right(492, top - 10.5, 8, "Einzel", bold=True)
    g.right(w - 50, top - 10.5, 8, "Summe", bold=True)

    y = top - 26
    total = 0.0
    for i, (sku, name, unit, qty, price) in enumerate(ITEMS, 1):
        line_total = qty * price
        total += line_total
        g.text(50, y, 8, str(i))
        g.text(75, y, 8, sku)
        g.text(300, y, 8, name)
        g.text(415, y, 8, "%d %s" % (qty, unit))
        g.right(492, y, 8, "%.2f" % price)
        g.right(w - 50, y, 8, "%.2f" % line_total)
        g.line(45, y - 5, w - 45, y - 5, 0.3, 0.85)
        y -= 18

    tax = total * 0.19
    gross = total + tax
    y -= 4
    g.line(45, y + 8, w - 45, y + 8, 0.5, 0.55)
    g.right(430, y - 6, 9, "Netto")
    g.right(w - 50, y - 6, 9, money(total))
    g.right(430, y - 22, 9, "19 % USt.")
    g.right(w - 50, y - 22, 9, money(tax))
    g.line(430, y - 28, w - 45, y - 28, 0.5, 0.55)
    g.right(430, y - 42, 11, "Gesamtbetrag", bold=True)
    g.right(w - 50, y - 42, 11, money(gross) + " EUR", bold=True)

    g.text(45, y - 78, 8, "Alle Preise in EUR. Es gilt die gesetzliche Umsatzsteuer.")
    g.text(45, y - 92, 8, "Lieferung erfolgte vollstaendig und ohne Beanstandung.")

    g.line(45, 70, w - 45, 70, 0.3, 0.8)
    g.text(45, 58, 7, "Acme Industrial Supply GmbH - Amtsgericht Stuttgart HRB 71 442 - USt-IdNr. DE811907980")
    g.text(45, 48, 7, "Geschaeftsfuehrer: M. Ostermann, K. Reidel - Bank: ING-DiBa - IBAN DE44 5001 0517 5407 3249 31")
    g.right(w - 45, 36, 7, "Seite 1 von 2", gray=0.4)
    return g.out()

# page-2 button geometry, shared with the annot Rect in pdf_dropper.py
BTN = (58, 490, 200, 28)   # x, y, w, h

def page2(w, h):
    g = G()
    head(g, w, "RECHNUNG")

    g.text(45, 742, 11, "Zahlungsinformationen", bold=True)
    g.text(45, 718, 9, "IBAN:   DE44 5001 0517 5407 3249 31")
    g.text(45, 704, 9, "BIC:    INGDDEFFXXX")
    g.text(45, 690, 9, "Bank:   ING-DiBa AG, Frankfurt am Main")
    g.text(45, 676, 9, "Verwendungszweck:   0412 / PO-2026-88413")

    g.line(45, 656, w - 45, 656, 0.4, 0.7)

    g.text(45, 636, 9, "Hinweise", bold=True)
    g.text(45, 618, 8.5, "Die Rechnung entspricht den vereinbarten Liefer- und Zahlungsbedingungen.")
    g.text(45, 604, 8.5, "Bei Zahlung nach Fristigkeit berechnen wir 9 % Verzugszinsen p.a.")

    g.box(45, 450, w - 90, 160, 0.95)
    g.frame(45, 450, w - 90, 160, 0.7, 0.6)

    g.text(58, 588, 9.5, "Anlage: Rechnungsarchiv", bold=True)
    g.text(58, 570, 8.5, "Dem Dokument liegt ein Archiv mit den Positionsbestaetigungen,")
    g.text(58, 556, 8.5, "Lieferscheinen und dem Pruefprotokoll bei.")
    g.text(58, 542, 8, "Datei: Invoice_2026.iso", gray=0.4)

    g.button(*BTN, "Rechnung oeffnen")
    g.text(272, 500, 8, "oeffnet das Archiv", gray=0.45)
    g.text(58, 474, 7.5, "Alternativ: Anhang-Leiste des Betrachters oeffnen oder", gray=0.45)
    g.text(58, 463, 7.5, "den Link im Rechnungskopf anklicken.", gray=0.45)

    g.line(45, 70, w - 45, 70, 0.3, 0.8)
    g.text(45, 58, 7, "Acme Industrial Supply GmbH - Amtsgericht Stuttgart HRB 71 442 - USt-IdNr. DE811907980")
    g.right(w - 45, 36, 7, "Seite 2 von 2", gray=0.4)
    return g.out()

def write_pdf(path, pages, extra_trailer=""):
    """pages: list of content-stream bytes. Returns the PDF bytes."""
    import zlib

    n_pages = len(pages)
    objs = {}
    font1 = 3 + n_pages * 2
    font2 = font1 + 1
    info = font2 + 1

    objs[1] = b"<< /Type /Catalog /Pages 2 0 R >>"
    kids = " ".join("%d 0 R" % (3 + i * 2) for i in range(n_pages))
    objs[2] = ("<< /Type /Pages /Kids [%s] /Count %d >>" % (kids, n_pages)).encode()

    for i, content in enumerate(pages):
        pnum = 3 + i * 2
        cnum = pnum + 1
        objs[pnum] = ("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] "
                      "/Resources << /Font << /F1 %d 0 R /F2 %d 0 R >> >> "
                      "/Contents %d 0 R >>" % (font1, font2, cnum)).encode()
        z = zlib.compress(content, 9)
        objs[cnum] = (b"<< /Length %d /Filter /FlateDecode >>\nstream\n" % len(z)) + z + b"\nendstream"

    objs[font1] = b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"
    objs[font2] = b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"
    objs[info] = ("<< /Title (Rechnung 0412) /Author (Acme Industrial Supply GmbH) "
                  "/Producer (Acme ERP 4.2) /Creator (Acme ERP 4.2) "
                  "/CreationDate (D:20261204091500+01'00') >>").encode()

    return assemble(objs, 1, info, extra_trailer)

def assemble(objs, root, info, extra_trailer="", prev=None, base=None):
    import hashlib

    b = bytearray(base if base is not None else b"%PDF-1.7\n%\xe2\xe3\xcf\xd3\n")
    off = {}
    for n in sorted(objs):
        off[n] = len(b)
        b += b"%d 0 obj\n" % n + objs[n] + b"\nendobj\n"

    x = len(b)
    size = max(objs) + 1
    b += b"xref\n0 %d\n0000000000 65535 f \n" % size
    for n in range(1, size):
        if n in off:
            b += b"%010d 00000 n \n" % off[n]
        else:
            b += b"0000000000 65535 f \n"

    rid = hashlib.md5(b).hexdigest().upper()
    trailer = "<< /Size %d /Root %d 0 R /Info %d 0 R /ID [<%s> <%s>]" % (size, root, info, rid, rid)
    if prev is not None:
        trailer += " /Prev %d" % prev
    trailer += " %s >>" % extra_trailer if extra_trailer else " >>"

    b += b"trailer\n" + trailer.encode() + b"\nstartxref\n%d\n%%%%EOF\n" % x
    return bytes(b)
