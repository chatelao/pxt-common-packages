//% color=#3b5998 icon="\uf1b9" weight=80
declare namespace can {
    /**
     * Initialize a CAN / CAN FD controller.
     */
    //% block="can init $channel at $bitrate fd $fd loopback $loopback"
    //% shim=can::init
    function init(channel: CANChannel, bitrate: CANBitrate, fd?: boolean, loopback?: boolean): boolean;

    /**
     * Transmit a CAN or CAN FD frame payload buffer.
     */
    //% block="can send id $id data $data extended $extended fd $fd"
    //% shim=can::send
    function send(id: number, data: Buffer, extended?: boolean, fd?: boolean): boolean;

    /**
     * Put the onboard CAN transceiver into standby (true) or normal mode (false).
     */
    //% block="can set standby $standby"
    //% shim=can::setStandby
    function setStandby(standby: boolean): void;

    /**
     * Shut down the CAN controller and place the transceiver into standby.
     */
    //% block="can stop"
    //% shim=can::stop
    function stop(): void;
}
