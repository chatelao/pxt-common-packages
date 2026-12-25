#include "pxt.h"
#include "STM32C5LowLevelTimer.h"

namespace pxt {

LowLevelTimer *allocateTimer() {
    return new STM32C5LowLevelTimer();
}

static void initRandomSeed() {
    uint64_t serial = target_get_serial();
    seedRandom((uint32_t)(serial ^ (serial >> 32)));
}

void deepSleep() {}

void platform_init() {
    initRandomSeed();
}

int *getBootloaderConfigData() {
    return nullptr;
}

} // namespace pxt

extern "C" void stm32c5_clock_init(void);
void cpu_clock_init() {
    stm32c5_clock_init();
}
