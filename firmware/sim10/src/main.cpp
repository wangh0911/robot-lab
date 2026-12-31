// ESP32-S3-DevKitC-1-N8R8 v1.1, UART0 via the on-board USB-to-UART bridge.
// SIM 10 bench only. No radio, no remote start, no writes to external storage.
#include "../../board08.h"
#include "driver/adc.h"
#include "driver/mcpwm.h"
#include "driver/pcnt.h"
#include "esp_adc_cal.h"
#include "guard.h"
#include "soc/gpio_struct.h"
#include <Arduino.h>

#ifndef XL_MOTOR
#error Choose the inspect or motor environment
#endif
#if !defined(CONFIG_IDF_TARGET_ESP32S3) || ARDUINO_USB_CDC_ON_BOOT
#error This board uses the S3 and UART0
#endif
constexpr int HOLD_PIN = XL_GPIO_HEAD_TX; // GPIO17, no XIAO connected
static esp_adc_cal_characteristics_t adcCal;
static bool healthy = false;
static uint32_t ticks = 0;
static int delta20 = 0;
static int prevCounter = 0;
static int inputs() {
    return (digitalRead(XL_GPIO_K1_FB) ? K1 : 0) | (!digitalRead(XL_GPIO_BUMPER_F) ? FRONT_OK : 0) |
           (!digitalRead(XL_GPIO_BUMPER_R) ? REAR_OK : 0) | (!digitalRead(HOLD_PIN) ? HELD : 0) |
           (healthy ? HEALTHY : 0);
}
static int millivolts(adc1_channel_t ch) {
    int sum = 0;
    for (int i = 0; i < 8; i++) {
        int n = adc1_get_raw(ch);
        if (n < 0 || n >= 4095) return 0;
        sum += n;
    }
    return (int)esp_adc_cal_raw_to_voltage((sum + 4) / 8, &adcCal);
}
static bool counter() {
    pcnt_config_t p = {};
    p.pulse_gpio_num = XL_GPIO_ENC_LA;
    p.ctrl_gpio_num = XL_GPIO_ENC_LB;
    p.pos_mode = PCNT_COUNT_INC;
    p.neg_mode = PCNT_COUNT_DEC;
    p.lctrl_mode = PCNT_MODE_KEEP;
    p.hctrl_mode = PCNT_MODE_REVERSE;
    p.unit = PCNT_UNIT_0;
    p.channel = PCNT_CHANNEL_0;
    p.counter_h_lim = 30000;
    p.counter_l_lim = -30000;
    if (pcnt_unit_config(&p) != ESP_OK) return false;
    p.pulse_gpio_num = XL_GPIO_ENC_LB;
    p.ctrl_gpio_num = XL_GPIO_ENC_LA;
    p.pos_mode = PCNT_COUNT_DEC;
    p.neg_mode = PCNT_COUNT_INC;
    p.channel = PCNT_CHANNEL_1;
    return pcnt_unit_config(&p) == ESP_OK && pcnt_counter_pause(p.unit) == ESP_OK &&
           pcnt_set_filter_value(p.unit, 160) == ESP_OK && pcnt_filter_enable(p.unit) == ESP_OK &&
           pcnt_counter_clear(p.unit) == ESP_OK && pcnt_counter_resume(p.unit) == ESP_OK;
}
#if XL_MOTOR
static portMUX_TYPE mux = portMUX_INITIALIZER_UNLOCKED;
static volatile unsigned lease = 0, interruptsSeen = 0;
static volatile bool tripped = false;
static constexpr uint32_t RUN_MASK = 1u << (XL_GPIO_RUN - 32);
static_assert(XL_GPIO_RUN == 39 && XL_GPIO_K1_FB == 14 && XL_GPIO_BUMPER_F == 21 &&
                  XL_GPIO_BUMPER_R == 47 && HOLD_PIN == 17,
              "Verify the fast trip GPIO bank mapping");
// Drop the external AND gate even if the foreground stalls. This shares the
// MCU's power and clock and is not the independent hardwired stop circuit.
void IRAM_ATTR fastCheck() {
    portENTER_CRITICAL_ISR(&mux);
    interruptsSeen++;
    if (lease) {
        uint32_t lo = GPIO.in, hi = GPIO.in1.val;
        if (!--lease || !(lo & (1u << 14)) || (lo & ((1u << 21) | (1u << 17))) ||
            (hi & (1u << 15))) {
            GPIO.out1_w1tc.val = RUN_MASK;
            tripped = true;
            lease = 0;
        }
    }
    portEXIT_CRITICAL_ISR(&mux);
}
static bool pwmSetup() {
    hw_timer_t *timer = timerBegin(0, 80, true);
    if (!timer) return false;
    timerAttachInterrupt(timer, &fastCheck, false);
    timerAlarmWrite(timer, 1000, true);
    timerAlarmEnable(timer);
    delay(8);
    if (interruptsSeen < 2) return false;
    mcpwm_config_t cfg = {};
    cfg.frequency = XL_DRIVE_PWM_HZ;
    cfg.counter_mode = MCPWM_UP_COUNTER;
    cfg.duty_mode = MCPWM_DUTY_MODE_0;
    return mcpwm_init(MCPWM_UNIT_0, MCPWM_TIMER_0, &cfg) == ESP_OK &&
           mcpwm_gpio_init(MCPWM_UNIT_0, MCPWM0A, XL_GPIO_PWM_L) == ESP_OK;
}
static void actuate() {
    static int previous = 0;
    int d = reg9(DUTY);
    if (!d) {
        portENTER_CRITICAL(&mux);
        GPIO.out1_w1tc.val = RUN_MASK;
        lease = 0;
        tripped = false;
        portEXIT_CRITICAL(&mux);
        if (previous && mcpwm_set_duty(MCPWM_UNIT_0, MCPWM_TIMER_0, MCPWM_OPR_A, 0) != ESP_OK)
            healthy = false;
        digitalWrite(XL_GPIO_DIR_L, reg9(REQUEST) > 0 ? HIGH : LOW);
        previous = 0;
        return;
    }
    if (!healthy || abs(d) > 200 || (previous && ((d > 0) != (previous > 0))) ||
        (d != previous &&
         mcpwm_set_duty(MCPWM_UNIT_0, MCPWM_TIMER_0, MCPWM_OPR_A, abs(d) * 0.1f) != ESP_OK)) {
        digitalWrite(XL_GPIO_RUN, LOW);
        healthy = false;
        return;
    }
    previous = d;
    int ok = inputs();
    portENTER_CRITICAL(&mux);
    if (!tripped && ok == 31) {
        lease = 15;
        GPIO.out1_w1ts.val = RUN_MASK;
    } else {
        GPIO.out1_w1tc.val = RUN_MASK;
        tripped = true;
    }
    portEXIT_CRITICAL(&mux);
}
#endif

void setup() {
    for (int g : {XL_GPIO_RUN, XL_GPIO_PWM_L, XL_GPIO_DIR_L, XL_GPIO_PWM_R, XL_GPIO_DIR_R}) {
        pinMode(g, OUTPUT);
        digitalWrite(g, LOW);
    }
    pinMode(XL_GPIO_SERVO_OE, OUTPUT);
    digitalWrite(XL_GPIO_SERVO_OE, HIGH);
    pinMode(XL_GPIO_K1_FB, INPUT_PULLDOWN);
    for (int g : {XL_GPIO_BUMPER_F, XL_GPIO_BUMPER_R, HOLD_PIN})
        pinMode(g, INPUT_PULLUP);
    Serial.setTxBufferSize(512);
    Serial.begin(115200);
    init9(esp_random(), XL_MOTOR);
    bool ok = counter() && adc1_config_width(ADC_WIDTH_BIT_12) == ESP_OK &&
              adc1_config_channel_atten(ADC1_CHANNEL_0, ADC_ATTEN_DB_12) == ESP_OK &&
              adc1_config_channel_atten(ADC1_CHANNEL_3, ADC_ATTEN_DB_12) == ESP_OK;
    auto cal = esp_adc_cal_characterize(ADC_UNIT_1, ADC_ATTEN_DB_12, ADC_WIDTH_BIT_12, 0, &adcCal);
    ok = ok && cal != ESP_ADC_CAL_VAL_DEFAULT_VREF && cal != ESP_ADC_CAL_VAL_NOT_SUPPORTED;
#if XL_MOTOR
    ok = ok && pwmSetup();
#endif
    healthy = ok;
}
void loop() {
    static uint32_t tachAt = 0, txAt = 0, prior = 0;
    int16_t current = 0;
    if (pcnt_get_counter_value(PCNT_UNIT_0, &current) != ESP_OK) healthy = false;
    int diff = current - prevCounter;
    prevCounter = current;
    if (diff > 15000) diff -= 30000;
    if (diff < -15000) diff += 30000;
    ticks += diff;
    int sense = millivolts(ADC1_CHANNEL_0);
    int volts = (millivolts(ADC1_CHANNEL_3) * 57 + 5) / 10;
    uint32_t now = millis();
    if (now - tachAt >= 20) {
        delta20 = (int32_t)(ticks - prior) * 20 / (int)(now - tachAt);
        prior = ticks;
        tachAt = now;
    }
    int flags = inputs();
    bool trip = false;
#if XL_MOTOR
    trip = tripped && (flags & HELD);
#endif
    sample9(now, flags, volts, sense, diff, trip);
    for (int i = 0; i < 48 && Serial.available(); i++)
        input9(Serial.read());
#if XL_MOTOR
    actuate();
#endif
    if (now - txAt >= 20) {
        char line[176];
        int n = snprintf(
            line, sizeof(line),
            "XL10,%d,%08lX,%lu,%d,%d,%d,%d,%d,%ld,%ld,%ld,%d,%ld,%ld,%ld,%ld,%ld,%ld,%d,%d,%d,%d,%"
            "d,%d,%d,%d",
            XL_MOTOR, (unsigned long)(uint32_t)reg9(TICKET), (unsigned long)now, (int)reg9(MODE),
            (int)reg9(REASON), flags, volts, sense, (long)reg9(ZERO_MV), (long)reg9(AMPS_MA),
            (long)(int32_t)ticks, delta20, (long)reg9(DUTY), (long)reg9(CAN_ZERO),
            (long)reg9(CAN_ARM), (long)reg9(PEAK_MA), (long)reg9(REQUEST), (long)reg9(BAD_RX),
            (int)reg9(TARGET_RPM), (int)reg9(PI_MODE), (int)reg9(KP), (int)reg9(KI), (int)reg9(CPR),
            (int)reg9(ELAPSED), (int)reg9(VERIFIED), (int)reg9(SPEED_100));
        if (n > 0 && n + 7 < (int)sizeof(line) && Serial.availableForWrite() >= n + 6) {
            snprintf(line + n, sizeof(line) - n, ",%04X\n", (unsigned)crc9(line, n));
            Serial.write((uint8_t *)line, n + 6);
            txAt = now;
        }
    }
    delay(1);
}
