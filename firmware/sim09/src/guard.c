/* SIM 09. The same state machine runs on the S3 and in the disconnected desk.
 * No serial input can synthesize K1, the physical hold switch or an ADC sample. */
#include "guard.h"
static uint32_t now, last, changed, stationary, beat, armed, began, press, edge, token, releaseAt;
static int motor, mode, reason, bits, vbus, adc, zero, ma, peak, duty, request, good, count, errors;
static int first, prevAdc;
static char line[16];
static unsigned used;
static int discard;
static int mag(int x) { return x < 0 ? -x : x; }
static int active(void) { return mode == WAIT_PRESS || mode == JOG; }
static void cancel(int why) {
    mode = why ? FAULT : (zero ? READY : COLD);
    reason = why;
    duty = request = 0;
    token++;
    if (!token) token = 1;
    stationary = releaseAt = now;
}
void init9(uint32_t seed, int allow) {
    token = seed ? seed : 1;
    motor = allow;
    mode = COLD;
    reason = bits = vbus = adc = zero = ma = peak = duty = request = count = errors = 0;
    now = last = changed = stationary = beat = armed = began = press = edge = releaseAt = 0;
    first = 1;
    good = discard = prevAdc = 0;
    used = 0;
}
static int quiet(void) {
    return good && !(bits & HELD) && now - changed >= 400 && now - stationary >= 400 &&
           now - releaseAt >= 400 && adc >= 1060 && adc <= 1185;
}
static int canZero(void) { return quiet() && !(bits & K1) && !active() && mode != FAULT; }
static int canArm(void) {
    return motor && mode == READY && quiet() && (bits & K1) && zero && ma < 180;
}
void sample9(uint32_t ms, int inputs, int bus_mv, int adc_mv, int edges, int tripped) {
    now = ms;
    uint32_t dt = now - last;
    last = now;
    if (first || bits != inputs || dt > 15) changed = now;
    if (first || edges || dt > 15) stationary = now;
    if (first || (inputs & HELD)) releaseAt = now;
    first = 0;
    bits = inputs;
    vbus = bus_mv;
    adc = adc_mv;
    ma = zero ? (mag(adc - zero) * 1470 + 66) / 132 : 0;
    int why = !(bits & HEALTHY)               ? HARDWARE
              : ((bits & 6) != 6)             ? BUMPER
              : (vbus < 9500 || vbus > 12000) ? BUS
              : (adc < 250 || adc > 2050)     ? CURRENT_SENSOR
                                              : 0;
    good = !why;
    if (!good || mag(adc - prevAdc) > 12) changed = now;
    prevAdc = adc;
    if (!active()) {
        if (mode == READY && (!good || (!(bits & K1) && ma > 250))) {
            zero = 0;
            cancel(why ? why : CURRENT_SENSOR);
        }
        return;
    }
    if (ma > peak) peak = ma;
    if (tripped) return cancel(EDGE);
    if (dt > 15) return cancel(TIMING);
    if (!(bits & K1)) return cancel(CONTACT);
    if (why) return cancel(why);
    if (ma >= 1500) return cancel(CURRENT_HIGH);
    if (now - beat >= 180) return cancel(LINK_LOST);
    if (mode == WAIT_PRESS) {
        if (now - armed >= 5000) return cancel(XL_OK);
        if (edges || ma >= 200) return cancel(SPEED);
        if (!(bits & HELD)) {
            press = now;
            return;
        }
        // The initial ARM frame is not itself proof that the client is still alive.
        if (now - press < 30 || beat == armed) return;
        mode = JOG;
        began = edge = now;
        count = 0;
    }
    if (!(bits & HELD) || now - began >= 500) return cancel(XL_OK);
    if (edges) {
        edge = now;
        count += request < 0 ? -edges : edges;
        if (count < -4) return cancel(REVERSE_COUNT);
        if (mag(edges) > 16 + 15 * (int)dt || count > 120 + (int)(now - began) * 5)
            return cancel(SPEED);
    }
    if (now - edge >= 160) return cancel(NO_COUNT);
    int cap = 80 + (int)(now - began);
    duty = mag(request) < cap ? request : (request < 0 ? -cap : cap);
}
uint16_t crc9(const char *s, int n) {
    unsigned c = 0xffff;
    for (int i = 0; i < n; i++) {
        c ^= (unsigned char)s[i];
        for (int k = 0; k < 8; k++)
            c = (c >> 1) ^ ((c & 1) ? 0xa001 : 0);
    }
    return (uint16_t)c;
}
static int hex(char c) {
    return c >= '0' && c <= '9' ? c - '0' : c >= 'A' && c <= 'F' ? c - 'A' + 10 : -1;
}
static void invalid(void) {
    if (errors < 9999) errors++;
    if (active()) cancel(INVALID_FRAME);
}
static void parse(void) {
    if (used != 16 || line[0] != 'X' || line[1] != '9') return invalid();
    uint32_t t = 0;
    unsigned sum = 0;
    for (int i = 3; i < 16; i++) {
        int v = hex(line[i]);
        if (v < 0) return invalid();
        if (i < 11) t = t * 16 + v;
        if (i >= 12) sum = sum * 16 + v;
    }
    if (sum != crc9(line, 12)) return invalid();
    if (t != token) return; // Late heartbeat or duplicate from an expired session.
    int level = hex(line[11]);
    if (line[2] != 'A' && level) return invalid();
    switch (line[2]) {
    case 'Z':
        if (canZero()) {
            zero = adc;
            ma = peak = 0;
            cancel(XL_OK);
        }
        break;
    case 'C':
        if (mode == FAULT && quiet() && !(bits & K1)) {
            zero = peak = ma = 0;
            cancel(XL_OK);
        }
        break;
    case 'A':
        if (level < 1 || level > 6) return invalid();
        if (canArm()) {
            request = (100 + 50 * ((level - 1) % 3)) * (level > 3 ? -1 : 1);
            mode = WAIT_PRESS;
            armed = beat = press = now;
            peak = 0;
        }
        break;
    case 'H':
        if (active()) beat = now;
        break;
    default:
        invalid();
    }
}
void input9(int c) {
    if (c == '!') {
        if (mode != FAULT) cancel(XL_OK);
        discard = 0;
        used = 0;
        return;
    }
    if (c == '\n') {
        if (!discard && used) parse();
        used = 0;
        discard = 0;
        return;
    }
    if (discard) return;
    if (used >= sizeof(line) || c < 33 || c > 126) {
        invalid();
        discard = 1;
        return;
    }
    line[used++] = (char)c;
}
int32_t reg9(int i) {
    switch (i) {
    case MODE:
        return mode;
    case REASON:
        return reason;
    case TICKET:
        return (int32_t)token;
    case DUTY:
        return duty;
    case ZERO_MV:
        return zero;
    case AMPS_MA:
        return ma;
    case CAN_ZERO:
        return canZero();
    case CAN_ARM:
        return canArm();
    case PEAK_MA:
        return peak;
    case REQUEST:
        return request;
    case BAD_RX:
        return errors;
    default:
        return 0;
    }
}
