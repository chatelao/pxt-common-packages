namespace battery {
    /**
     * Returns true if battery voltage is below 3500 mV.
     */
    //% blockId=battery_is_low block="battery is low"
    export function isLow(): boolean {
        return voltageMv() < 3500;
    }
}
