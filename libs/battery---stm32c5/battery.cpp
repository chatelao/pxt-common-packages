#include "pxt.h"
#include "STM32C5Battery.h"

namespace battery {

static codal::STM32C5Battery s_battery(3300);

//%
int voltageMv() {
    return (int)s_battery.readVoltageMv();
}

//%
int percent() {
    return (int)s_battery.readPercent();
}

} // namespace battery
