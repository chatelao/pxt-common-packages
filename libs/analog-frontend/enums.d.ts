declare enum OpAmpChannel {
    //% block="OpAmp 0"
    OpAmp0 = 0,
    //% block="OpAmp 1"
    OpAmp1 = 1
}

declare enum OpAmpMode {
    //% block="high speed"
    HighSpeed = 0,
    //% block="low power"
    LowPower = 1
}

declare enum OpAmpTopology {
    //% block="standalone (external resistors)"
    Standalone = 0,
    //% block="voltage follower (1x)"
    Follower = 1,
    //% block="PGA 2x"
    PGA2x = 2,
    //% block="PGA 4x"
    PGA4x = 4,
    //% block="PGA 8x"
    PGA8x = 8,
    //% block="PGA 16x"
    PGA16x = 16
}

declare enum ComparatorChannel {
    //% block="Comparator 0"
    Comp0 = 0,
    //% block="Comparator 1"
    Comp1 = 1
}

declare enum ComparatorReference {
    //% block="external reference pin"
    ExternalPin = 0,
    //% block="internal VREF"
    InternalVRef = 1,
    //% block="internal DAC / threshold"
    InternalDAC = 2
}

declare enum ComparatorEdge {
    //% block="rising (above threshold)"
    Rising = 1,
    //% block="falling (below threshold)"
    Falling = 2,
    //% block="both edges"
    Both = 3
}

declare enum ComparatorFilter {
    //% block="none"
    None = 0,
    //% block="fast (PCLK/8)"
    Fast = 1,
    //% block="medium (PCLK/16)"
    Medium = 2,
    //% block="slow (PCLK/32)"
    Slow = 3
}
