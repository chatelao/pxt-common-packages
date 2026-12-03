namespace comparator {
    const EVENT_ID_BASE = 60;

    /**
     * Run code when the comparator output crosses the threshold.
     */
    //% block="on $channel $edge"
    //% parts="comparator"
    //% weight=88
    export function onEvent(channel: ComparatorChannel, edge: ComparatorEdge, handler: () => void): void {
        enableInterrupt(channel, edge);
        if (edge === ComparatorEdge.Both) {
            control.onEvent(EVENT_ID_BASE + channel, ComparatorEdge.Rising, handler);
            control.onEvent(EVENT_ID_BASE + channel, ComparatorEdge.Falling, handler);
        } else {
            control.onEvent(EVENT_ID_BASE + channel, edge, handler);
        }
    }
}
