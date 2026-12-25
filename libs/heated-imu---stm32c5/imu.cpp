#include "pxt.h"
#include "STM32C5HeatedIMU.h"

namespace imu {

static codal::STM32C5HeatedIMU *s_imu = nullptr;
static codal::ImuSample s_lastSample = {};

static codal::STM32C5HeatedIMU *getIMU() {
    if (!s_imu) {
        s_imu = new codal::STM32C5HeatedIMU();
    }
    return s_imu;
}

//%
bool init() {
    return getIMU()->init();
}

//%
int acceleration(int axis) {
    getIMU()->readSample(s_lastSample);
    switch (axis) {
    case 0:
        return s_lastSample.ax;
    case 1:
        return s_lastSample.ay;
    case 2:
        return s_lastSample.az;
    default:
        return 0;
    }
}

//%
int gyroscope(int axis) {
    getIMU()->readSample(s_lastSample);
    switch (axis) {
    case 0:
        return s_lastSample.gx;
    case 1:
        return s_lastSample.gy;
    case 2:
        return s_lastSample.gz;
    default:
        return 0;
    }
}

//%
int temperatureC100() {
    return (int)getIMU()->readTemperatureC100();
}

//%
void enableHeater(bool enable, int setpointC100) {
    getIMU()->enableHeater(enable, (int16_t)setpointC100);
}

//%
int updateHeater() {
    return (int)getIMU()->updateHeater();
}

} // namespace imu
