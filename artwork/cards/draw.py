"""Redraw the 40-card Retruco baraja and its shared back with stock Python."""
import re
from pathlib import Path
from engraving import *
from suits import numbered, cameo
from courts import court

ROOT=Path(__file__).resolve().parent
SUITS=('coins','cups','swords','clubs')
RANKS=(1,2,3,4,5,6,7,10,11,12)

# The printer's figures share a 12-unit cap height. Open counters and short
# bracketed serifs keep their shapes when a face is reduced to a few dozen pixels.
# Each entry gives the ink width and the closed outlines, including counters.
FIGURES = {
    '0': (7.4, 'M3.7 0 C6.3 0 7.4 2.5 7.4 6 S6.3 12 3.7 12 0 9.5 0 6 1.1 0 3.7 0Z '
               'M3.7 1.65 C2.7 1.65 2.25 3.1 2.25 6 S2.7 10.35 3.7 10.35 5.15 8.9 5.15 6 4.7 1.65 3.7 1.65Z'),
    '1': (5.8, 'M.35 2.2 L3.63 .15 H4.35 V9.85 Q4.35 10.62 5.8 10.7 V12 H0 V10.7 '
               'Q1.95 10.57 1.95 9.85 V3.38 L.55 3.95Z'),
    '2': (7.35, 'M.1 3.08 Q.76 0 3.93 0 C6.1 0 7.25 1.25 7.25 3.35 C7.25 5.35 6.08 6.77 4.36 8.42 '
                'L2.75 10 H5.36 Q6.05 10 6.18 8.95 H7.35 L7.1 12 H.12 V10.58 L2.95 7.2 '
                'Q4.95 4.85 4.95 3.52 Q4.95 1.77 3.56 1.77 Q2.03 1.77 1.54 3.75Z'),
    '3': (7.4, 'M.12 2.56 Q1.02 0 3.86 0 Q7.1 0 7.1 2.99 Q7.1 4.72 5.35 5.65 '
               'Q7.4 6.41 7.4 8.65 Q7.4 12 3.62 12 Q.7 12 0 9.37 L1.5 8.65 '
               'Q2.22 10.23 3.48 10.23 Q5.05 10.23 5.05 8.55 Q5.05 6.62 2.95 6.62 H2.15 V5.05 H2.96 '
               'Q4.8 5.05 4.8 3.29 Q4.8 1.76 3.49 1.76 Q2.3 1.76 1.55 3.25Z'),
    '4': (8, 'M4.16 .1 H6.72 V7.22 H8 V9 H6.72 V10 Q6.72 10.64 7.61 10.74 V12 H3.22 V10.74 '
             'Q4.47 10.61 4.47 10 V9 H0 V7.23Z M4.47 2.94 L1.98 7.22 H4.47Z'),
    '5': (7.5, 'M.95 .15 H7.03 L6.72 2.2 H2.55 L2.32 4.75 Q3.01 4.45 3.9 4.45 '
               'Q7.5 4.45 7.5 8.04 Q7.5 12 3.65 12 Q.92 12 0 9.47 L1.48 8.64 '
               'Q2.25 10.17 3.51 10.17 Q5.14 10.17 5.14 8.18 Q5.14 6.14 3.26 6.14 Q2.07 6.14 1.45 6.9 L.48 6.52Z'),
    '6': (7.6, 'M6.83 1.23 Q6.17 1.67 5.08 2.23 Q2.98 3.35 2.51 5.33 Q3.41 4.77 4.48 4.77 '
               'Q7.6 4.77 7.6 8.12 Q7.6 12 3.84 12 Q0 12 0 7.54 Q0 2.65 5.83 0Z '
               'M3.9 6.38 Q2.32 6.38 2.32 8.14 Q2.32 10.34 3.86 10.34 Q5.33 10.34 5.33 8.32 Q5.33 6.38 3.9 6.38Z'),
    '7': (7.8, 'M.23 .15 H7.8 V1.55 L5.4 6.42 H6.45 L5.9 7.85 H4.81 L3.23 12 H.74 '
               'L2.55 7.85 H1.51 L2.09 6.42 H3.17 L5.42 2.25 H2.38 Q1.58 2.25 1.37 3.57 H0Z'),
}

# Optical adjustments for crowded corners. Each entry scales the plate about
# its centre, then shifts it clear of the printed rank and the border.
# Values are (horizontal scale, vertical scale, x offset, y offset).
CLASSIC_REGISTER = {
    ('coins', 1): (0.978, 0.978, 0, -0.35),
    ('coins', 10): (1, 1, 2.7, 2.3),
    ('coins', 11): (0.935, 0.935, -0.5, -1.1),
    ('coins', 12): (0.975, 0.975, -1.481, 3.667),
    ('cups', 10): (0.986, 0.986, 0.38, 3.13),
    ('cups', 11): (0.941, 0.95, -0.153, -1.55),
    ('cups', 12): (0.95, 0.931, -3.85, 0.58),
    ('swords', 4): (0.985, 0.985, 0, -0.2),
    ('swords', 11): (0.89, 0.872, 2.5, -2.178),
    ('swords', 12): (0.945, 0.945, -2.2, 0.95),
    ('clubs', 1): (1, 1, -0.6, 0),
    ('clubs', 4): (0.96, 0.951, 0, 0),
    ('clubs', 6): (0.98, 0.98, 0, 0),
    ('clubs', 7): (0.98, 0.98, 0, 0),
    ('clubs', 10): (0.99, 0.99, 3.1, 2.5),
    ('clubs', 11): (0.924, 0.906, 1.4, -4.004),
    ('clubs', 12): (0.98, 0.98, -1, 3.6),
}

TABLE_REGISTER = {
    ('coins', 1): (0.936, 0.968, 0, -0.946),
    ('coins', 3): (0.987, 0.976, 0.6, 0),
    ('coins', 4): (0.962, 0.966, 0, 0),
    ('coins', 5): (0.962, 0.966, 0, 0),
    ('coins', 6): (0.962, 0.966, 0, 0),
    ('coins', 7): (0.962, 0.966, 0, 0),
    ('coins', 10): (0.965, 0.98, 3.7, 2.25),
    ('coins', 11): (0.926, 0.896, -1.1, -1.554),
    ('coins', 12): (0.948, 0.941, -0.848, 4.539),
    ('cups', 4): (1, 1, 0, 0.4),
    ('cups', 7): (0.958, 0.946, 0, 0),
    ('cups', 10): (0.947, 0.965, 0.323, 3.065),
    ('cups', 11): (0.931, 0.891, 1.645, -3.044),
    ('cups', 12): (0.941, 0.902, -4.212, -0.741),
    ('swords', 4): (0.946, 0.964, 0, -0.196),
    ('swords', 10): (1, 1, 0.9, 0),
    ('swords', 11): (0.862, 0.84, 2.72, -3.138),
    ('swords', 12): (0.925, 0.945, -3.6, 0.95),
    ('clubs', 1): (0.956, 0.987, -1.274, 0),
    ('clubs', 4): (0.885, 0.91, 0, 0),
    ('clubs', 6): (0.924, 0.946, 0, 0),
    ('clubs', 7): (0.927, 0.946, 0, 0),
    ('clubs', 10): (0.94, 0.975, 3.5, 2.46),
    ('clubs', 11): (0.883, 0.855, 1.338, -4.006),
    ('clubs', 12): (0.945, 0.937, 1.636, 4.042),
}


def figure(rank):
    # Keep a common die for the book-size and table-size indices.
    letters = ''
    offset = 0
    for digit in str(rank):
        width, outline = FIGURES[digit]
        letters += f'<path transform="translate({offset:g})" d="{outline}" fill-rule="evenodd"/>'
        offset += width + 1.36
    return f'<g id="figures" stroke-linejoin="round">{letters}</g>'


def corner_rank(rank,view):
    # Foreshortening takes most of the height out of a seated player's view.
    # A larger impression in the outer margin leaves the central print intact.
    if view == 'table':
        placement=f'translate(7.44 7.74) scale({1.024 if rank>=10 else 1.169} 1.301)'
        weight=.54
    else:
        placement='translate(9.67 9.93) scale(0.788 0.915)'
        weight=0.38
    reserve=f'<use href="#figures" fill="{PAPER}" stroke="{PAPER}" stroke-width="2.36"/>'
    ink=f'<use href="#figures" fill="#111319" stroke="#111319" stroke-width="{weight}"/>'
    return g(reserve+ink,placement,name=f'Rank {rank}')


def pintas(suit,view):
    """Traditional top and bottom suit breaks in the printed inner frame."""
    n=SUITS.index(suit)
    left,top,weight = {'classic':(7.7,7.95,0.96), 'table':(5.36,5.55,1.32)}[view]
    right, bottom=89-left,133-top
    # One third of the rule is divided among the gaps of the marked suits.
    gap=(right-left)/(3*n) if n else 0
    width=(right-left-n*gap)/(n+1)
    b=line(f'M{left} {top}V{bottom} M{right} {top}V{bottom}',weight*.72)
    for i in range(n+1):
        start=left+i*(width+gap)
        for y in (top,bottom):
            b+=f'<path d="M{start:g} {y:g}h{width:g}" stroke="{INK}" stroke-width="{weight}" stroke-linecap="butt"/>'
    return g(b,name=f'{n} suit breaks on each horizontal rule')


def impression(suit,rank,view):
    index=corner_rank(rank,view)
    # Clear the tall figures without covering the horse's feet or a
    # corner pip. Only the crowded dies need moving inside the wider rule.
    register=TABLE_REGISTER if view=='table' else CLASSIC_REGISTER
    sx,sy,dx,dy=register.get((suit,rank),(1,1,0,0))
    picture=g('<use href="#illustration"/>',
              f'translate({44.5+dx:g} {66.5+dy:g}) scale({sx} {sy}) translate(-44.5 -66.5)')
    return picture+pintas(suit,view)+index+g(index,'rotate(180 44.5 66.5)')


def back():
    """Two-way, single-ink back: a diaper field between two engraved rosettes."""
    carmine = '#99212b'
    reserve = '#fffdf5'
    linework = '#f4bbb4'
    b = p('M4.45 4.45 H84.55 V128.55 H4.45Z',carmine,0)
    for offset, width in [(5.48,.48),(6.50,.20),(8.0,.57),(8.82,.18)]:
        b+=p(f'M{offset} {offset} H{89-offset} V{133-offset} H{offset}Z','none',width,reserve)
    # A small interlocking lozenge repeat fills the space around the two discs.
    tile=(line('M0 0 Q2.75 0 2.75 2.75 Q2.75 5.50 5.50 5.50 Q8.25 5.50 8.25 2.75 '
               'Q8.25 0 11 0 M0 11 Q2.75 11 2.75 8.25 Q2.75 5.50 5.50 5.50 '
               'Q8.25 5.50 8.25 8.25 Q8.25 11 11 11 M0 5.50 Q0 2.75 2.75 2.75 '
               'Q5.50 2.75 5.50 0 M5.50 11 Q5.50 8.25 8.25 8.25 Q11 8.25 11 5.50',.23,linework)
          +p('M5.5 3.77 L6.24 5.5 L5.5 7.23 L4.76 5.5Z','none',.18,reserve)
          +c(5.5,5.5,.34,reserve,'none',0))
    b+='<defs><pattern id="diaper" x="0.5" y=".5" width="11" height="11" patternUnits="userSpaceOnUse">'+tile+'</pattern></defs>'
    b+=p('M9.25 9.25 H79.75 V123.75 H9.25Z','url(#diaper)',0)
    # Reuse the cameo as a two-ink engraving.
    def separate(match):
        red,green,blue=bytes.fromhex(match.group(0)[1:])
        return carmine if red+green+blue<456 else reserve
    portrait=re.sub(r'#[a-fA-F0-9]{6}',separate,cameo())
    for angle in (0,180):
        top=''
        # Corner shells and sprays run under the rosette’s outer rings.
        flourish=p('M9.58 9.60 H30.33 Q22.83 10.57 19.32 13.98 Q15.24 15.3 14.01 19.65 '
                   'Q10.58 22.83 9.58 31.55Z',carmine,.32,reserve)
        flourish+=line('M10.79 25.79 Q10.98 18.22 14.90 14.48 Q18.53 10.86 25.40 10.67 '
                      'M11.38 22.11 Q12.24 17.16 15.41 14.96 Q17.23 13.43 20.33 13.18 '
                      'M10.95 11.04 Q15.12 11.04 14.04 12.71 Q13.20 14.06 11.96 13.05 Q11.54 12.34 12.45 12.25 '
                      'M14.61 17.56 Q15.71 15.47 18.31 15.02',.35,reserve)
        top+=flourish+g(flourish,'translate(89 0) scale(-1 1)')
        rosette = ellipse(0,0,23.9,26.45,carmine,reserve,.52)+ellipse(0,0,22.98,25.54,'none',reserve,.22)
        # Lathe-turned engine lines are continuous closed curves; the crest
        # and trough of adjacent turns interlock around the rim.
        for j in range(8):
            points=[]
            for k in range(481):
                t=k*2*pi/480
                r=20.66+1.82*cos(24*t+2*pi*j/8)
                points.append(f'{r*cos(t):.2f} {1.115*r*sin(t):.2f}')
            rosette+=line('M'+' L'.join(points)+'Z',.20,linework if j%2 else reserve)
        rosette+=ellipse(0,0,18.21,20.26,'none',reserve,.40)+ellipse(0,0,17.45,19.42,'none',reserve,.18)
        # Borrow the wreath and profile from the two maker's cards on the
        # reference sheet. A two-way red print remains distinct from an oro.
        for j in range(48):
            rosette+=g(line('M0 -17.2 L.38 -15.82',.21,linework),f'scale(1 1.113) rotate({7.5*j})')
        rosette+=ellipse(0,-1.12,10.95,11.32,reserve,reserve,.31)
        rosette+=ellipse(0,-1.12,10.14,10.53,'none',carmine,.25)
        rosette+=put(portrait,-.5,-.62,.895)
        for sign in (-1,1):
            laurel=line('M.1 15 Q-16 13.8 -12.39 -8.2',.52,reserve)
            for j in range(10):
                t=(j+1)/11
                a=pi*(.53+t*.64)
                x,y=13*cos(a),14*sin(a)
                sprig=p('M0 0 Q-1.85 -2.57 .3 -5 Q1.91 -2.95 0 0Z',reserve,.22,carmine)
                sprig+=line('M0 0 L.26 -3.85',.18,carmine)
                laurel+=put(sprig,x,y,.92,180*a/pi+150)
                if j%3==1: laurel+=c(x,y,.81,reserve,carmine,.25)
            rosette+=g(laurel,f'scale({sign} 1)')
        rosette+=put(palmette().replace(GOLD,reserve).replace(INK,carmine).replace(OCHRE,carmine),0,17,.79)
        top+=g(rosette,'translate(44.5 37.0)')
        b+=g(top,f'rotate({angle} 44.5 66.5)')
    b+=p('M35.13 66.5 Q41.78 66.11 44.5 62.67 Q47.22 66.11 53.87 66.5 '
         'Q47.22 66.89 44.5 70.33 Q41.78 66.89 35.13 66.5Z',carmine,.45,reserve)
    b+=p('M40.3 66.5 Q43.36 66.01 44.5 64.62 Q45.64 66.01 48.7 66.5 '
         'Q45.64 66.99 44.5 68.38 Q43.36 66.99 40.3 66.5Z','none',.29,reserve)
    return b


def printed_plate(drawing):
    # A lithographic tint breaks into small flecks on coloured ink. Restrict
    # the grain to the plate silhouette to leave all exposed stock white.
    return ('<defs><g id="plate">' + drawing + '</g>'
            '<mask id="plate-silhouette" maskUnits="userSpaceOnUse" x="0" y="0" width="89" height="133" '
            'style="mask-type:alpha"><use href="#plate"/></mask></defs>'
            '<use href="#plate"/><rect width="89" height="133" fill="url(#ink-grain)" '
            'mask="url(#plate-silhouette)"/>')


def grain_definition():
    # A seeded screen keeps the vector masters reproducible and the paper
    # texture independent of SVG filters, raster resolution or renderer.
    from random import Random
    rng = Random(1858)
    dark, light = [], []
    for i in range(160):
        x, y = rng.uniform(.3,11.3), rng.uniform(.25,10.2)
        length, height = rng.uniform(.17,.54), rng.uniform(.10,.26)
        mark = (f'M{x:.2f} {y:.2f} q{length*.47:.2f} {-height:.2f} {length:.2f} {-.12*height:.2f} '
                f'q{-length*.14:.2f} {height:.2f} {-length:.2f} {.12*height:.2f}Z')
        (dark if i%3 else light).append(mark)
    return ('<defs><pattern id="ink-grain" width="11.64" height="10.56" patternUnits="userSpaceOnUse">'
            '<path fill="#573d20" opacity=".36" d="'+' '.join(dark)+'"/>'
            '<path fill="#fff6c8" opacity=".65" d="'+' '.join(light)+'"/></pattern></defs>')


GRAIN = grain_definition()


def write(stem,body):
    paper='<rect x=".5" y=".5" width="88" height="132" rx="6.0" fill="'+PAPER+'" stroke="#888884" stroke-width=".36"/>'
    (ROOT/f'{stem}.svg').write_text('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="240" viewBox="0 0 89 133" preserveAspectRatio="none">'+DEFS+GRAIN+paper+body+'</svg>\n')


def render():
    for s,suit in enumerate(SUITS):
        for rank in RANKS:
            body=court(s,rank) if rank>=10 else numbered(suit,rank)
            # Both print sizes live in the master. The atlas builder selects
            # the larger indices before rasterising the same vector artwork.
            marks=('<defs><g id="illustration">'+printed_plate(body)+'</g>'+figure(rank)+
                   ''.join(f'<g id="{view}">'+impression(suit,rank,view)+'</g>'
                           for view in ('classic','table'))+'</defs>')
            write(f'card_{suit}_{rank:02}',marks+'<use href="#classic"/>')
    write('card_back',back())

if __name__=='__main__':
    render()
