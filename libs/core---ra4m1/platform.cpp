#include "pxt.h"
#include "RA4M1LowLevelTimer.h"

namespace pxt {

LowLevelTimer *allocateTimer() {
    return new RA4M1LowLevelTimer();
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

extern "C" void ra4m1_clock_init(void);
void cpu_clock_init() {
    ra4m1_clock_init();
}
