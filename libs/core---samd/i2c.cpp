#include "pxt.h"
#include "ErrorNo.h"
#include "CodalDmesg.h"
#include "configkeys.h"

#ifdef CODAL_I2C

#ifdef SAMD21

#include "codal_target_hal.h"
#include "hal_gpio.h"
#include "pinmap.h"

extern "C" {
#include "sercom.h"
#include "hal_i2c_m_sync.h"
}

#define MAX_I2C_RETRIES 2

namespace pxt {

static bool pinHasSercom(int pinCfg, int sercomIdx) {
    if (pinCfg < 0)
        return false;
    int pinName = pinCfg & CFG_PIN_NAME_MSK;
    if (pinName == 0xff)
        return false;
    const mcu_pin_obj_t *pin = samd_peripherals_get_pin(pinName);
    if (!pin)
        return false;
    for (int i = 0; i < NUM_SERCOMS_PER_PIN; i++) {
        if (pin->sercom[i].index == sercomIdx)
            return true;
    }
    return false;
}

/**
 * SAMD21 I2C wrapper that avoids SERCOM conflicts with ZSPI:
 *  - skips SERCOMs already claimed in used_sercoms[]
 *  - prefers an alternate SERCOM (e.g. SERCOM2 over SERCOM0 on XIAO SAMD21 D4/D5)
 *    when the primary SERCOM is shared with the board's default SPI pins
 *  - reserves the chosen SERCOM in used_sercoms[] so later ZSPI::init() cannot clobber it
 */
class Samd21I2C : public codal::I2C {
    uint32_t sclMux;
    uint32_t sdaMux;
    Sercom *instance;
    i2c_m_sync_desc i2c;

    void reset() {
        i2c_m_sync_disable(&this->i2c);
        i2c_m_sync_deinit(&this->i2c);

        gpio_set_pin_function(this->sda.name, GPIO_PIN_FUNCTION_OFF);
        gpio_set_pin_function(this->scl.name, GPIO_PIN_FUNCTION_OFF);

        gpio_set_pin_direction(this->sda.name, GPIO_DIRECTION_OUT);
        gpio_set_pin_direction(this->scl.name, GPIO_DIRECTION_OUT);
        gpio_set_pin_level(this->sda.name, false);
        gpio_set_pin_level(this->scl.name, false);
        target_wait_us(10);

        gpio_set_pin_level(this->sda.name, true);
        gpio_set_pin_level(this->scl.name, true);

        for (int i = 0; i < 8; i++) {
            gpio_set_pin_level(this->scl.name, true);
            target_wait_us(3);
            gpio_set_pin_level(this->scl.name, false);
            target_wait_us(3);
        }

        gpio_set_pin_function(this->scl.name, GPIO_DIRECTION_IN);
        gpio_set_pin_function(this->sda.name, GPIO_DIRECTION_IN);
        gpio_set_pin_pull_mode(this->scl.name, GPIO_PULL_OFF);
        gpio_set_pin_pull_mode(this->sda.name, GPIO_PULL_OFF);
        scl._setMux(sclMux);
        sda._setMux(sdaMux);

        memset(&i2c, 0, sizeof(i2c_m_sync_desc));
        i2c_m_sync_init(&i2c, this->instance);
        i2c_m_sync_set_baudrate(&i2c, 0, 100);
        i2c_m_sync_enable(&i2c);

        this->instance->I2CM.STATUS.bit.BUSSTATE = 1;
        while (this->instance->I2CM.SYNCBUSY.bit.SYSOP)
            ;
    }

  protected:
    ZPin &sda, &scl;

  public:
    Samd21I2C(ZPin &sda, ZPin &scl) : codal::I2C(sda, scl), sda(sda), scl(scl) {
        const mcu_pin_obj_t *sda_pin = samd_peripherals_get_pin(sda.name);
        const mcu_pin_obj_t *scl_pin = samd_peripherals_get_pin(scl.name);

        int sercomIdx = -1;
        int sda_fun = -1;
        int scl_fun = -1;

        int fallbackIdx = -1;
        int fallbackSdaFun = -1;
        int fallbackSclFun = -1;

        int defaultMosi = getConfig(CFG_PIN_MOSI, -1);
        int defaultMiso = getConfig(CFG_PIN_MISO, -1);
        int defaultSck = getConfig(CFG_PIN_SCK, -1);

        for (int i = 0; i < 2; i++) {
            uint8_t idx = sda_pin->sercom[i].index;
            if (idx == 0x3f || idx >= SERCOM_INST_NUM || sda_pin->sercom[i].pad != 0)
                continue;
            if (used_sercoms[idx])
                continue;

            int matchedSclFun = -1;
            for (int j = 0; j < 2; j++) {
                if (scl_pin->sercom[j].index == idx && scl_pin->sercom[j].pad == 1) {
                    matchedSclFun = (j == 0) ? MUX_C : MUX_D;
                    break;
                }
            }
            if (matchedSclFun == -1)
                continue;

            int candidateSdaFun = (i == 0) ? MUX_C : MUX_D;
            bool sharesDefaultSpi = pinHasSercom(defaultMosi, idx) ||
                                    pinHasSercom(defaultMiso, idx) ||
                                    pinHasSercom(defaultSck, idx);

            if (!sharesDefaultSpi) {
                sercomIdx = idx;
                sda_fun = candidateSdaFun;
                scl_fun = matchedSclFun;
                break;
            }
            if (fallbackIdx == -1) {
                fallbackIdx = idx;
                fallbackSdaFun = candidateSdaFun;
                fallbackSclFun = matchedSclFun;
            }
        }

        if (sercomIdx == -1) {
            sercomIdx = fallbackIdx;
            sda_fun = fallbackSdaFun;
            scl_fun = fallbackSclFun;
        }

        if (sercomIdx < 0)
            target_panic(DEVICE_HARDWARE_CONFIGURATION_ERROR);

        used_sercoms[sercomIdx] = 1;

        gpio_set_pin_direction(sda_pin->number, GPIO_DIRECTION_OUT);
        gpio_set_pin_direction(scl_pin->number, GPIO_DIRECTION_OUT);
        gpio_set_pin_level(sda_pin->number, true);
        gpio_set_pin_level(scl_pin->number, true);

        gpio_set_pin_function(sda_pin->number, GPIO_PIN_FUNCTION_OFF);
        gpio_set_pin_function(scl_pin->number, GPIO_PIN_FUNCTION_OFF);
        gpio_set_pin_direction(sda_pin->number, GPIO_DIRECTION_IN);
        gpio_set_pin_direction(scl_pin->number, GPIO_DIRECTION_IN);

        gpio_set_pin_pull_mode(sda_pin->number, GPIO_PULL_DOWN);
        gpio_set_pin_pull_mode(scl_pin->number, GPIO_PULL_DOWN);
        target_wait_us(10);

        gpio_set_pin_pull_mode(sda_pin->number, GPIO_PULL_OFF);
        gpio_set_pin_pull_mode(scl_pin->number, GPIO_PULL_OFF);
        target_wait_us(3);

        sclMux = scl_fun;
        sdaMux = sda_fun;

        sda._setMux(sda_fun);
        scl._setMux(scl_fun);

        this->instance = sercom_insts[sercomIdx];
        samd_peripherals_sercom_clock_init(this->instance, sercomIdx);

        memset(&i2c, 0, sizeof(i2c_m_sync_desc));
        int ret = i2c_m_sync_init(&i2c, this->instance);
        ret = i2c_m_sync_set_baudrate(&i2c, 0, 100);
        CODAL_ASSERT(ret == 0, DEVICE_HARDWARE_CONFIGURATION_ERROR);

        ret = i2c_m_sync_enable(&i2c);
        CODAL_ASSERT(ret == 0, DEVICE_HARDWARE_CONFIGURATION_ERROR);

        this->instance->I2CM.STATUS.bit.BUSSTATE = 1;
        while (this->instance->I2CM.SYNCBUSY.bit.SYSOP)
            ;
    }

    virtual int setFrequency(uint32_t frequency) {
        i2c_m_sync_disable(&i2c);
        int ret = i2c_m_sync_set_baudrate(&i2c, 0, frequency / 1000);
        i2c_m_sync_enable(&i2c);
        return (ret < 0) ? DEVICE_INVALID_PARAMETER : DEVICE_OK;
    }

    virtual int write(uint16_t address, uint8_t *data, int len, bool repeated = false) {
        address = address >> 1;
        struct _i2c_m_msg msg;
        int ret = I2C_OK;

        for (int i = 0; i < MAX_I2C_RETRIES; i++) {
            msg.addr = address;
            msg.len = len;
            msg.flags = repeated ? 0 : I2C_M_STOP;
            msg.buffer = (uint8_t *)data;
            ret = _i2c_m_sync_transfer(&i2c.device, &msg);
            if (ret == I2C_OK)
                return DEVICE_OK;
        }

        if (ret == -5 || ret == -4)
            this->reset();

        return DEVICE_I2C_ERROR;
    }

    virtual int read(uint16_t address, uint8_t *data, int len, bool repeated = false) {
        address = address >> 1;
        struct _i2c_m_msg msg;
        int ret = I2C_OK;

        for (int i = 0; i < MAX_I2C_RETRIES; i++) {
            msg.addr = address;
            msg.len = len;
            msg.flags = (repeated ? 0 : I2C_M_STOP) | I2C_M_RD;
            msg.buffer = data;
            ret = _i2c_m_sync_transfer(&i2c.device, &msg);
            if (ret == I2C_OK)
                return DEVICE_OK;
        }

        if (ret == -5 || ret == -4)
            this->reset();

        return DEVICE_I2C_ERROR;
    }

    virtual int readRegister(uint16_t address, uint8_t reg, uint8_t *data, int length,
                             bool repeated = true) {
        int ret = write(address, &reg, 1, repeated);
        if (ret)
            return ret;
        return read(address, data, length, false);
    }
};

} // namespace pxt

#define PXT_SAMD_I2C_IMPL pxt::Samd21I2C

#else
#define PXT_SAMD_I2C_IMPL CODAL_I2C
#endif

namespace pins {

class CodalI2CProxy {
  private:
    DevicePin *sda;
    DevicePin *scl;
    PXT_SAMD_I2C_IMPL i2c;

  public:
    CodalI2CProxy *next;

  public:
    CodalI2CProxy(DevicePin *_sda, DevicePin *_scl)
        : sda(_sda), scl(_scl), i2c(*_sda, *_scl), next(NULL) {}

    CODAL_I2C *getI2C() { return &(this->i2c); }

    bool matchPins(DevicePin *sda, DevicePin *scl) { return this->sda == sda && this->scl == scl; }

    Buffer readBuffer(int address, int size, bool repeat = false) {
        Buffer buf = mkBuffer(NULL, size);
        registerGCObj(buf);
        int status = this->i2c.read(address << 1, buf->data, size, repeat);
        unregisterGCObj(buf);
        if (status != ErrorCode::DEVICE_OK) {
            buf = 0;
        }
        return buf;
    }

    int writeBuffer(int address, Buffer buf, bool repeat = false) {
        return this->i2c.write(address << 1, buf->data, buf->length, repeat);
    }
};

} // namespace pins

namespace I2CMethods {
/**
 * Read `size` bytes from a 7-bit I2C `address`.
 */
//%
Buffer readBuffer(I2C_ i2c, int address, int size, bool repeat = false) {
    return i2c->readBuffer(address, size, repeat);
}

/**
 * Write bytes to a 7-bit I2C `address`.
 */
//%
int writeBuffer(I2C_ i2c, int address, Buffer buf, bool repeat = false) {
    return i2c->writeBuffer(address, buf, repeat);
}

} // namespace I2CMethods

namespace pins {

static I2C_ i2cs(NULL);
/**
 * Opens a Serial communication driver
 */
//% help=pins/create-i2c
//% parts=i2c
I2C_ createI2C(DigitalInOutPin sda, DigitalInOutPin scl) {
    // pick up defaults
    if (!sda || !scl) {
        DMESG("i2c: lookup default pins");
        sda = LOOKUP_PIN(SDA);
        scl = LOOKUP_PIN(SCL);
    }

    // lookup existing devices
    auto dev = i2cs;
    while (dev) {
        if (dev->matchPins(sda, scl)) {
            DMESG("i2c: found existing i2c");
            return dev;
        }
        dev = dev->next;
    }

    // allocate new one
    DMESG("i2c: mounting on new device");
    auto ser = new CodalI2CProxy(sda, scl);
    // push in list
    ser->next = i2cs;
    i2cs = ser;
    return ser;
}

} // namespace pins

namespace pxt {
CODAL_I2C *getI2C(DigitalInOutPin sda, DigitalInOutPin scl) {
    auto i2c = pins::createI2C(sda, scl);
    return i2c->getI2C();
}
} // namespace pxt

#endif
