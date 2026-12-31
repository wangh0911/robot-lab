/* Instruction-emulator harness only. This ELF has no vector table or board startup. */
#include "controller.h"
uint8_t serial_input[FRAME_SIZE];
int32_t inputs[8];
int32_t outputs[30];

void replay(void) {
    int rc = 0;
    if (inputs[0] == 1) {
        int n = inputs[1];
        for (int i = 0; i < n && i < FRAME_SIZE; i++) {
            int v = receive_byte(serial_input[i]);
            if (v) rc = v;
        }
        tick20(inputs[2], inputs[3], inputs[4], inputs[5], inputs[6]);
    } else if (inputs[0] == 2)
        halt();
    else if (inputs[0] == 3)
        rc = clear_fault();
    else if (inputs[0] == 4)
        rc = encoder_profile(inputs[2]);
    outputs[0] = rc;
    for (int i = 0; i < 28; i++)
        outputs[i + 1] = read_reg(i);
}
