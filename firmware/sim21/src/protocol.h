#pragma once
#include "core.h"
#include <stdlib.h>
#include <string.h>
namespace XL {
inline int hexDigit(char c){return c>='0'&&c<='9'?c-'0':c>='A'&&c<='F'?c-'A'+10:-1;}
inline bool parse(char* line,Controller& ctl,const Sensors&s,uint32_t ms){
 if(!strcmp(line,"STOP")){ctl.off(STOP);return true;}
 char* star=strchr(line,'*');
 if(!star||star-line<3||strlen(star)!=3||line[1]!=',')return false;
 uint8_t x=0;
 for(char*p=line;p<star;p++)x^=*p;
 if(hexDigit(star[1])!=(x>>4)||hexDigit(star[2])!=(x&15))return false;
 *star=0;
 char op=*line;
 if(op!='A'&&op!='M'&&op!='S')return false;
 char* token=line+2;
 Cmd request;
 uint16_t n=0;
 for(int i=-1;i<(op=='M'?10:0);i++){
  char* end;
  if((*token<'0'||*token>'9')&&*token!='-')return false;
  long v=strtol(token,&end,10);
  if(end==token||end-token>6||v < -999||v>65535)return false;
  if(i<0){if(v<0)return false;n=(uint16_t)v;}else request.v[i]=(int)v;
  if(op=='M'&&i<9){if(*end!=',')return false;token=end+1;}
  else if(*end)return false;
 }
 return ctl.accept(op,n,request,s,ms);
}
}
