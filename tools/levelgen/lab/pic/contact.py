import json,sys
from PIL import Image,ImageDraw
tag=sys.argv[1]; rows=json.load(open(f'out/{tag}-contact.json'))
ALPHA='abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'
S=6; cell=(34*S, 34*S+14); cols=6; n=len(rows); H=((n+cols-1)//cols)*cell[1]
im=Image.new('RGB',(cols*cell[0],H),(30,30,40)); d=ImageDraw.Draw(im)
for i,r in enumerate(rows):
    f,W,Hh,pal,data=r['entry'][:5]; pal=['#'+p for p in pal.split(' ')]
    x0=(i%cols)*cell[0]; y0=(i//cols)*cell[1]
    for y in range(Hh):
        for x in range(W):
            c=pal[ALPHA.index(data[y*W+x])]; d.rectangle([x0+x*S,y0+14+y*S,x0+x*S+S-1,y0+14+y*S+S-1],fill=c)
    d.text((x0+2,y0+1),f"L{r['n']} {r['tier']} {'OK' if r['ok'] else 'x'} {W}x{Hh} K{len(pal)}",fill=(255,255,255))
im.save(f'out/{tag}-contact.png'); print('saved',im.size)
