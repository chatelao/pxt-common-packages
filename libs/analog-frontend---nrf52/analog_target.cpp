#include "pxt.h"

#if defined(NRF52) || defined(NRF52840) || defined(NRF52833) || defined(NRF52832) || defined(NRF_COMP)

namespace codal {

#ifndef CODAL_ANALOG_FRONTEND_IFACE_DEFINED
#define CODAL_ANALOG_FRONTEND_IFACE_DEFINED

class AnalogOpAmp {
  public:
    virtual int start(int channel, int mode) = 0;
    virtual int setTopology(int channel, int topology) {
        (void)channel;
        (void)topology;
        return DEVICE_NOT_SUPPORTED;
    }
    virtual int stop(int channel) = 0;
    virtual bool isRunning(int channel) = 0;
};

class AnalogComparator {
  public:
    virtual int start(int channel, int refSource, int filter, bool inverted) = 0;
    virtual int setThresholdMv(int channel, int millivolts) {
        (void)channel;
        (void)millivolts;
        return DEVICE_NOT_SUPPORTED;
    }
    virtual int stop(int channel) = 0;
    virtual bool getOutput(int channel) = 0;
    virtual int enableInterrupt(int channel, int edge, void (*cb)(int channel, bool state)) = 0;
    virtual int setWindowMode(bool enabled) {
        (void)enabled;
        return DEVICE_NOT_SUPPORTED;
    }
};

#endif /* CODAL_ANALOG_FRONTEND_IFACE_DEFINED */

/**
 * Hardware COMP driver for Nordic nRF52840 / nRF52833 / nRF52832.
 *
 *   - No hardware OPAMP on nRF52 (getAnalogOpAmp() returns nullptr).
 *   - Single COMP peripheral (0x40013000, COMP_LPCOMP_IRQn):
 *       channel 0 -> AIN0 (P0.02 / D0 on XIAO nRF52840)
 *       channel 1 -> AIN1 (P0.03 / D1 on XIAO nRF52840)
 *   - Reference sources:
 *       ExternalPin  -> ARef using AIN2 (P0.04)
 *       InternalVRef -> Int1V2 (1.2 V internal bandgap)
 *       InternalDAC  -> VDD (3.3 V) with 6-bit TH resistor ladder (64 steps)
 */
class NRF52Comparator : public AnalogComparator {
    void (*irqCb)(int channel, bool state);
    int irqEdge;
    int activeChannel;
    bool inverted;
    uint32_t vrefMv;
    uint8_t thStep;

    void applyThreshold() {
        uint8_t down = thStep;
        uint8_t up = thStep < 63 ? (uint8_t)(thStep + 1) : 63;
        NRF_COMP->TH = ((uint32_t)up << COMP_TH_THUP_Pos) | ((uint32_t)down << COMP_TH_THDOWN_Pos);
    }

  public:
    explicit NRF52Comparator(uint32_t vrefMv = 3300)
        : irqCb(nullptr), irqEdge(0), activeChannel(0), inverted(false), vrefMv(vrefMv), thStep(32) {}

    virtual int start(int channel, int refSource, int filter, bool inv) override {
        if (channel < 0 || channel > 1)
            return DEVICE_INVALID_PARAMETER;

        activeChannel = channel;
        inverted = inv;

        NRF_COMP->ENABLE = COMP_ENABLE_ENABLE_Disabled << COMP_ENABLE_ENABLE_Pos;
        NRF_COMP->PSEL = (channel == 0) ? COMP_PSEL_PSEL_AnalogInput0 : COMP_PSEL_PSEL_AnalogInput1;
        NRF_COMP->MODE = (COMP_MODE_MAIN_SE << COMP_MODE_MAIN_Pos) |
                         (COMP_MODE_SP_Normal << COMP_MODE_SP_Pos);

        if (refSource == 0) {
            NRF_COMP->REFSEL = COMP_REFSEL_REFSEL_ARef << COMP_REFSEL_REFSEL_Pos;
            NRF_COMP->EXTREFSEL = COMP_EXTREFSEL_EXTREFSEL_AnalogReference2 << COMP_EXTREFSEL_EXTREFSEL_Pos;
        } else if (refSource == 1) {
            NRF_COMP->REFSEL = COMP_REFSEL_REFSEL_Int1V2 << COMP_REFSEL_REFSEL_Pos;
        } else {
            NRF_COMP->REFSEL = COMP_REFSEL_REFSEL_VDD << COMP_REFSEL_REFSEL_Pos;
        }

        NRF_COMP->HYST = (filter == 0) ? (COMP_HYST_HYST_NoHyst << COMP_HYST_HYST_Pos)
                                       : (COMP_HYST_HYST_Hyst50mV << COMP_HYST_HYST_Pos);
        applyThreshold();

        NRF_COMP->EVENTS_READY = 0;
        NRF_COMP->EVENTS_DOWN = 0;
        NRF_COMP->EVENTS_UP = 0;
        NRF_COMP->EVENTS_CROSS = 0;

        NRF_COMP->ENABLE = COMP_ENABLE_ENABLE_Enabled << COMP_ENABLE_ENABLE_Pos;
        NRF_COMP->TASKS_START = 1;
        while (NRF_COMP->EVENTS_READY == 0) {
        }
        return DEVICE_OK;
    }

    virtual int setThresholdMv(int channel, int millivolts) override {
        if (channel < 0 || channel > 1)
            return DEVICE_INVALID_PARAMETER;
        if (millivolts < 0)
            millivolts = 0;
        if ((uint32_t)millivolts > vrefMv)
            millivolts = (int)vrefMv;
        // nRF52 COMP TH formula: V = VREF * (TH + 1) / 64, TH in 0..63
        int step = (int)(((uint32_t)millivolts * 64U) / vrefMv);
        if (step > 0)
            step -= 1;
        if (step > 63)
            step = 63;
        thStep = (uint8_t)step;
        applyThreshold();
        return DEVICE_OK;
    }

    virtual int stop(int channel) override {
        if (channel != activeChannel)
            return DEVICE_OK;
        NRF_COMP->INTENCLR = 0x0F;
        NVIC_DisableIRQ(COMP_LPCOMP_IRQn);
        NRF_COMP->TASKS_STOP = 1;
        NRF_COMP->ENABLE = COMP_ENABLE_ENABLE_Disabled << COMP_ENABLE_ENABLE_Pos;
        return DEVICE_OK;
    }

    virtual bool getOutput(int channel) override {
        (void)channel;
        NRF_COMP->TASKS_SAMPLE = 1;
        bool raw = (NRF_COMP->RESULT & COMP_RESULT_RESULT_Msk) != 0;
        return inverted ? !raw : raw;
    }

    virtual int enableInterrupt(int channel, int edge, void (*cb)(int channel, bool state)) override {
        if (channel < 0 || channel > 1)
            return DEVICE_INVALID_PARAMETER;
        irqCb = cb;
        irqEdge = edge;
        NRF_COMP->INTENCLR = 0x0F;
        uint32_t mask = 0;
        if (edge & 1)
            mask |= COMP_INTENSET_UP_Msk;
        if (edge & 2)
            mask |= COMP_INTENSET_DOWN_Msk;
        NRF_COMP->INTENSET = mask;
        NVIC_ClearPendingIRQ(COMP_LPCOMP_IRQn);
        NVIC_EnableIRQ(COMP_LPCOMP_IRQn);
        return DEVICE_OK;
    }

    void handleIRQ() {
        bool up = NRF_COMP->EVENTS_UP != 0;
        bool down = NRF_COMP->EVENTS_DOWN != 0;
        NRF_COMP->EVENTS_UP = 0;
        NRF_COMP->EVENTS_DOWN = 0;
        NRF_COMP->EVENTS_CROSS = 0;
        if (irqCb) {
            if (up && (irqEdge & 1))
                irqCb(activeChannel, inverted ? false : true);
            if (down && (irqEdge & 2))
                irqCb(activeChannel, inverted ? true : false);
        }
    }
};

static NRF52Comparator s_nrf52Comparator(3300);

static void nrf52_comp_irq_handler() {
    s_nrf52Comparator.handleIRQ();
}

} // namespace codal

namespace pxt {

codal::AnalogOpAmp *getAnalogOpAmp() {
    // nRF52840 / nRF52833 / nRF52832 have no hardware OPAMP peripheral
    return nullptr;
}

codal::AnalogComparator *getAnalogComparator() {
    NVIC_SetVector(COMP_LPCOMP_IRQn, (uint32_t)codal::nrf52_comp_irq_handler);
    return &codal::s_nrf52Comparator;
}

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

#endif // NRF52
