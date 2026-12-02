#ifndef __PXT_PLATFORM_H
#define __PXT_PLATFORM_H

#include "Image.h"
#include "Timer.h"
#include "RA4M1.h"

#define IMAGE_BITS 4

#define PAGE_SIZE 256
#define DEV_NUM_PINS 96

#define DEV_PWM_PINS 0xFFFFFFFFFFFFFFFFULL
#define DEV_AIN_PINS 0xFFFFFFFFFFFFFFFFULL
#define DEV_ANALOG_PINS (DEV_PWM_PINS | DEV_AIN_PINS)

#define CODAL_PIN RA4M1Pin
#define CODAL_SPI RA4M1SPI
#define CODAL_I2C RA4M1I2C
#define CODAL_TIMER Timer

typedef uint8_t PinName;

/* RA4M1 Flash is at 0x0000_0000..0x0003_FFFF; RAM starts at 0x2000_0000 */
#define PXT_IS_READONLY(v) (isTagged(v) || ((uintptr_t)(v) < 0x20000000UL))

/* Port 0 */
#define P000 0x00
#define P001 0x01
#define P002 0x02
#define P011 0x0B
#define P012 0x0C
#define P013 0x0D
#define P014 0x0E
#define P015 0x0F

/* Port 1 */
#define P100 0x10
#define P101 0x11
#define P102 0x12
#define P103 0x13
#define P104 0x14
#define P109 0x19
#define P110 0x1A
#define P111 0x1B
#define P112 0x1C

/* Port 2 */
#define P201 0x21
#define P206 0x26

/* Port 3 */
#define P301 0x31
#define P302 0x32

/* Port 4 */
#define P400 0x40
#define P408 0x48
#define P409 0x49

/* Port 5 */
#define P500 0x50

#endif
