//% color="#00897B" icon="\uf201" block="OpAmp"
//% parts="opamp"
declare namespace opamp {
    /**
     * Start an internal operational amplifier.
     */
    //% block="start $channel in $mode mode"
    //% mode.defl=OpAmpMode.HighSpeed
    //% parts="opamp"
    //% weight=90
    //% shim=opamp::start
    function start(channel: OpAmpChannel, mode?: OpAmpMode): void;

    /**
     * Configure internal OpAmp topology (Follower/PGA on supported MCUs).
     */
    //% block="set $channel topology $topology"
    //% parts="opamp_pga"
    //% advanced=true
    //% weight=60
    //% shim=opamp::setTopology
    function setTopology(channel: OpAmpChannel, topology: OpAmpTopology): boolean;

    /**
     * Stop the operational amplifier and release its pins.
     */
    //% block="stop $channel"
    //% parts="opamp"
    //% weight=80
    //% shim=opamp::stop
    function stop(channel: OpAmpChannel): void;

    /**
     * Check whether the operational amplifier is running.
     */
    //% block="$channel is running"
    //% parts="opamp"
    //% weight=70
    //% shim=opamp::isRunning
    function isRunning(channel: OpAmpChannel): boolean;
}

//% color="#5E35B1" icon="\uf0e7" block="Comparator"
//% parts="comparator"
declare namespace comparator {
    /**
     * Start the analog comparator with a selectable reference source and filter.
     */
    //% block="start $channel with $ref || filter $filter inverted $inverted"
    //% ref.defl=ComparatorReference.InternalDAC
    //% filter.defl=ComparatorFilter.Medium
    //% inverted.defl=false
    //% parts="comparator"
    //% weight=95
    //% shim=comparator::start
    function start(
        channel: ComparatorChannel,
        ref?: ComparatorReference,
        filter?: ComparatorFilter,
        inverted?: boolean
    ): void;

    /**
     * Set the internal threshold reference in millivolts (0..3300 mV).
     */
    //% block="set $channel threshold to $millivolts mV"
    //% millivolts.min=0 millivolts.max=3300 millivolts.defl=1650
    //% parts="comp_dac_ref"
    //% weight=90
    //% shim=comparator::setThresholdMv
    function setThresholdMv(channel: ComparatorChannel, millivolts: number): void;

    /**
     * Stop the comparator.
     */
    //% block="stop $channel"
    //% parts="comparator"
    //% weight=80
    //% shim=comparator::stop
    function stop(channel: ComparatorChannel): void;

    /**
     * Read the current digital comparator output (true when IN+ > IN-).
     */
    //% block="$channel output"
    //% parts="comparator"
    //% weight=85
    //% shim=comparator::output
    function output(channel: ComparatorChannel): boolean;

    /**
     * Enable hardware edge interrupt for a comparator channel.
     */
    //% parts="comparator"
    //% shim=comparator::enableInterrupt
    function enableInterrupt(channel: ComparatorChannel, edge: ComparatorEdge): void;

    /**
     * Enable window comparator mode (CMP0 + CMP1 combined), if supported.
     */
    //% block="set window mode $enabled"
    //% parts="comp_window"
    //% advanced=true
    //% weight=50
    //% shim=comparator::setWindowMode
    function setWindowMode(enabled: boolean): boolean;
}
