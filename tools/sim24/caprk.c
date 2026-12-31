/* SIM24 independent scalar path for the released-load experiment.
 * SI units. No drivers or serial access. All inputs and outputs are arrays
 * of doubles. The six state elements are theta, sag, payout and their rates.
 * Window and Kelvin/viscous forces use unilateral contacts at every substage.
 */
#include <math.h>
#include <stddef.h>
#ifdef _WIN32
#define PUBLIC __declspec(dllexport)
#else
#define PUBLIC
#endif
static double hi(double a,double b){return a>b?a:b;}
static double min2(double a,double b){return a<b?a:b;}
typedef struct {
 double inv[9],A[9],G[3],lever,seat,arm,rotD,bendD,shock,fluid,visc,cap,lash,sense,pitch,v0,mass,mu,reach,biasT,biasF,entry,slot;
} Input;
typedef struct {double n,cord,drag;} Out;

static Out rhs(const Input* p, const double* y, double* d, double stop,int hit){
 const double N=hi(0,(p->G[0]+p->rotD*y[3])/p->lever+p->seat*p->lever*y[0]);
 const double delta=y[2]-stop;
 const double cord=delta>0?p->shock*delta+p->fluid*hi(0,y[5]):0.;
 const double drag=delta<=0&&!hit&&y[2]>=p->lash?min2(p->cap,p->visc*hi(0,y[5])):0;
 const double a=p->G[0]-p->lever*N,b=-p->arm*y[1]-p->bendD*y[4],c=p->G[2]-cord-drag;
 for(int i=0;i<3;i++){
  const double *q=p->inv+3*i;
  d[i]=y[3+i];
  d[i+3]=q[0]*a+q[1]*b+q[2]*c;
 }
 Out r={N,cord,drag};return r;
}
static double sq(double x){return x*x;}
static void solve(const Input* p,double dt,int count,double* z){
 double A=p->biasT/(p->seat*sq(p->lever)),B=p->biasF/p->arm;
 double y[6]={A,B,0,0,0,p->v0},u[6],d[6],d2[6],d3[6],d4[6];
 double start=.5*(p->A[8]*sq(y[5])+p->seat*sq(p->lever*A)+p->arm*sq(B));
 double rest=p->G[0]/p->lever;
 double stop=100.,work=0.,prev=0.;
 int event=(int)ceil(p->sense/dt);
 int hit=0;
 for(int j=0;j<26;j++)z[j]=0;
 z[16]=z[18]=rest+p->biasT/p->lever;
 for(int n=0;n<=count;n++){
  if(n==event){
   z[1]=1000*y[2];stop=y[2]+p->pitch;z[2]=1000*stop;
  }
  Out r=rhs(p,y,d,stop,hit);
  if(!n)z[0]=d[5];
  if(y[2]>=stop && !hit){z[23]=1000*n*dt;hit=1;}
  if(!hit){z[3]=hi(z[3],1000*y[5]);if(n>=event&&y[5]<0)z[20]++;}
  z[5]=hi(z[5],1000*(.384*(y[0]-A)+y[1]-B+y[2]));
  z[6]=hi(z[6],1000*(y[2]-stop));
  z[7]=hi(z[7],r.cord+r.drag);
  z[8]=hi(z[8],p->mass*sqrt(sq(9.81-.384*d[3]-d[4]-d[5])+sq(p->reach*d[3]))/(2*p->mu));
  z[9]=hi(z[9],r.n);
  z[10]=hi(z[10],1000*fabs(y[1]));
  z[11]=hi(z[11],r.n*1000/p->seat);
  z[12]=hi(z[12],1000*fabs(y[0]));
  z[13]=hi(z[13],1000*fabs(y[5]));
  z[15]=hi(z[15],r.cord);
  z[16]=min2(z[16],r.n);
  if(r.n<=0)z[19]++;
  z[22]=hi(z[22],-1000*(rest/p->seat+p->lever*y[0]));
  z[24]=hi(z[24],r.drag);
  const double power=(r.n-rest-p->seat*p->lever*y[0])*p->lever*y[3]+p->bendD*sq(y[4])+
          (r.drag+r.cord-p->shock*hi(y[2]-stop,0.))*y[5];
  if(n)work+=.5*dt*(power+prev);
  prev=power;
  if(n==count)break;
  for(int k=0;k<6;k++)u[k]=y[k]+.5*dt*d[k];
  rhs(p,u,d2,stop,hit);
  for(int k=0;k<6;k++)u[k]=y[k]+.5*dt*d2[k];
  rhs(p,u,d3,stop,hit);
  for(int k=0;k<6;k++)u[k]=y[k]+dt*d3[k];
  rhs(p,u,d4,stop,hit);
  for(int k=0;k<6;k++)y[k]+=dt/6.*(d[k]+2*d2[k]+2*d3[k]+d4[k]);
 }
 z[4]=1000*(p->slot*1000/hi(1,z[3])-p->entry);
 for(int a=0;a<3;a++)for(int b=0;b<3;b++)z[14]+=500*y[3+a]*y[3+b]*p->A[3*a+b];
 z[17]=fabs(z[14]+500*(p->seat*sq(p->lever*y[0])+p->arm*sq(y[1])+p->shock*sq(hi(y[2]-stop,0)))+
       1000*(work-p->G[2]*y[2]-start));
 z[21]=p->entry*z[3];
 z[25]=1.2*z[24]*8.2/(6.*cos(.3490658503988659));
}
PUBLIC int sim24_rk(int n,int m,const Input* p,double dt,int count,double* peaks){
 if(sizeof(Input)!=sizeof(double)*m||n<=0||!(dt>0)||count<=0)return -1;
 for(int i=0;i<n;i++)solve(p+i,dt,count,peaks+26*i);
 return n;
}
