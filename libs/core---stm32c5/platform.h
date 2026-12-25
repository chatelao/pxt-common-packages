#ifndef __PXT_PLATFORM_H
#define __PXT_PLATFORM_H

#include "Image.h"
#include "Timer.h"
#include "STM32C5.h"

#define IMAGE_BITS 4

#define PAGE_SIZE 256
/* Covers PA_0..PE_15 (0x00..0x4F), including PE_2 (0x42 = 66) used by D8/SPI3_SCK */
#define DEV_NUM_PINS 80

/* XIAO STM32C5 Phase 1 analog/PWM masks (PA_0..PD_15):
 *   ADC1: PA0..PA4 (IN0..IN4)
 *   PWM:  PA0 (TIM2_CH1), PA3 (TIM2_CH4), PA8 (TIM1_CH1)
 */
#define DEV_PWM_PINS 0x0000000000000109ULL
#define DEV_AIN_PINS 0x000000000000001FULL
#define DEV_ANALOG_PINS (DEV_PWM_PINS | DEV_AIN_PINS)

/* Override default 64-bit shift in core/pins.h to prevent UB when id >= 64 (e.g. PE_2 = 66) */
#define IS_ANALOG_PIN(id) (((id) < 64) ? (((DEV_ANALOG_PINS) >> (id)) & 1) : 0)

#define CODAL_PIN STM32C5Pin
#define CODAL_SPI STM32C5SPI
#define CODAL_I2C STM32C5I2C
#define CODAL_TIMER Timer
#define CODAL_SERIAL codal::STM32C5Serial

typedef uint8_t PinName;

/* STM32C5 Flash is at 0x08000000..0x080FFFFF; SRAM starts at 0x20000000 */
#define PXT_IS_READONLY(v) (isTagged(v) || ((uintptr_t)(v) < 0x20000000UL))

#ifdef JUST_FOR_DAL_D_TS_CPP_WILL_IGNORE
#define PA_0  0x00
#define PA_1  0x01
#define PA_2  0x02
#define PA_3  0x03
#define PA_4  0x04
#define PA_5  0x05
#define PA_6  0x06
#define PA_7  0x07
#define PA_8  0x08
#define PA_9  0x09
#define PA_10 0x0A
#define PA_11 0x0B
#define PA_12 0x0C
#define PA_13 0x0D
#define PA_14 0x0E
#define PA_15 0x0F

#define PB_0  0x10
#define PB_1  0x11
#define PB_2  0x12
#define PB_3  0x13
#define PB_4  0x14
#define PB_5  0x15
#define PB_6  0x16
#define PB_7  0x17
#define PB_8  0x18
#define PB_9  0x19
#define PB_10 0x1A
#define PB_11 0x1B
#define PB_12 0x1C
#define PB_13 0x1D
#define PB_14 0x1E
#define PB_15 0x1F

#define PC_0  0x20
#define PC_1  0x21
#define PC_2  0x22
#define PC_3  0x23
#define PC_4  0x24
#define PC_5  0x25
#define PC_6  0x26
#define PC_7  0x27
#define PC_8  0x28
#define PC_9  0x29
#define PC_10 0x2A
#define PC_11 0x2B
#define PC_12 0x2C
#define PC_13 0x2D
#define PC_14 0x2E
#define PC_15 0x2F

#define PD_0  0x30
#define PD_1  0x31
#define PD_2  0x32
#define PD_3  0x33
#define PD_4  0x34
#define PD_5  0x35
#define PD_6  0x36
#define PD_7  0x37
#define PD_8  0x38
#define PD_9  0x39
#define PD_10 0x3A
#define PD_11 0x3B
#define PD_12 0x3C
#define PD_13 0x3D
#define PD_14 0x3E
#define PD_15 0x3F

#define PE_0  0x40
#define PE_1  0x41
#define PE_2  0x42
#define PE_3  0x43
#define PE_4  0x44
#define PE_5  0x45
#define PE_6  0x46
#define PE_7  0x47
#define PE_8  0x48
#define PE_9  0x49
#define PE_10 0x4A
#define PE_11 0x4B
#define PE_12 0x4C
#define PE_13 0x4D
#define PE_14 0x4E
#define PE_15 0x4F
#endif

#endif /* __PXT_PLATFORM_H */
