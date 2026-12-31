// Two copper layers, 0.25 mm raster. Only a change of layer requires a drilled via.
// Each keepout cell stores a permitted net, zero for free or -1 for blocked.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#define W 481
#define H 305
#define N (W*H)
#define L (2*N)
static int copper[2][L],noVia[N],prev[L],dist[L],mark[L],seq;
typedef struct {int idx,f,g;} Entry;
static Entry queue[6*L];
int count;
void push(int i,int f,int g){
 int n=++count;
 while(n>1&&queue[n/2].f>f){queue[n]=queue[n/2];n/=2;}
 queue[n]=(Entry){i,f,g};
}
Entry pop(){
 Entry a=queue[1],v=queue[count--];int i=1;
 while(i*2<=count){int j=i*2;if(j<count&&queue[j+1].f<queue[j].f)j++;
 if(v.f<=queue[j].f)break;queue[i]=queue[j];i=j;}
 queue[i]=v;return a;
}
void lock(int*p,int key){if(!*p)*p=key;else if(*p!=key)*p=-1;}
void obstacle(int net,double x,double y,double radius,int layer,int drill){
 int r=(int)ceil((radius+1)*4);
 for(int i=(int)(x*4)-r;i<=x*4+r;i++)for(int j=(int)(y*4)-r;j<=y*4+r;j++){
  if(i<0||i>=W||j<0||j>=H)continue;
  double d=hypot(i*.25-x,j*.25-y)-radius;
  for(int k=0;k<2;k++)if(d<.215+(k?.22:.1))
    for(int side=0;side<2;side++)if(layer==side||layer<0)lock(&copper[k][side*N+j*W+i],net);
  if(d<.565)lock(&noVia[j*W+i],drill?-1:net);
 }
}
int heuristic(int i,int x,int y){
 int dx=abs(i%W-x),dy=abs(i%N/W-y);return 10*(dx+dy)-6*(dx<dy?dx:dy);
}
int trace(int key,int wide,int start,int end){
 int tx=end%W,ty=end/W;count=0;seq++;
 for(int side=0;side<2;side++){
  int u=start+side*N;prev[u]=-1;dist[u]=0;mark[u]=seq;push(u,0,0);
 }
 const int step[]={1,-1,W,-W,W+1,W-1,-W+1,-W-1};
 while(count){
  Entry a=pop();int i=a.idx;
  if(dist[i]!=a.g)continue;
  if(i%N==end){
   int viaPos[100],vn=0;
   for(int u=i;u>=0;u=prev[u]){
    int v=prev[u],isVia=v>=0&&v/N!=u/N;
    if(isVia){
     for(int q=0;q<vn;q++)if(hypot(u%W-viaPos[q]%W,u%N/W-viaPos[q]/W)<4){
       noVia[u%N]=-1;return -1;
     }
     viaPos[vn++]=u%N;
    }
   }
   for(int u=i;u>=0;u=prev[u]){
    int v=prev[u],isVia=v>=0&&v/N!=u/N;
    obstacle(key,.25*(u%W),.25*(u%N/W),isVia?.35:(wide?.22:.10),isVia?-1:u/N,isVia);
    printf("%d ",u);
   }
   puts("");return 1;
  }
  for(int k=0;k<9;k++){
   int u=k==8?(i<N?i+N:i-N):i+step[k],p=u%N;
   int x=u%W,y=p/W;
   if(x<4||x>W-5||y<4||y>H-5)continue;
   int c=copper[wide][u];
   if(c&&c!=key)continue;
   if(k==8&&noVia[p]&&noVia[p]!=key)continue;
   if(k>=4&&k<8){
    int m=copper[wide][i+(x-i%W)],n=copper[wide][u-(x-i%W)];
    if((m&&m!=key)||(n&&n!=key))continue;
   }
   int g=a.g+(k==8?115:k>=4?14:10);
   if(prev[i]>=0&&i-prev[i]!=u-i)g+=5;
   if(mark[u]==seq&&dist[u]<=g)continue;
   dist[u]=g;prev[u]=i;mark[u]=seq;
   push(u,g+heuristic(u,tx,ty),g);
  }
 }
 puts("FAIL");return 0;
}
int main(){
 int n,key,ly,d;double x,y,r;
 if(scanf("%d",&n)!=1)return 1;
 for(int k=0;k<n;k++){
  if(scanf("%d%lf%lf%lf%d%d",&key,&x,&y,&r,&ly,&d)!=6)return 2;
  obstacle(key,x,y,r,ly,d);
 }
 int s,t,w;
 while(scanf("%d%d%d%d",&key,&w,&s,&t)==4)while(trace(key,w,s,t)<0){}
 return 0;
}
