//% color=#2e7d32 weight=54 icon="\uf240"
//% block="Battery"
namespace battery {
    let _adcPin: AnalogInPin = null;
    let _enablePin: DigitalInOutPin = null;
    let _enableActiveLow = false;
    let _keepEnabled = false;
    let _dividerNum = 2;
    let _dividerDen = 1;
    let _vrefMv = 3300;
    let _adcMax = 1023;

    /**
     * Configure the onboard battery voltage divider monitor.
     * Call this once from a board's init.ts.
     */
    export function configure(
        adcPin: AnalogInPin,
        enablePin: DigitalInOutPin = null,
        enableActiveLow: boolean = false,
        dividerNum: number = 2,
        dividerDen: number = 1,
        vrefMv: number = 3300,
        adcMax: number = 1023,
        keepEnabled: boolean = false
    ): void {
        _adcPin = adcPin;
        _enablePin = enablePin;
        _enableActiveLow = enableActiveLow;
        _dividerNum = dividerNum > 0 ? dividerNum : 1;
        _dividerDen = dividerDen > 0 ? dividerDen : 1;
        _vrefMv = vrefMv > 0 ? vrefMv : 3300;
        _adcMax = adcMax > 0 ? adcMax : 1023;
        _keepEnabled = keepEnabled;
        if (_enablePin && _keepEnabled) {
            _enablePin.digitalWrite(!_enableActiveLow);
        }
    }

    /**
     * Measure battery voltage in millivolts (enables divider, averages 16 samples, restores divider).
     */
    //% blockId=battery_voltage_mv block="battery voltage (mV)"
    export function voltageMv(): number {
        if (!_adcPin) return 0;

        if (_enablePin) {
            _enablePin.digitalWrite(!_enableActiveLow);
            pause(5);
        }

        // Discard the first sample after enabling the divider path
        _adcPin.analogRead();

        let sum = 0;
        for (let i = 0; i < 16; i++) {
            sum += _adcPin.analogRead();
        }

        if (_enablePin && !_keepEnabled) {
            _enablePin.digitalWrite(_enableActiveLow);
        }

        const avg = Math.idiv(sum, 16);
        const adcMv = Math.idiv(avg * _vrefMv, _adcMax);
        return Math.idiv(adcMv * _dividerNum, _dividerDen);
    }

    /**
     * Estimate LiPo battery charge percentage (0..100%).
     */
    //% blockId=battery_percent block="battery percent"
    export function percent(): number {
        const mv = voltageMv();
        if (mv <= 3300) return 0;
        if (mv >= 4200) return 100;
        return Math.idiv((mv - 3300) * 100, 900);
    }

    /**
     * Returns true if battery voltage is below 3500 mV.
     */
    //% blockId=battery_is_low block="battery is low"
    export function isLow(): boolean {
        return voltageMv() < 3500;
    }
}
