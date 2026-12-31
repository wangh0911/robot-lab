/* SIM 07, freestanding C11. Inputs are latched on a fixed 20 ms boundary.
 * No allocation, operating system, scene data or floating point required.
 * Board-specific clocks, watchdog, I/O and electrical protection are external.
 */
#include "controller.h"

static uint8_t frame[FRAME_SIZE];
static unsigned used, age, fresh, seen, neutral, fault, enable, feedback;
static uint16_t sequence;
static int goal[8] = {0, 50000, 0, 0, 50000, 0, 0, 0};
static int actual[8] = {0, 50000, 0, 0, 50000, 0, 0, 0};
static const int rate[8] = {130, 1800, 420, 130, 1800, 420, 19000, 9000};
typedef struct {
    int target, measured, duty, previous, integral, no_edge, over, delta, current;
} Motor;
static Motor motor[2];
static int cpr = 2048;

/* Only the two verified virtual profiles are selectable before the first frame.
 * Both use a 65 mm effective radius, x4 quadrature, one sample per 20 ms. */
int encoder_profile(int counts) {
    if (seen || used || age || (counts != 2048 && counts != 6533)) return 0;
    cpr = counts;
    return 1;
}
static int limit(int x, int lo, int hi) { return x < lo ? lo : (x > hi ? hi : x); }
static int magnitude(int x) { return x < 0 ? -x : x; }
static unsigned word(int at) { return frame[at] | ((unsigned)frame[at + 1] << 8); }
static int signed_word(int at) {
    unsigned x = word(at);
    return x <= 32767 ? (int)x : (int)x - 65536;
}
static uint16_t checksum(void) {
    unsigned c = 65535;
    for (unsigned n = 0; n < FRAME_SIZE - 2; n++) {
        c ^= frame[n];
        for (int k = 0; k < 8; k++)
            c = (c >> 1) ^ ((c & 1) ? 0xa001 : 0);
    }
    return (uint16_t)c;
}
static int decode(void) {
    if (checksum() != word(28)) return -1;
    if (frame[2] != 1 || frame[3] != FRAME_SIZE || (frame[6] & ~3u) || frame[7]) return -2;
    unsigned seq = word(4);
    uint16_t diff = (uint16_t)(seq - sequence);
    if (seen && (!diff || diff >= 32768) && !(age >= 60000 && fault && !(frame[6] & ENABLE)))
        return -3;
    int left = signed_word(8), right = signed_word(10);
    if (magnitude(left) > 6000 || magnitude(right) > 6000) return -2;
    if (!(frame[6] & ENABLE) && (left || right)) return -2;
    for (int i = 12; i <= 18; i += 6)
        if (word(i) > 6500 || word(i + 2) > 50000 || word(i + 4) > 22000) return -2;
    if (magnitude(signed_word(24)) > 9500 || magnitude(signed_word(26)) > 4500 ||
        signed_word(26) > 3500)
        return -2;
    /* Commit after validation of the entire packet. */
    sequence = (uint16_t)seq;
    seen = fresh = 1;
    enable = frame[6] & ENABLE;
    neutral = !enable;
    feedback = frame[6] & FEEDBACK;
    motor[0].target = left;
    motor[1].target = right;
    for (int i = 0; i < 8; i++)
        goal[i] = i < 6 ? (int)word(12 + 2 * i) : signed_word(12 + 2 * i);
    return 1;
}
int receive_byte(int byte) {
    uint8_t b = (uint8_t)byte;
    if (!used && b != 0xa5) return 0;
    if (used == 1 && b != 0x5a) {
        used = b == 0xa5;
        return 0;
    }
    frame[used++] = b;
    if (used < FRAME_SIZE) return 0;
    int rc = decode();
    used = 0;
    if (rc < 0) {
        /* Keep a possible start of the next frame after a truncated packet. */
        for (unsigned i = 1; i < FRAME_SIZE; i++) {
            if (frame[i] == 0xa5 && (i + 1 == FRAME_SIZE || frame[i + 1] == 0x5a)) {
                for (unsigned j = i; j < FRAME_SIZE; j++)
                    frame[used++] = frame[j];
                break;
            }
        }
    }
    return rc;
}
static void idle(Motor *m) { m->duty = m->previous = m->integral = m->no_edge = m->over = 0; }
void halt(void) {
    enable = 0;
    for (int i = 0; i < 2; i++) {
        idle(&motor[i]);
        motor[i].target = 0;
    }
    for (int i = 0; i < 8; i++)
        goal[i] = actual[i];
}
int clear_fault(void) {
    if (!seen || !neutral || age || enable || motor[0].target || motor[1].target) return 0;
    halt();
    fault = 0;
    return 1;
}
static void drive(Motor *m, int i, int active) {
    if (!active) {
        idle(m);
        return;
    }
    /* 65 mm radius, selected encoder counts/rev, velocity unit 0.1 mm/s. */
    m->over = m->current > 2500 ? m->over + 1 : 0;
    m->no_edge = magnitude(m->previous) >= 700 && !m->delta ? m->no_edge + 1 : 0;
    if (m->over >= 4) fault |= CURRENT_L << i;
    if (m->no_edge >= 8) fault |= ENC_L << i;
    int ref = m->target;
    if (!ref) {
        idle(m);
        return;
    }
    int adjust = 0;
    if (feedback && magnitude(ref) > 300 && ref * m->previous > 0) {
        /* Compare the last reference with its measured response. Limit
         * integral windup during acceleration and direction reversal. */
        int e = limit(m->previous - m->measured, -1800, 1800);
        if (magnitude(ref - m->previous) < 200 && magnitude(e) < 1500)
            m->integral = limit(m->integral + e, -20000, 20000);
        else
            m->integral = 0;
        adjust = e / 5 + m->integral / 16;
    } else
        m->integral = 0;
    int speed = ref > 0 ? limit(ref + adjust, 1, 6000) : limit(ref + adjust, -6000, -1);
    /* Bipolar PWM in per mille, 8 percent dead band. */
    int pwm = limit(80 + (magnitude(speed) * 920 + 3000) / 6000, 81, 1000);
    m->duty = speed < 0 ? -pwm : pwm;
    m->previous = ref;
}
void tick20(int l, int r, int il, int ir, int inhibit) {
    if (fresh)
        age = 0;
    else if (age < 60000)
        age += PERIOD_MS;
    fresh = 0;
    if (age >= TIMEOUT_MS) fault |= LINK;
    for (int i = 0; i < 2; i++) {
        Motor *m = &motor[i];
        m->delta = limit(i ? r : l, -2000, 2000);
        m->measured = m->delta * (cpr == 6533 ? 3126 : 9971) / 100;
        m->current = limit(i ? ir : il, 0, 20000);
        drive(m, i, enable && !inhibit && !fault);
    }
    if (inhibit || fault || !enable) {
        halt();
        return;
    }
    for (int i = 0; i < 8; i++)
        actual[i] += limit(goal[i] - actual[i], -rate[i], rate[i]);
}
int read_reg(int i) {
    if (i == 18) return cpr;
    switch (i) {
    case 0:
        return (int)fault;
    case 1:
        return (int)age;
    case 2:
        return (int)sequence;
    case 3:
        return (int)enable;
    case 4:
    case 5:
        return motor[i - 4].duty;
    case 6:
    case 7:
        return motor[i - 6].measured;
    case 8:
    case 9:
        return motor[i - 8].target;
    }
    if (i >= 10 && i < 18) return actual[i - 10];
    if (i >= 20 && i < 28) {
        int k = i - 20, v = actual[k];
        if (k == 6) return 1500 + v * 9 / 100;
        if (k == 7) return 1500 + v * 10 / 100;
        if (k % 3 == 0) return 1000 + v * 1000 / 6500;
        if (k % 3 == 1) return 1100 + v * 800 / 50000;
        return 1000 + v * 1000 / 22000;
    }
    return 0;
}
