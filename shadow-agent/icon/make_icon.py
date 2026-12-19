from PIL import Image, ImageDraw, ImageFilter
S=1024
def build():
    im=Image.new('RGB',(S,S))
    px=im.load()
    for y in range(S):
        t=y/S
        c=(int(8+16*t),int(18+44*t),int(34+70*t))
        for x in range(S): px[x,y]=c
    im=im.convert('RGBA')
    # light streak
    ov=Image.new('RGBA',(S,S),(0,0,0,0)); d=ImageDraw.Draw(ov)
    d.polygon([(0,0),(520,0),(0,520)],fill=(70,150,210,38))
    im=Image.alpha_composite(im,ov)
    d=ImageDraw.Draw(im)
    cx,cy=S//2,S//2+10
    # crosshair ring
    for r,w,a in [(400,14,255),(372,4,120)]:
        d.ellipse([cx-r,cy-r,cx+r,cy+r],outline=(25,211,243,a),width=w)
    for ang in [(0,-1),(0,1),(-1,0),(1,0)]:
        x0,y0=cx+ang[0]*340,cy+ang[1]*340; x1,y1=cx+ang[0]*440,cy+ang[1]*440
        d.line([x0,y0,x1,y1],fill=(25,211,243,255),width=16)
    # suit shoulders
    d.polygon([(cx-300,cy+330),(cx-250,cy+150),(cx-110,cy+90),(cx+110,cy+90),(cx+250,cy+150),(cx+300,cy+330)],fill=(14,16,22,255))
    # shirt V
    d.polygon([(cx-80,cy+90),(cx+80,cy+90),(cx,cy+250)],fill=(238,242,248,255))
    # tie
    d.polygon([(cx-22,cy+130),(cx+22,cy+130),(cx+34,cy+300),(cx,cy+330),(cx-34,cy+300)],fill=(200,40,52,255))
    d.polygon([(cx-30,cy+112),(cx+30,cy+112),(cx+14,cy+140),(cx-14,cy+140)],fill=(150,28,40,255))
    # lapels
    d.polygon([(cx-110,cy+90),(cx-80,cy+90),(cx,cy+250),(cx-40,cy+330),(cx-170,cy+200)],fill=(24,28,38,255))
    d.polygon([(cx+110,cy+90),(cx+80,cy+90),(cx,cy+250),(cx+40,cy+330),(cx+170,cy+200)],fill=(24,28,38,255))
    # neck + head
    d.rectangle([cx-48,cy+30,cx+48,cy+100],fill=(200,150,118,255))
    d.ellipse([cx-135,cy-250,cx+135,cy+80],fill=(214,166,132,255))
    # hair
    d.pieslice([cx-142,cy-262,cx+142,cy+10],180,360,fill=(24,18,14,255))
    d.polygon([(cx-142,cy-130),(cx-100,cy-200),(cx-60,cy-130)],fill=(24,18,14,255))
    # sunglasses
    d.rounded_rectangle([cx-120,cy-120,cx-8,cy-40],radius=26,fill=(8,8,10,255))
    d.rounded_rectangle([cx+8,cy-120,cx+120,cy-40],radius=26,fill=(8,8,10,255))
    d.rectangle([cx-10,cy-100,cx+10,cy-86],fill=(8,8,10,255))
    d.line([cx-110,cy-108,cx-70,cy-108],fill=(25,211,243,255),width=8)
    d.line([cx+18,cy-108,cx+58,cy-108],fill=(25,211,243,255),width=8)
    # mouth
    d.line([cx-34,cy+20,cx+34,cy+20],fill=(120,70,60,255),width=8)
    return im.convert('RGB')
base=build()
base.save('icon_1024.png')
sizes={'mdpi':48,'hdpi':72,'xhdpi':96,'xxhdpi':144,'xxxhdpi':192}
import os
for k,v in sizes.items():
    os.makedirs(f'res/mipmap-{k}',exist_ok=True)
    sq=base.resize((v,v),Image.LANCZOS)
    sq.save(f'res/mipmap-{k}/ic_launcher.png')
    sq.save(f'res/mipmap-{k}/ic_launcher_foreground.png')
    m=Image.new('L',(v*4,v*4),0); ImageDraw.Draw(m).ellipse([0,0,v*4-1,v*4-1],fill=255); m=m.resize((v,v),Image.LANCZOS)
    r=sq.convert('RGBA'); r.putalpha(m); r.save(f'res/mipmap-{k}/ic_launcher_round.png')
print('ok')
