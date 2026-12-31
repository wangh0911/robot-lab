import math, numpy as np
from PIL import Image,ImageDraw
import cv2 as cv
from functools import lru_cache
@lru_cache(1)
def drive_base():
 from render import read,col,bgr,text,DARK,INK,MUT,MINT
 p=Image.new('RGB',(984,744),DARK);d=ImageDraw.Draw(p)
 text(d,(40,58),'双履带  /  俯视运动示意',40)
 text(d,(936,58),'米 / 秒',31,MUT,anchor='rm')
 for x in range(42,970,74):
  for y in range(112,627,74):d.ellipse((x,y,x+5,y+5),'#466176')
 text(d,(46,671),'左侧',35,MUT)
 text(d,(555,671),'右侧',35,MUT)
 paths=read('paths')
 return bgr(p),paths,np.array([(188+r['x']*560,482-r['y']*560)for r in paths],np.int32)
def drawdrive(top,u):
 from render import col,MINT,AMB,INK,BG
 bg,ps,line=drive_base()
 f=min(int(225*u),224);s=ps[f]
 top[:]=bg
 cv.polylines(top,[line[:f+1]],False,col(MINT),5,cv.LINE_AA)
 x,y=line[f];a=s['a']
 c=math.cos(a);b=math.sin(a)
 def xy(v,w):return round(x+v*c-w*b),round(y-v*b-w*c)
 def block(j,k,r,m,clr):
  pts=np.array([xy(j+i*r,k+l*m)for i,l in [(-1,-1),(-1,1),(1,1),(1,-1)]],np.int32)
  cv.fillConvexPoly(top,pts,col(clr),cv.LINE_AA)
 block(0,0,72,76,INK)
 for sign,side,x0,clr in [(1,'l',158,MINT),(-1,'r',668,AMB)]:
  v=s[side]
  block(0,sign*85,96,23,BG)
  for j in range(-86,88,15):block(j,sign*85,4,19,'#475F6A')
  cv.arrowedLine(top,xy(-22 if v>0 else 22,sign*87),xy(360*v,sign*87),col(clr),10,cv.LINE_AA,tipLength=.30)
  cv.putText(top,f'{v:+.3f}',(x0,688),cv.FONT_HERSHEY_DUPLEX,1.62,col(clr),3,cv.LINE_AA)
 block(23,0,39,48,BG)
 block(40,-25,10,5,MINT);block(40,25,10,5,MINT)
