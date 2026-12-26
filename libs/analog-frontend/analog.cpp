#include "pxt.h"

namespace pxt {
codal::AnalogOpAmp *getAnalogOpAmp();
codal::AnalogComparator *getAnalogComparator();
} // namespace pxt

namespace opamp {

//%
void start(int channel, int mode) {
    auto drv = pxt::getAnalogOpAmp();
    if (drv)
        drv->start(channel, mode);
}

//%
bool setTopology(int channel, int topology) {
    auto drv = pxt::getAnalogOpAmp();
    return drv ? (drv->setTopology(channel, topology) == DEVICE_OK) : false;
}

//%
void stop(int channel) {
    auto drv = pxt::getAnalogOpAmp();
    if (drv)
        drv->stop(channel);
}

//%
bool isRunning(int channel) {
    auto drv = pxt::getAnalogOpAmp();
    return drv ? drv->isRunning(channel) : false;
}

} // namespace opamp

namespace comparator {

static void onComparatorIRQ(int channel, bool state) {
    Event(60 + channel, state ? 1 : 2);
}

//%
void start(int channel, int ref, int filter, bool inverted) {
    auto drv = pxt::getAnalogComparator();
    if (drv)
        drv->start(channel, ref, filter, inverted);
}

//%
void setThresholdMv(int channel, int millivolts) {
    auto drv = pxt::getAnalogComparator();
    if (drv)
        drv->setThresholdMv(channel, millivolts);
}

//%
void stop(int channel) {
    auto drv = pxt::getAnalogComparator();
    if (drv)
        drv->stop(channel);
}

//%
bool output(int channel) {
    auto drv = pxt::getAnalogComparator();
    return drv ? drv->getOutput(channel) : false;
}

//%
void enableInterrupt(int channel, int edge) {
    auto drv = pxt::getAnalogComparator();
    if (drv)
        drv->enableInterrupt(channel, edge, onComparatorIRQ);
}

//%
bool setWindowMode(bool enabled) {
    auto drv = pxt::getAnalogComparator();
    return drv ? (drv->setWindowMode(enabled) == DEVICE_OK) : false;
}

} // namespace comparator
