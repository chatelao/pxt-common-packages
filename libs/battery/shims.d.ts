//% color=#2e7d32 weight=54 icon="\uf240"
//% block="Battery"
declare namespace battery {
    /**
     * Measure battery voltage in millivolts (enables divider, averages 16 samples, disables divider).
     */
    //% blockId=battery_voltage_mv block="battery voltage (mV)"
    //% shim=battery::voltageMv
    function voltageMv(): number;

    /**
     * Estimate LiPo battery charge percentage (0..100%).
     */
    //% blockId=battery_percent block="battery percent"
    //% shim=battery::percent
    function percent(): number;
}
