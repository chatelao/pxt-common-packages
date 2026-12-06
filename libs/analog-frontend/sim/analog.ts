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
        /** Edge mask armed via enableInterrupt: 1 = rising, 2 = falling, 3 = both. */
        edgeMask: number;
    }

    const ANALOG_MAX_MV = 3300;
    // Must match EVENT_ID_BASE in libs/analog-frontend/analog.ts
    const COMPARATOR_EVENT_ID_BASE = 60;
    const EDGE_RISING = 1;
    const EDGE_FALLING = 2;

    function mkChannel(refSource: number): AnalogChannelState {
        return {
            running: false, mode: 0, topology: 0, refSource, thresholdMv: 1650,
            vPlusMv: 0, vMinusMv: 0, inverted: false, output: false, edgeMask: 0
        };
    }

    let opampState: AnalogChannelState[] = [mkChannel(0), mkChannel(0)];
    let compState: AnalogChannelState[] = [mkChannel(2), mkChannel(2)];
    let stateRuntime: any = undefined;
    let panel: HTMLDivElement = undefined;

    function clampMv(v: number): number {
        v = v | 0;
        return v < 0 ? 0 : v > ANALOG_MAX_MV ? ANALOG_MAX_MV : v;
    }

    /** Reset channel state (and UI) whenever a new program run starts. */
    function ensureRun() {
        const rt = runtime;
        if (rt === stateRuntime) return;
        stateRuntime = rt;
        opampState = [mkChannel(0), mkChannel(0)];
        compState = [mkChannel(2), mkChannel(2)];
        if (panel && panel.parentNode) panel.parentNode.removeChild(panel);
        panel = undefined;
    }

    function compRefMv(st: AnalogChannelState): number {
        // 0 = external pin (IN-), 1 = internal VREF, 2 = internal DAC / threshold
        return st.refSource === 0 ? st.vMinusMv : st.thresholdMv;
    }

    function compEvaluate(channel: number, fireEvents: boolean) {
        const st = compState[channel];
        if (!st) return;
        const prev = st.output;
        let out = false;
        if (st.running) {
            const raw = st.vPlusMv > compRefMv(st);
            out = st.inverted ? !raw : raw;
        }
        st.output = out;
        if (fireEvents && st.running && out !== prev) {
            const edge = out ? EDGE_RISING : EDGE_FALLING;
            if (st.edgeMask & edge) {
                board().bus.queue(COMPARATOR_EVENT_ID_BASE + channel, edge);
            }
        }
        updatePanel();
    }

    // ---- Simulator control panel (inputs + live status) ----------------------

    interface PanelRefs {
        opStatus: HTMLElement[];
        cmpStatus: HTMLElement[];
        plusLabel: HTMLElement[];
        minusLabel: HTMLElement[];
        plusInput: HTMLInputElement[];
        minusInput: HTMLInputElement[];
        minusRow: HTMLElement[];
    }
    let refs: PanelRefs = undefined;

    function mkEl<K extends keyof HTMLElementTagNameMap>(tag: K, style?: string, text?: string): HTMLElementTagNameMap[K] {
        const e = document.createElement(tag);
        if (style) e.setAttribute("style", style);
        if (text !== undefined) e.textContent = text;
        return e;
    }

    function mkSlider(label: string, initial: number, onInput: (mv: number) => void): { row: HTMLElement, input: HTMLInputElement, value: HTMLElement } {
        const row = mkEl("div", "display:flex;align-items:center;gap:4px;margin:1px 0;");
        row.appendChild(mkEl("span", "width:26px;", label));
        const input = mkEl("input", "flex:1;min-width:0;height:12px;");
        input.type = "range";
        input.min = "0";
        input.max = ANALOG_MAX_MV + "";
        input.step = "10";
        input.value = initial + "";
        const value = mkEl("span", "width:46px;text-align:right;", initial + " mV");
        input.addEventListener("input", () => onInput(parseInt(input.value)));
        row.appendChild(input);
        row.appendChild(value);
        return { row, input, value };
    }

    function ensurePanel() {
        if (panel || typeof document === "undefined" || !document.body) return;
        panel = mkEl("div",
            "position:fixed;left:0;right:0;bottom:0;z-index:10;box-sizing:border-box;padding:4px 6px;" +
            "background:rgba(255,255,255,0.92);border-top:1px solid #999;font:10px/1.3 sans-serif;color:#222;");
        panel.setAttribute("id", "analog-frontend-panel");
        panel.appendChild(mkEl("div", "font-weight:bold;margin-bottom:2px;", "Analog frontend (simulated inputs)"));
        refs = { opStatus: [], cmpStatus: [], plusLabel: [], minusLabel: [], plusInput: [], minusInput: [], minusRow: [] };

        for (let ch = 0; ch < 2; ch++) {
            const box = mkEl("div", "border-top:1px dotted #bbb;padding-top:2px;");
            const head = mkEl("div", "display:flex;justify-content:space-between;");
            head.appendChild(mkEl("span", "", "CMP" + ch));
            const cs = mkEl("span", "", "stopped");
            refs.cmpStatus.push(cs);
            head.appendChild(cs);
            box.appendChild(head);
            const plus = mkSlider("IN+", compState[ch].vPlusMv, mv => setComparatorInput(ch, mv, undefined));
            const minus = mkSlider("IN-", compState[ch].vMinusMv, mv => setComparatorInput(ch, undefined, mv));
            refs.plusInput.push(plus.input); refs.plusLabel.push(plus.value);
            refs.minusInput.push(minus.input); refs.minusLabel.push(minus.value);
            refs.minusRow.push(minus.row);
            box.appendChild(plus.row);
            box.appendChild(minus.row);
            const op = mkEl("div", "color:#555;", "OP" + ch + ": stopped");
            refs.opStatus.push(op);
            box.appendChild(op);
            panel.appendChild(box);
        }
        document.body.appendChild(panel);
        updatePanel();
    }

    function updatePanel() {
        if (!panel || !refs) return;
        for (let ch = 0; ch < 2; ch++) {
            const c = compState[ch];
            const o = opampState[ch];
            const refTxt = c.refSource === 0 ? "ext pin" : c.refSource === 1 ? "VREF 1440 mV" : "DAC " + c.thresholdMv + " mV";
            refs.cmpStatus[ch].textContent = c.running
                ? "ref: " + refTxt + " | out: " + (c.output ? "HIGH" : "LOW")
                : "stopped";
            refs.cmpStatus[ch].style.color = c.running ? (c.output ? "#2e7d32" : "#c62828") : "#777";
            refs.plusLabel[ch].textContent = c.vPlusMv + " mV";
            refs.minusLabel[ch].textContent = c.vMinusMv + " mV";
            refs.plusInput[ch].value = c.vPlusMv + "";
            refs.minusInput[ch].value = c.vMinusMv + "";
            // IN- only matters for an external reference pin
            refs.minusRow[ch].style.display = c.refSource === 0 ? "flex" : "none";
            refs.opStatus[ch].textContent = "OP" + ch + ": " + (o.running
                ? "running (" + (o.mode === 1 ? "low power" : "high speed") + ", topology " + o.topology + ")"
                : "stopped");
        }
    }

    function setComparatorInput(channel: number, plusMv: number | undefined, minusMv: number | undefined) {
        ensureRun();
        const st = compState[channel];
        if (!st) return;
        if (plusMv !== undefined) st.vPlusMv = clampMv(plusMv);
        if (minusMv !== undefined) st.vMinusMv = clampMv(minusMv);
        compEvaluate(channel, true);
    }

    /**
     * Test/automation hook (also used by the panel sliders).
     * Example: pxsim.analogFrontend.setComparatorInput(0, 2000)
     */
    export const analogFrontend = {
        setComparatorInput,
        getComparator(channel: number): AnalogChannelState {
            ensureRun();
            return compState[channel];
        },
        getOpAmp(channel: number): AnalogChannelState {
            ensureRun();
            return opampState[channel];
        }
    };

    export namespace opamp {
        export function start(channel: number, mode: number): void {
            ensureRun();
            const st = opampState[channel];
            if (st) {
                st.running = true;
                st.mode = mode;
                ensurePanel();
                updatePanel();
            }
        }

        export function setTopology(channel: number, topology: number): boolean {
            ensureRun();
            const st = opampState[channel];
            if (!st) return false;
            st.topology = topology;
            updatePanel();
            return true;
        }

        export function stop(channel: number): void {
            ensureRun();
            const st = opampState[channel];
            if (st) {
                st.running = false;
                updatePanel();
            }
        }

        export function isRunning(channel: number): boolean {
            ensureRun();
            const st = opampState[channel];
            return st ? st.running : false;
        }
    }

    export namespace comparator {
        export function start(channel: number, ref: number, filter: number, inverted: boolean): void {
            ensureRun();
            const st = compState[channel];
            if (st) {
                st.running = true;
                st.refSource = ref;
                st.inverted = !!inverted;
                if (ref === 1) st.thresholdMv = 1440;
                ensurePanel();
                // Establish the initial output level silently (no event on start)
                compEvaluate(channel, false);
            }
        }

        export function setThresholdMv(channel: number, millivolts: number): void {
            ensureRun();
            const st = compState[channel];
            if (st) {
                st.thresholdMv = clampMv(millivolts);
                compEvaluate(channel, true);
            }
        }

        export function stop(channel: number): void {
            ensureRun();
            const st = compState[channel];
            if (st) {
                st.running = false;
                st.output = false;
                updatePanel();
            }
        }

        export function output(channel: number): boolean {
            ensureRun();
            const st = compState[channel];
            if (!st || !st.running) return false;
            compEvaluate(channel, false);
            return st.output;
        }

        export function enableInterrupt(channel: number, edge: number): void {
            ensureRun();
            const st = compState[channel];
            if (st) {
                st.mode = edge;
                st.edgeMask = (st.edgeMask | edge) & 3;
            }
        }

        export function setWindowMode(enabled: boolean): boolean {
            return true;
        }
    }
}
