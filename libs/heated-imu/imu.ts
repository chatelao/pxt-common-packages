namespace imu {
    /**
     * Read IMU die temperature in degrees Celsius.
     */
    //% blockId=imu_temp_c block="imu temperature (°C)"
    export function temperatureC(): number {
        return Math.idiv(temperatureC100(), 100);
    }
}
