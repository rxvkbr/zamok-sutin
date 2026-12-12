# Draws the Game Center badges: python3 apple/tools/make-badges.py apple/App/GameCenter.json apple/GameCenter/images  (needs Pillow)
# Draws 512x512 Game Center achievement badges: a night-blue disc, a glow in the achievement's hue, a simple glyph.
import json, math, sys, colorsys
from PIL import Image, ImageDraw, ImageFilter, ImageFont
FONT=next((f for f in ('/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf','/System/Library/Fonts/Supplemental/Georgia Bold.ttf','/Library/Fonts/Georgia Bold.ttf') if __import__('os').path.exists(f)),None)
man, out = sys.argv[1], sys.argv[2]
S=1024; R=S//2
def hsl(h,l=.62,s=.85,a=255):
    r,g,b=colorsys.hls_to_rgb(h/360,l,s); return (int(r*255),int(g*255),int(b*255),a)
def star(d,cx,cy,r1,r2,n,fill,rot=-90):
    pts=[]
    for i in range(n*2):
        r=r1 if i%2==0 else r2; a=math.radians(rot+i*180/n); pts.append((cx+r*math.cos(a),cy+r*math.sin(a)))
    d.polygon(pts,fill=fill)
def glyph(d,name,c,w):
    C=R
    L=lambda pts,wd=w: d.line(pts,fill=c,width=wd,joint="curve")
    E=lambda box,**k: d.ellipse(box,**k)
    if name=="card":
        d.rounded_rectangle((C-150,C-210,C+150,C+210),30,outline=c,width=w); star(d,C,C,80,32,4,c)
    elif name=="cards":
        for k,dx in enumerate((-70,0,70)):
            d.rounded_rectangle((C-120+dx,C-190+abs(dx)//3,C+120+dx,C+190+abs(dx)//3),26,outline=c,width=w-8,fill=(14,18,34,255))
        n=str(CUR["cards"]); fnt=ImageFont.truetype(FONT,140 if len(n)>1 else 200)
        tx=C+70; d.text((tx,C+20),n,font=fnt,fill=c,anchor="mm")
    elif name=="crown":
        L([(C-220,C+130),(C-240,C-120),(C-110,C),(C,C-180),(C+110,C),(C+240,C-120),(C+220,C+130),(C-220,C+130)])
        for x,y in ((C-240,C-120),(C,C-180),(C+240,C-120)): E((x-28,y-28,x+28,y+28),fill=c)
    elif name=="bowl":
        d.chord((C-230,C-170,C+230,C+230),0,180,outline=c,width=w); L([(C-100,C+230),(C+100,C+230)])
        for x,y in ((C-60,C-60),(C+50,C-110),(C,C-190)): star(d,x,y,40,14,4,c)
    elif name=="orb":
        E((C-150,C-150,C+150,C+150),outline=c,width=w)
        for i in range(8):
            a=i*math.pi/4; L([(C+200*math.cos(a),C+200*math.sin(a)),(C+260*math.cos(a),C+260*math.sin(a))])
        E((C-60,C-60,C+60,C+60),fill=c)
    elif name=="shield":
        L([(C,C-230),(C+190,C-160),(C+170,C+60),(C,C+240),(C-170,C+60),(C-190,C-160),(C,C-230)]); L([(C,C-150),(C,C+150)],w-10)
    elif name=="fox":
        L([(C-200,C-200),(C-150,C+20),(C,C+200),(C+150,C+20),(C+200,C-200),(C+60,C-90),(C-60,C-90),(C-200,C-200)])
        E((C-90,C-20,C-50,C+20),fill=c); E((C+50,C-20,C+90,C+20),fill=c); E((C-24,C+120,C+24,C+160),fill=c)
    elif name=="sword":
        L([(C-180,C+180),(C+170,C-170)]); L([(C-170,C+50),(C-50,C+170)]); L([(C+170,C-170),(C+210,C-210)],w-10)
        E((C-220,C+180,C-160,C+240),fill=c)
    elif name=="mask":
        d.chord((C-200,C-220,C+200,C+260),180,360,outline=c,width=w); d.arc((C-200,C-200,C+200,C+260),0,180,fill=c,width=w)
        d.arc((C-130,C-70,C-40,C+10),200,340,fill=c,width=w-10); d.arc((C+40,C-70,C+130,C+10),200,340,fill=c,width=w-10)
        d.arc((C-90,C+40,C+90,C+150),20,160,fill=c,width=w-10)
    elif name=="flower":
        for i in range(6):
            a=i*math.pi/3; x,y=C+120*math.cos(a),C-40+120*math.sin(a); E((x-75,y-75,x+75,y+75),outline=c,width=w-10)
        E((C-50,C-90,C+50,C+10),fill=c); L([(C,C+110),(C,C+250)])
    elif name=="comet":
        for k in range(4): L([(C-230+k*30,C+200-k*80),(C+60,C-60)],w-14-k*4)
        star(d,C+110,C-110,130,50,5,c)
    elif name=="tree":
        d.polygon([(C,C-240),(C+200,C+140),(C-200,C+140)],outline=c,width=w); L([(C,C+140),(C,C+240)])
        for x,y in ((C-60,C+40),(C+70,C+70),(C,C-60),(C-100,C+110),(C+110,C+120)): E((x-22,y-22,x+22,y+22),fill=c)
    elif name=="star":
        pts=[]
        for i in range(10):
            r=240 if i%2==0 else 100; a=math.radians(-90+i*36); pts.append((C+r*math.cos(a),C+r*math.sin(a)))
        L(pts+[pts[0]]); L([pts[0],(C,C)],w-20); L([pts[4],(C,C)],w-20); L([pts[6],(C,C)],w-20)
    elif name=="pot":
        d.rounded_rectangle((C-190,C-60,C+190,C+200),60,outline=c,width=w); L([(C-240,C-60),(C+240,C-60)])
        for x in (C-80,C,C+80): d.arc((x-40,C-260,x+40,C-90),100,260,fill=c,width=w-14)
    elif name=="crystal":
        d.polygon([(C,C-250),(C+150,C-60),(C,C+250),(C-150,C-60)],outline=c,width=w); L([(C-150,C-60),(C+150,C-60)],w-12); L([(C,C-250),(C,C+250)],w-16)
    elif name=="frame":
        d.rounded_rectangle((C-180,C-230,C+180,C+230),20,outline=c,width=w); E((C-80,C-150,C+80,C+30),outline=c,width=w-10); d.arc((C-130,C+40,C+130,C+260),200,340,fill=c,width=w-10)
    elif name=="boat":
        d.polygon([(C-240,C+20),(C+240,C+20),(C+130,C+150),(C-130,C+150)],outline=c,width=w); d.polygon([(C-10,C-240),(C-10,C),(C-180,C)],outline=c,width=w-8)
        d.arc((C-260,C+170,C+260,C+260),200,340,fill=c,width=w-12)
    elif name=="bubble":
        for x,y,r in ((C-60,C+30,170),(C+150,C-140,80),(C+170,C+170,50)):
            E((x-r,y-r,x+r,y+r),outline=c,width=w-6); d.arc((x-r*.7,y-r*.7,x+r*.7,y+r*.7),200,250,fill=c,width=w-10)
    elif name=="note":
        L([(C-80,C+150),(C-80,C-200),(C+170,C-250),(C+170,C+100)]); E((C-200,C+90,C-60,C+200),fill=c); E((C+50,C+40,C+190,C+150),fill=c)
    elif name=="key":
        E((C-230,C-230,C-30,C-30),outline=c,width=w); L([(C-60,C-60),(C+200,C+200)]); L([(C+120,C+120),(C+40,C+200)]); L([(C+190,C+190),(C+120,C+260)])
    elif name=="book":
        L([(C,C-150),(C-220,C-200),(C-220,C+180),(C,C+230),(C+220,C+180),(C+220,C-200),(C,C-150),(C,C+230)])
        for k in range(3): L([(C-170,C-110+k*80),(C-50,C-80+k*80)],w-16); L([(C+170,C-110+k*80),(C+50,C-80+k*80)],w-16)
    elif name=="bread":
        d.rounded_rectangle((C-240,C-100,C+240,C+150),120,outline=c,width=w)
        for x in (C-110,C,C+110): L([(x-40,C-50),(x+40,C+60)],w-10)
    elif name=="leaf":
        for x,y,r in ((C-130,C+60,120),(C+130,C+60,120),(C,C-50,140)): d.ellipse((x-r,y-r,x+r,y+r),outline=c,width=w-6,fill=(14,18,34,255))
        L([(C-220,C+180),(C+220,C+180)]); d.polygon([(C+40,C+150),(C+80,C+80),(C+120,C+150)],fill=c)
    elif name=="flake":
        for i in range(6):
            a=i*math.pi/3; x,y=C+240*math.cos(a),C+240*math.sin(a); L([(C,C),(x,y)])
            for f in (.55,):
                mx,my=C+240*f*math.cos(a),C+240*f*math.sin(a)
                for s in (-1,1): b=a+s*0.7; L([(mx,my),(mx+80*math.cos(b),my+80*math.sin(b))],w-12)
    elif name=="clock":
        E((C-230,C-230,C+230,C+230),outline=c,width=w); L([(C,C),(C,C-160)]); L([(C,C),(C+110,C+40)])
        for i in range(12):
            a=i*math.pi/6; L([(C+190*math.cos(a),C+190*math.sin(a)),(C+215*math.cos(a),C+215*math.sin(a))],w-14)
    elif name=="lantern":
        d.rounded_rectangle((C-130,C-150,C+130,C+190),40,outline=c,width=w); L([(C-170,C-150),(C+170,C-150)]); d.arc((C-70,C-270,C+70,C-130),180,360,fill=c,width=w-8)
        E((C-50,C-20,C+50,C+90),fill=c); L([(C-170,C+190),(C+170,C+190)])
    elif name=="jar":
        d.rounded_rectangle((C-160,C-150,C+160,C+240),60,outline=c,width=w); L([(C-120,C-200),(C+120,C-200)]); L([(C-100,C-200),(C-100,C-150)]); L([(C+100,C-200),(C+100,C-150)])
        for x,y in ((C-60,C),(C+60,C+60),(C,C+150),(C+40,C-60),(C-80,C+120)): E((x-20,y-20,x+20,y+20),fill=c)
    elif name=="bell":
        d.arc((C-170,C-220,C+170,C+120),180,360,fill=c,width=w); L([(C-170,C-50),(C-200,C+150),(C+200,C+150),(C+170,C-50)]); E((C-40,C+160,C+40,C+240),fill=c); L([(C,C-220),(C,C-260)])
    elif name=="door":
        d.arc((C-170,C-250,C+170,C+90),180,360,fill=c,width=w); L([(C-170,C-80),(C-170,C+240),(C+170,C+240),(C+170,C-80)]); L([(C,C-250),(C,C+240)],w-16); E((C+60,C+40,C+100,C+80),fill=c)
    elif name=="fire":
        d.polygon([(C,C-250),(C+150,C-20),(C+160,C+120),(C+60,C+230),(C-60,C+230),(C-160,C+120),(C-150,C-20)],outline=c,width=w)
        d.polygon([(C,C-40),(C+70,C+90),(C,C+190),(C-70,C+90)],fill=c)
    elif name=="block":
        d.polygon([(C-150,C-120),(C+60,C-220),(C+220,C-120),(C+220,C+80),(C+10,C+180),(C-150,C+80)],outline=c,width=w); L([(C-150,C-120),(C+10,C-30),(C+220,C-120)]); L([(C+10,C-30),(C+10,C+180)])
        L([(C-250,C+240),(C+250,C+240)],w-10)
    elif name=="moon":
        d.chord((C-220,C-220,C+220,C+220),60,300,fill=c); d.ellipse((C-120,C-260,C+300,C+180),fill=(0,0,0,0))
        ld=d; ld.ellipse((C-110,C-250,C+290,C+170),fill=(0,0,0,0))
    elif name=="scroll":
        d.rounded_rectangle((C-170,C-200,C+170,C+200),20,outline=c,width=w)
        for k in range(4): L([(C-110,C-110+k*70),(C+110,C-110+k*70)],w-18)
        star(d,C+110,C+150,60,24,5,c)
    elif name=="barrel" or name=="barrels":
        def brl(x,y,sc):
            d.rounded_rectangle((x-130*sc,y-190*sc,x+130*sc,y+190*sc),int(90*sc),outline=c,width=int(w*sc) or 8)
            for k in (-1,1): L([(x-140*sc,y+k*100*sc),(x+140*sc,y+k*100*sc)],int((w-10)*sc))
        if name=="barrel": brl(C,C,1)
        else:
            brl(C-110,C+40,.7); brl(C+110,C+40,.7); brl(C,C-150,.6)
    elif name=="cloak":
        d.polygon([(C,C-220),(C+90,C-170),(C+230,C+230),(C-230,C+230),(C-90,C-170)],outline=c,width=w); E((C-30,C-160,C+30,C-100),fill=c); L([(C,C-100),(C,C+230)],w-18)
    elif name=="map":
        pts=[(C-240,C-170),(C-80,C-230),(C+80,C-170),(C+240,C-230),(C+240,C+170),(C+80,C+230),(C-80,C+170),(C-240,C+230)]
        L(pts+[pts[0]]); L([(C-80,C-230),(C-80,C+170)],w-14); L([(C+80,C-170),(C+80,C+230)],w-14); star(d,C+150,C-20,50,20,4,c)
    elif name=="pair":   # two wizards side by side, a little star between their hats
        for dx in (-120,120):
            x=C+dx; d.polygon([(x,C-90),(x+80,C-40),(x+150,C+230),(x-150,C+230),(x-80,C-40)],outline=c,width=w-8)
            d.polygon([(x,C-240),(x+85,C-70),(x-85,C-70)],fill=c)
        star(d,C,C-170,50,20,4,c)
    elif name=="wisps":  # four small flames in a ring, like four wizards' lights
        for ang in (-90,0,90,180):
            a=math.radians(ang); x,y=C+170*math.cos(a),C+170*math.sin(a)
            d.polygon([(x,y-95),(x+55,y+5),(x+40,y+70),(x,y+95),(x-40,y+70),(x-55,y+5)],outline=c,width=w-14)
            E((x-22,y+15,x+22,y+59),fill=c)
        star(d,C,C,40,16,4,c)
    else: raise SystemExit("no glyph "+name)
d=json.load(open(man))
for a in d["achievements"]:
    CUR=a; h=a["hue"]; img=Image.new("RGBA",(S,S),(8,10,20,255))
    glow=Image.new("RGBA",(S,S),(0,0,0,0)); gd=ImageDraw.Draw(glow)
    for k in range(14,0,-1):
        r=int(R*.95*k/14); gd.ellipse((R-r,R-r,R+r,R+r),fill=hsl(h,.18+.30*(1-k/14),.6,255))
    img.alpha_composite(glow.filter(ImageFilter.GaussianBlur(40)))
    dd=ImageDraw.Draw(img)
    # tiny stars around the rim
    import random; rnd=random.Random(a["id"])
    for _ in range(40):
        ang=rnd.random()*math.tau; rr=R*(.72+rnd.random()*.24); x,y=R+rr*math.cos(ang),R+rr*math.sin(ang); s=rnd.choice((3,4,6))
        dd.ellipse((x-s,y-s,x+s,y+s),fill=(255,240,210,rnd.randint(90,220)))
    dd.ellipse((40,40,S-40,S-40),outline=hsl(h,.7,.7,200),width=10)
    layer=Image.new("RGBA",(S,S),(0,0,0,0)); ld=ImageDraw.Draw(layer)
    glyph(ld,a["glyph"],(255,236,196,255),40)
    halo=layer.filter(ImageFilter.GaussianBlur(18)); 
    tint=Image.new("RGBA",(S,S),hsl(h,.65,.9)); tint.putalpha(halo.getchannel("A"))
    img.alpha_composite(tint); img.alpha_composite(tint); img.alpha_composite(layer)
    img.convert("RGB").resize((512,512),Image.LANCZOS).save(f"{out}/{a['id']}.png",optimize=True)
print("ok")
