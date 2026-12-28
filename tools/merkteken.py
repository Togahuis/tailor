# Maakt merkteken.pdf. Gebruik: python3 tools/merkteken.py  (vereist reportlab)
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas
W, H = A4
c = canvas.Canvas('merkteken.pdf', pagesize=A4)
c.setTitle('Meetmerkteken'); c.setAuthor('Togahuis'); c.setSubject('Print op 100% (werkelijke grootte)')
T = lambda y: H - y * mm   # y in mm vanaf de bovenkant

# greepstrook boven
# alles minstens 10 mm van de rand, zodat printers niet automatisch verkleinen
gy = 24
c.setFillColorRGB(.92, .92, .92); c.roundRect(12 * mm, T(gy), W - 24 * mm, (gy - 10) * mm, 3 * mm, stroke=0, fill=1)
c.setFillColorRGB(.25, .25, .25); c.setFont('Helvetica-Bold', 13); c.drawCentredString(W / 2, T(16), 'Greepstrook: hier vasthouden')
c.setFont('Helvetica', 9); c.drawCentredString(W / 2, T(21.5), 'Vingers niet op het zwart-witte vlak. Print op 100% (werkelijke grootte, A4) en plak het op karton.')

# merkteken: 2 x 2 vakken van 80 mm, linksboven en rechtsonder zwart, stip rechtsboven
S = 80; x0 = 25; y0 = 34
c.setFillColorRGB(0, 0, 0)
c.rect(x0 * mm, T(y0 + S), S * mm, S * mm, stroke=0, fill=1)
c.rect((x0 + S) * mm, T(y0 + 2 * S), S * mm, S * mm, stroke=0, fill=1)
c.circle((x0 + S + S / 2) * mm, T(y0 + S / 2), 7 * mm, stroke=0, fill=1)

# controlelijn van 100 mm
ly = y0 + 2 * S + 12; lx = 55
c.setStrokeColorRGB(0, 0, 0); c.setLineWidth(.8); c.line(lx * mm, T(ly), (lx + 100) * mm, T(ly))
c.setFont('Helvetica', 8)
for i in range(0, 101, 5):
    h = 4 if i % 10 == 0 else 2; c.setLineWidth(.6 if i % 10 == 0 else .3)
    c.line((lx + i) * mm, T(ly), (lx + i) * mm, T(ly - h))
    if i % 10 == 0: c.drawCentredString((lx + i) * mm, T(ly + 3.5), str(i // 10))
c.setFont('Helvetica-Bold', 10); c.drawCentredString(W / 2, T(ly + 9), 'Meet deze lijn na: hij hoort 10 cm te zijn. Wijkt hij af, vul dan de gemeten lengte in de app in.')

# houdingen
py = ly + 16
c.setFont('Helvetica-Bold', 11); c.drawString(20 * mm, T(py), 'Zo houd je het vast')
def figure(cx, top, mode):
    s = .26
    X = lambda u: (cx + u * s) * mm; Y = lambda v: T(top + v * s)
    c.setStrokeColorRGB(0, 0, 0); c.setLineWidth(1.3); c.setLineCap(1); c.setFillColorRGB(0, 0, 0)
    c.circle(X(0), Y(12), 12 * s * mm, stroke=1, fill=0)
    c.line(X(0), Y(24), X(0), Y(95))
    if mode == 'diag':
        # halve kwartslag gedraaid: verste arm lijkt korter; armen horizontaal, geen merkteken
        c.line(X(0), Y(95), X(-12), Y(150)); c.line(X(0), Y(95), X(8), Y(150))
        c.line(X(0), Y(30), X(-40), Y(31)); c.line(X(0), Y(30), X(26), Y(31))
        c.setDash(2, 2); c.setLineWidth(.6); c.ellipse(X(-22), Y(158), X(22), Y(146), stroke=1, fill=0)
        c.line(X(-2), Y(152), X(14), Y(147)); c.setDash(); c.setLineWidth(1.3)
        c.setFont('Helvetica', 7); c.drawString(X(26), Y(155), '45°')
        return
    if mode == 'side':
        c.line(X(0), Y(95), X(-4), Y(150)); c.line(X(0), Y(95), X(4), Y(150))
        c.line(X(0), Y(30), X(2), Y(62)); c.line(X(2), Y(62), X(30), Y(70))
        c.rect(X(24), Y(98), 18 * s * mm, 26 * s * mm, stroke=1, fill=0)
        c.rect(X(24), Y(85), 9 * s * mm, 13 * s * mm, stroke=0, fill=1); c.rect(X(33), Y(98), 9 * s * mm, 13 * s * mm, stroke=0, fill=1)
    else:
        c.line(X(0), Y(95), X(-12), Y(150)); c.line(X(0), Y(95), X(12), Y(150))
        c.line(X(0), Y(30), X(-17), Y(90))
        c.line(X(0), Y(30), X(18), Y(86))
        c.rect(X(12), Y(116), 22 * s * mm, 30 * s * mm, stroke=1, fill=0)
        c.rect(X(12), Y(101), 11 * s * mm, 15 * s * mm, stroke=0, fill=1); c.rect(X(23), Y(116), 11 * s * mm, 15 * s * mm, stroke=0, fill=1)
labels = [('front', 'Voorkant', 'In één hand naast je dij.', 'Armen een handbreedte los.'),
          ('back', 'Rugzijde', 'Zoals de voorkant, met je', 'rug naar de camera.'),
          ('side', 'Zijkant', 'Beide handen vóór je, op de', 'kant; ellebogen tegen je zij.'),
          ('diag', 'Schuin (optioneel)', 'Halve kwartslag gedraaid,', 'armen horizontaal, geen merkteken.')]
for i, (m, t, l1, l2) in enumerate(labels):
    cx = 30 + i * 49
    figure(cx, py + 4, m)
    c.setFillColorRGB(0, 0, 0); c.setFont('Helvetica-Bold', 10); c.drawCentredString(cx * mm, T(py + 49), t)
    c.setFont('Helvetica', 7.5); c.drawCentredString(cx * mm, T(py + 54), l1); c.drawCentredString(cx * mm, T(py + 58), l2)
c.setFont('Helvetica', 8); c.setFillColorRGB(.35, .35, .35)
c.drawCentredString(W / 2, T(py + 65), 'Altijd de bedrukte kant recht naar de camera. De schuine foto mag je overslaan; hij maakt de borstomvang nauwkeuriger.')
c.showPage(); c.save()
