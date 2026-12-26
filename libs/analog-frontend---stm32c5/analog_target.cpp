#include "pxt.h"
#include "STM32C5Analog.h"

namespace pxt {

codal::AnalogOpAmp *getAnalogOpAmp() {
    /* STM32C5A3CG has no hardware OPAMP peripheral */
    return nullptr;
}

codal::AnalogComparator *getAnalogComparator() {
    return &codal::stm32c5Comparator;
}

} // namespace pxt
