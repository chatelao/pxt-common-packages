#include "pxt.h"
#include "STM32C5FDCAN.h"

namespace can {

static codal::STM32C5FDCAN *activeCan = nullptr;

//%
bool init(int channel, int bitrate, bool fd, bool loopback) {
    if (activeCan) {
        activeCan->deinit();
        delete activeCan;
    }
    uint8_t inst = (channel == 1) ? 1 : 2;
    activeCan = new codal::STM32C5FDCAN(inst);
    return activeCan->init((uint32_t)bitrate, fd, loopback);
}

//%
bool send(int id, Buffer data, bool extended, bool fd) {
    if (!activeCan || !data) return false;
    codal::CANFrame f;
    memset(&f, 0, sizeof(f));
    f.id = (uint32_t)id;
    f.extended = extended;
    f.fd = fd;
    f.brs = fd;
    int maxLen = fd ? 64 : 8;
    f.len = (uint8_t)(data->length > maxLen ? maxLen : data->length);
    memcpy(f.data, data->data, f.len);
    return activeCan->send(f);
}

//%
void setStandby(bool standby) {
    if (activeCan) {
        activeCan->setTransceiverStandby(standby);
    }
}

//%
void stop() {
    if (activeCan) {
        activeCan->deinit();
        delete activeCan;
        activeCan = nullptr;
    }
}

} // namespace can
