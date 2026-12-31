#include <stdio.h>
#include "src/checkR6.h"
static void emit(const char* test,int actual,int expected,bool ok){
 printf("%s,%d,%d,%d\n",test,actual,expected,int(ok));
}
int main(){return (xl24::signalTest(emit)&&xl24::testD(emit)&&xl24::test6(emit))?0:1;}
