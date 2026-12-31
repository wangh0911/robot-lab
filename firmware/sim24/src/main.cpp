// Standalone compile target. No motor, relay, brake, PWM, network or command input.
#include <Arduino.h>
#include "checkR6.h"
#if !defined(XL24_REVIEW_ONLY) || XL24_REVIEW_ONLY != 1
#error Simulation build required
#endif
static void record(const char *caseId,int actual,int expected,bool ok){
 Serial.printf("%s,%d,%d,%d\n",caseId,actual,expected,int(ok));
}
void setup(){
 Serial.begin(115200);
 Serial.println("XL650-24 REVIEW ONLY");
 const bool legacy=xl24::signalTest(record);
 const bool current=xl24::testD(record);
 const bool matched=xl24::test6(record);
 const bool result=legacy&&current&&matched;
 Serial.printf("FLASH=%u PSRAM=%u REVIEW=%d\n",unsigned(ESP.getFlashChipSize()),unsigned(ESP.getPsramSize()),int(result));
}
void loop(){delay(1000);}
