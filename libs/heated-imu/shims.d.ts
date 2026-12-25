//% color=#7b1fa2 weight=55 icon="\uf14e"
//% block="IMU"
declare namespace imu {
    /**
     * Initialize the onboard 6-axis IMU. Returns true if the sensor responded.
     */
    //% blockId=imu_init block="imu init"
    //% shim=imu::init
    function init(): boolean;

    /**
     * Read raw acceleration along an axis.
     */
    //% blockId=imu_accel block="imu acceleration %axis"
    //% shim=imu::acceleration
    function acceleration(axis: IMUAxis): number;

    /**
     * Read raw angular velocity (gyroscope) along an axis.
     */
    //% blockId=imu_gyro block="imu gyroscope %axis"
    //% shim=imu::gyroscope
    function gyroscope(axis: IMUAxis): number;

    /**
     * Read IMU die temperature in hundredths of a degree Celsius (e.g. 2500 = 25.00 C).
     */
    //% blockId=imu_temp block="imu temperature (0.01 C)"
    //% shim=imu::temperatureC100
    function temperatureC100(): number;

    /**
     * Enable or disable the thermally-guarded IMU heater (setpoint in 0.01 C, capped at 5500).
     */
    //% blockId=imu_heater_enable block="imu heater enable %enable|setpoint (0.01 C) %setpointC100"
    //% setpointC100.defl=4000
    //% shim=imu::enableHeater
    function enableHeater(enable: boolean, setpointC100?: number): void;

    /**
     * Run one closed-loop heater control step and return the applied PWM duty (0..614).
     */
    //% blockId=imu_heater_update block="imu update heater"
    //% shim=imu::updateHeater
    function updateHeater(): number;
}
