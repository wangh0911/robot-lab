#pragma once
#include <stdint.h>
#ifdef __cplusplus
extern "C" {
#endif
enum Input { K1 = 1, FRONT_OK = 2, REAR_OK = 4, HELD = 8, HEALTHY = 16 };
enum Mode { COLD, READY, WAIT_PRESS, JOG, FAULT };
enum Reason {
    XL_OK,
    HARDWARE,
    CONTACT,
    BUMPER,
    BUS,
    CURRENT_SENSOR,
    CURRENT_HIGH,
    LINK_LOST,
    NO_COUNT,
    REVERSE_COUNT,
    TIMING,
    INVALID_FRAME,
    EDGE,
    SPEED
};
enum Reg {
    MODE,
    REASON,
    TICKET,
    DUTY,
    ZERO_MV,
    AMPS_MA,
    CAN_ZERO,
    CAN_ARM,
    PEAK_MA,
    REQUEST,
    BAD_RX,
    TARGET_RPM,
    PI_MODE,
    KP,
    KI,
    CPR,
    ELAPSED,
    VERIFIED,
    SPEED_100
};
void init9(uint32_t seed, int motor);
void sample9(uint32_t now, int inputs, int bus_mv, int adc_mv, int edges, int tripped);
void input9(int byte);
int32_t reg9(int index);
uint16_t crc9(const char *s, int n);
#ifdef __cplusplus
}
#endif
