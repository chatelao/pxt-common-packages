namespace pxsim {
    export interface AnalogChannelState {
        running: boolean;
        mode: number;
        topology: number;
        refSource: number;
        thresholdMv: number;
        vPlusMv: number;
        vMinusMv: number;
        inverted: boolean;
        output: boolean;
    }

    const opampState: AnalogChannelState[] = [
        { running: false, mode: 0, topology: 0, refSource: 0, thresholdMv: 1650, vPlusMv: 0, vMinusMv: 0, inverted: false, output: false },
        { running: false, mode: 0, topology: 0, refSource: 0, thresholdMv: 1650, vPlusMv: 0, vMinusMv: 0, inverted: false, output: false }
    ];

    const compState: AnalogChannelState[] = [
        { running: false, mode: 0, topology: 0, refSource: 2, thresholdMv: 1650, vPlusMv: 0, vMinusMv: 0, inverted: false, output: false },
        { running: false, mode: 0, topology: 0, refSource: 2, thresholdMv: 1650, vPlusMv: 0, vMinusMv: 0, inverted: false, output: false }
    ];

    export namespace opamp {
        export function start(channel: number, mode: number): void {
            const st = opampState[channel];
            if (st) {
                st.running = true;
                st.mode = mode;
            }
        }

        export function setTopology(channel: number, topology: number): boolean {
            const st = opampState[channel];
            if (!st) return false;
            st.topology = topology;
            return true;
        }

        export function stop(channel: number): void {
            const st = opampState[channel];
            if (st) st.running = false;
        }

        export function isRunning(channel: number): boolean {
            const st = opampState[channel];
            return st ? st.running : false;
        }
    }

    export namespace comparator {
        export function start(channel: number, ref: number, filter: number, inverted: boolean): void {
            const st = compState[channel];
            if (st) {
                st.running = true;
                st.refSource = ref;
                st.inverted = inverted;
                if (ref === 1) st.thresholdMv = 1440;
            }
        }

        export function setThresholdMv(channel: number, millivolts: number): void {
            const st = compState[channel];
            if (st) {
                st.thresholdMv = Math.max(0, Math.min(3300, millivolts | 0));
            }
        }

        export function stop(channel: number): void {
            const st = compState[channel];
            if (st) st.running = false;
        }

        export function output(channel: number): boolean {
            const st = compState[channel];
            if (!st || !st.running) return false;
            const refMv = st.refSource === 0 ? st.vMinusMv : st.thresholdMv;
            const raw = st.vPlusMv > refMv;
            st.output = st.inverted ? !raw : raw;
            return st.output;
        }

        export function enableInterrupt(channel: number, edge: number): void {
            const st = compState[channel];
            if (st) st.mode = edge;
        }

        export function setWindowMode(enabled: boolean): boolean {
            return true;
        }
    }
}
