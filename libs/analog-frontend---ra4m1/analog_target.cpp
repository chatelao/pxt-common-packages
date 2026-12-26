#include "pxt.h"
#include "RA4M1Analog.h"

namespace pxt {

codal::AnalogOpAmp *getAnalogOpAmp() {
    return &codal::ra4m1OpAmp;
}

codal::AnalogComparator *getAnalogComparator() {
    return &codal::ra4m1Comparator;
}

} // namespace pxt
