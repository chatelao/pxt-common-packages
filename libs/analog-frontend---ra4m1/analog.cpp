#include "pxt.h"
#include "RA4M1Analog.h"

namespace opamp {

//%
void start(int channel, int mode) {
    codal::ra4m1OpAmp.start(channel, mode);
}

//%
bool setTopology(int channel, int topology) {
    return codal::ra4m1OpAmp.setTopology(channel, topology) == DEVICE_OK;
}

//%
void stop(int channel) {
    codal::ra4m1OpAmp.stop(channel);
}

//%
bool isRunning(int channel) {
    return codal::ra4m1OpAmp.isRunning(channel);
}

} // namespace opamp

namespace comparator {

static void onComparatorIRQ(int channel, bool state) {
    Event(60 + channel, state ? 1 : 2);
}

//%
void start(int channel, int ref, int filter, bool inverted) {
    codal::ra4m1Comparator.start(channel, ref, filter, inverted);
}

//%
void setThresholdMv(int channel, int millivolts) {
    codal::ra4m1Comparator.setThresholdMv(channel, millivolts);
}

//%
void stop(int channel) {
    codal::ra4m1Comparator.stop(channel);
}

//%
bool output(int channel) {
    return codal::ra4m1Comparator.getOutput(channel);
}

//%
void enableInterrupt(int channel, int edge) {
    codal::ra4m1Comparator.enableInterrupt(channel, edge, onComparatorIRQ);
}

//%
bool setWindowMode(bool enabled) {
    return codal::ra4m1Comparator.setWindowMode(enabled) == DEVICE_OK;
}

} // namespace comparator
