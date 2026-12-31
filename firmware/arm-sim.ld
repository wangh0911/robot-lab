/* Virtual memory layout for CPU-only tests. No board-specific peripherals. */
ENTRY(replay)
MEMORY {
  ROM (rx) : ORIGIN = 0x08000000, LENGTH = 64K
  RAM (rw) : ORIGIN = 0x20000000, LENGTH = 32K
}
SECTIONS {
  .text : { *(.text*) *(.rodata*) } > ROM
  .ARM.exidx : { *(.ARM.exidx*) } > ROM
  .data : { *(.data*) } > RAM
  .bss (NOLOAD) : { *(.bss*) *(COMMON) } > RAM
}
