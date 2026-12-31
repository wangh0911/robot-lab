#ifndef XIAOLI_CONTROLLER_H
#define XIAOLI_CONTROLLER_H
#include <stdint.h>
enum { FRAME_SIZE = 30, PERIOD_MS = 20, TIMEOUT_MS = 100 };
enum { LINK = 1, ENC_L = 2, ENC_R = 4, CURRENT_L = 8, CURRENT_R = 16 };
enum { ENABLE = 1, FEEDBACK = 2 };
/* One instance per MCU. All functions run on the control task. */
int encoder_profile(int counts);
int receive_byte(int byte); /* 0 incomplete, 1 accepted, negative rejected */
void tick20(int left_ticks, int right_ticks, int left_mA, int right_mA, int inhibit);
void halt(void);
int clear_fault(void);
int read_reg(int index);
#endif
