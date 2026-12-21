/**
 * Drag-and-drop Web Control Dashboard over WiFi Access Point
 */
//% color="#00897B" icon="\uf1de" weight=45
//% groups='["Setup", "Controls", "Values"]'
namespace web {
    export enum AudioBand {
        //% block="total volume"
        Volume = 0,
        //% block="sub-bass (20-60 Hz)"
        SubBass = 1,
        //% block="bass (60-250 Hz)"
        Bass = 2,
        //% block="midrange (250-2000 Hz)"
        Midrange = 3,
        //% block="presence (2-6 kHz)"
        Presence = 4,
        //% block="brilliance (6-20 kHz)"
        Brilliance = 5,
    }

    const enum WidgetKind {
        Color = 1,
        Button = 2,
        Slider = 3,
        Status = 4,
        Dropdown = 5,
        Microphone = 6,
    }

    interface WidgetEntry {
        id: number;
        kind: WidgetKind;
        label: string;
        minVal: number;
        maxVal: number;
        value: number;
        text: string;
        order: number;
        optionLabels?: string[];
        optionValues?: string[];
        micLevels?: number[];
        onMic?: ((level: number) => void)[];
        onNumber?: (v: number) => void;
        onClick?: () => void;
        onDropdown?: (value: string) => void;
    }

    interface OrderOverride {
        label: string;
        order: number;
    }

    const UNORDERED = 0x7fffffff;
    let _widgets: WidgetEntry[] = [];
    let _orderOverrides: OrderOverride[] = [];
    let _nextId = 0;
    let _listenerInstalled = false;

    function getController(): net.Controller {
        const inst = net.instance();
        return inst ? inst.controller : undefined;
    }

    function ensureListener(): void {
        if (_listenerInstalled)
            return;
        const c = getController();
        if (!c)
            return;
        _listenerInstalled = true;
        c.onEvent(net.ControllerEvent.DashboardUpdated, () => {
            while (true) {
                const ev = c.dashboardNextEvent();
                if (!ev || ev.length < 8)
                    break;
                const [id, val] = ev.unpack("<ii");
                const w = findById(id);
                if (!w)
                    continue;
                if (w.kind == WidgetKind.Button) {
                    if (w.onClick)
                        w.onClick();
                } else if (w.kind == WidgetKind.Dropdown) {
                    const vals = w.optionValues || [];
                    const clamped = vals.length > 0 ? Math.max(0, Math.min(vals.length - 1, val | 0)) : 0;
                    w.value = clamped;
                    if (w.onDropdown)
                        w.onDropdown(vals[clamped] || "");
                } else if (w.kind == WidgetKind.Microphone) {
                    const band = (val >> 8) & 0x07;
                    const level = val & 0xff;
                    if (band >= 0 && band < 6) {
                        if (!w.micLevels)
                            w.micLevels = [0, 0, 0, 0, 0, 0];
                        w.micLevels[band] = level;
                        const cb = w.onMic ? w.onMic[band] : undefined;
                        if (cb)
                            cb(level);
                    }
                } else {
                    w.value = val;
                    if (w.onNumber)
                        w.onNumber(val);
                }
            }
        });
    }

    function findById(id: number): WidgetEntry {
        for (let i = 0; i < _widgets.length; i++) {
            if (_widgets[i].id === id)
                return _widgets[i];
        }
        return undefined;
    }

    function findOrderOverride(label: string): number {
        for (let i = 0; i < _orderOverrides.length; i++) {
            if (_orderOverrides[i].label === label)
                return _orderOverrides[i].order;
        }
        return UNORDERED;
    }

    function findByKindAndLabel(kind: WidgetKind, label: string): WidgetEntry {
        for (let i = 0; i < _widgets.length; i++) {
            if (_widgets[i].label === label && _widgets[i].kind === kind)
                return _widgets[i];
        }
        return undefined;
    }

    function findOrCreate(kind: WidgetKind, label: string): WidgetEntry {
        const existing = findByKindAndLabel(kind, label);
        if (existing)
            return existing;
        const entry: WidgetEntry = {
            id: _nextId++,
            kind,
            label,
            minVal: 0,
            maxVal: 255,
            value: 0,
            text: "",
            order: findOrderOverride(label),
        };
        _widgets.push(entry);
        return entry;
    }

    function syncWidget(w: WidgetEntry): void {
        const c = getController();
        if (c)
            c.dashboardUpsertWidget(w.id, w.kind, w.label, w.minVal, w.maxVal, w.value, w.text, w.order);
    }

    /**
     * Start the WiFi Access Point (if not already active) and host the interactive Web Dashboard.
     * When a phone or laptop joins the WiFi network, the dashboard pops up automatically.
     */
    //% blockId=web_start_dashboard_step
    //% block="start web dashboard $title||ssid $ssid password $password captive portal $captivePortal"
    //% title.defl="MakeCode Control" ssid.defl="MakeCode-AP" password.defl="" captivePortal.defl=true
    //% group="Setup" weight=100
    export function startWebDashboard(
        title: string = "MakeCode Control",
        ssid: string = "MakeCode-AP",
        password: string = "",
        captivePortal: boolean = true
    ): void {
        startDashboard(title, ssid, password, captivePortal);
    }

    /**
     * Start the WiFi Access Point (if not already active) and host the interactive Web Dashboard.
     * Returns true if the dashboard started successfully.
     */
    //% blockId=web_start_dashboard
    //% block="start web dashboard $title||ssid $ssid password $password captive portal $captivePortal"
    //% title.defl="MakeCode Control" ssid.defl="MakeCode-AP" password.defl="" captivePortal.defl=true
    //% group="Setup" weight=95 advanced=true
    export function startDashboard(
        title: string = "MakeCode Control",
        ssid: string = "MakeCode-AP",
        password: string = "",
        captivePortal: boolean = true
    ): boolean {
        const c = getController();
        if (!c)
            return false;
        ensureListener();
        if (!c.isAPEnabled()) {
            if (!c.startAP(ssid, password, 1, 4))
                return false;
        }
        for (let i = 0; i < _widgets.length; i++)
            syncWidget(_widgets[i]);
        c.dashboardStart(title, captivePortal);
        return true;
    }

    /**
     * Stop the Web Dashboard HTTP and captive-portal DNS servers.
     */
    //% blockId=web_stop_dashboard block="stop web dashboard"
    //% group="Setup" weight=90
    export function stopDashboard(): void {
        const c = getController();
        if (c)
            c.dashboardStop();
    }

    /**
     * Add a Color Picker to the webpage and run code when the user picks a color.
     * `color` is a 24-bit RGB number (0xRRGGBB), compatible with NeoPixel blocks.
     */
    //% blockId=web_on_color_changed
    //% block="on web color $label default $defaultColor=colorNumberPicker changed"
    //% draggableParameters="reporter"
    //% label.defl="Color" defaultColor.defl=0xff0066
    //% group="Controls" weight=90
    export function onColorChanged(
        label: string,
        defaultColor: number,
        handler: (color: number) => void
    ): void {
        ensureListener();
        const w = findOrCreate(WidgetKind.Color, label);
        w.value = defaultColor & 0xffffff;
        w.onNumber = handler;
        syncWidget(w);
    }

    /**
     * Add a Button to the webpage and run code when it is pressed.
     */
    //% blockId=web_on_button_pressed
    //% block="on web button $label pressed"
    //% label.defl="Action"
    //% group="Controls" weight=85
    export function onButtonPressed(
        label: string,
        handler: () => void
    ): void {
        ensureListener();
        const w = findOrCreate(WidgetKind.Button, label);
        w.onClick = handler;
        syncWidget(w);
    }

    /**
     * Add a Slider to the webpage and run code when its value changes.
     */
    //% blockId=web_on_slider_changed
    //% block="on web slider $label min $min max $max default $defaultValue changed"
    //% draggableParameters="reporter"
    //% label.defl="Brightness" min.defl=0 max.defl=255 defaultValue.defl=128
    //% group="Controls" weight=80
    export function onSliderChanged(
        label: string,
        min: number,
        max: number,
        defaultValue: number,
        handler: (value: number) => void
    ): void {
        ensureListener();
        const lo = Math.min(min, max) | 0;
        const hi = Math.max(min, max) | 0;
        const clamped = Math.max(lo, Math.min(hi, defaultValue | 0));
        const w = findOrCreate(WidgetKind.Slider, label);
        w.minVal = lo;
        w.maxVal = hi;
        w.value = clamped;
        w.onNumber = handler;
        syncWidget(w);
    }

    function parseDropdownOptions(raw: string): { labels: string[]; values: string[] } {
        const labels: string[] = [];
        const values: string[] = [];
        if (!raw) return { labels, values };
        const parts = raw.split(",");
        for (let i = 0; i < parts.length; i++) {
            const item = parts[i].trim();
            if (!item) continue;
            const eq = item.indexOf("=");
            if (eq >= 0) {
                const disp = item.slice(0, eq).trim();
                const val = item.slice(eq + 1).trim();
                labels.push(disp || val);
                values.push(val);
            } else {
                labels.push(item);
                values.push(item);
            }
        }
        return { labels, values };
    }

    function findDropdownOptionIndex(w: WidgetEntry, target: string): number {
        const vals = w.optionValues || [];
        const lbls = w.optionLabels || [];
        for (let i = 0; i < vals.length; i++) {
            if (vals[i] === target) return i;
        }
        for (let i = 0; i < lbls.length; i++) {
            if (lbls[i] === target) return i;
        }
        return -1;
    }

    /**
     * Add a Dropdown selector to the webpage and run code when the user picks an option.
     * Options are comma-separated. Use "Display=Value" to separate display text from the constant value (otherwise both are identical).
     */
    //% blockId=web_on_dropdown_changed
    //% block="on web dropdown $label options $options default $defaultValue changed"
    //% draggableParameters="reporter"
    //% label.defl="Mode" options.defl="Option 1,Option 2,Option 3" defaultValue.defl="Option 1"
    //% group="Controls" weight=78
    export function onDropdownChanged(
        label: string,
        options: string,
        defaultValue: string,
        handler: (value: string) => void
    ): void {
        ensureListener();
        const w = findOrCreate(WidgetKind.Dropdown, label);
        const parsed = parseDropdownOptions(options);
        w.optionLabels = parsed.labels;
        w.optionValues = parsed.values;
        w.text = options || "";
        w.minVal = 0;
        w.maxVal = Math.max(0, parsed.values.length - 1);
        const idx = defaultValue ? findDropdownOptionIndex(w, defaultValue.trim()) : 0;
        w.value = idx >= 0 ? idx : 0;
        w.onDropdown = handler;
        syncWidget(w);
    }

    /**
     * Add a Microphone analyzer to the webpage and run code when the selected volume or frequency band updates (0-255).
     * Browser microphone permission is only requested when the user enables the microphone on the webpage.
     */
    //% blockId=web_on_audio_band_changed
    //% block="on web microphone $label $band changed"
    //% draggableParameters="reporter"
    //% label.defl="Microphone" band.defl=web.AudioBand.Volume
    //% group="Controls" weight=72
    export function onAudioBandChanged(
        label: string,
        band: AudioBand,
        handler: (level: number) => void
    ): void {
        ensureListener();
        const w = findOrCreate(WidgetKind.Microphone, label);
        if (!w.micLevels)
            w.micLevels = [0, 0, 0, 0, 0, 0];
        if (!w.onMic)
            w.onMic = [];
        const b = Math.max(0, Math.min(5, band | 0));
        w.onMic[b] = handler;
        w.minVal = 0;
        w.maxVal = 255;
        w.value = (w.value | (1 << b));
        syncWidget(w);
    }

    /**
     * Get the current 24-bit color (0xRRGGBB) of a web color picker.
     */
    //% blockId=web_get_color block="web color $label"
    //% label.defl="Color"
    //% group="Values" weight=70
    export function color(label: string): number {
        const w = findOrCreate(WidgetKind.Color, label);
        return w.value & 0xffffff;
    }

    /**
     * Update a web color picker's displayed color from the board.
     */
    //% blockId=web_set_color block="set web color $label to $rgb=colorNumberPicker"
    //% label.defl="Color" rgb.defl=0xff0066
    //% group="Values" weight=65
    export function setColor(label: string, rgb: number): void {
        const w = findOrCreate(WidgetKind.Color, label);
        w.value = rgb & 0xffffff;
        syncWidget(w);
    }

    /**
     * Get the current numeric value of a web slider.
     */
    //% blockId=web_get_slider block="web slider $label"
    //% label.defl="Brightness"
    //% group="Values" weight=60
    export function sliderValue(label: string): number {
        const w = findOrCreate(WidgetKind.Slider, label);
        return w.value;
    }

    /**
     * Update a web slider's displayed value from the board.
     */
    //% blockId=web_set_slider block="set web slider $label to $value"
    //% label.defl="Brightness" value.defl=128
    //% group="Values" weight=55
    export function setSliderValue(label: string, value: number): void {
        const w = findOrCreate(WidgetKind.Slider, label);
        const v = Math.max(w.minVal, Math.min(w.maxVal, value | 0));
        w.value = v;
        syncWidget(w);
    }

    /**
     * Get the current selected value of a web dropdown.
     */
    //% blockId=web_get_dropdown block="web dropdown $label"
    //% label.defl="Mode"
    //% group="Values" weight=52
    export function dropdownValue(label: string): string {
        const w = findOrCreate(WidgetKind.Dropdown, label);
        const vals = w.optionValues || [];
        return vals[w.value] || "";
    }

    /**
     * Update a web dropdown's selected option from the board (by value or display text).
     */
    //% blockId=web_set_dropdown block="set web dropdown $label to $value"
    //% label.defl="Mode" value.defl="Option 1"
    //% group="Values" weight=51
    export function setDropdown(label: string, value: string): void {
        const w = findOrCreate(WidgetKind.Dropdown, label);
        const idx = findDropdownOptionIndex(w, (value || "").trim());
        if (idx >= 0) {
            w.value = idx;
            syncWidget(w);
        }
    }

    /**
     * Get the latest level (0-255) for a web microphone total volume or frequency band.
     * Requires a matching "on web microphone ... changed" event block to activate the microphone.
     */
    //% blockId=web_get_audio_level block="web microphone $label $band"
    //% label.defl="Microphone" band.defl=web.AudioBand.Volume
    //% group="Values" weight=50
    export function audioLevel(label: string, band: AudioBand): number {
        const w = findByKindAndLabel(WidgetKind.Microphone, label);
        if (!w || !w.micLevels)
            return 0;
        const b = Math.max(0, Math.min(5, band | 0));
        return w.micLevels[b] | 0;
    }

    /**
     * Display or update a live text readout on the webpage.
     */
    //% blockId=web_set_status block="set web status $label to $text||order $order"
    //% label.defl="Status" text.defl="Ready" order.defl=0
    //% group="Values" weight=50
    export function setStatus(label: string, text: string, order?: number): void {
        const w = findOrCreate(WidgetKind.Status, label);
        w.text = text || "";
        if (order !== undefined)
            w.order = order | 0;
        syncWidget(w);
    }

    /**
     * Set the display order (index) of a web dashboard element. Lower values appear first.
     */
    //% blockId=web_set_order block="set web order of $label to $order"
    //% label.defl="Color" order.defl=0
    //% group="Controls" weight=75
    export function setOrder(label: string, order: number): void {
        const ord = order | 0;
        let updatedOverride = false;
        for (let i = 0; i < _orderOverrides.length; i++) {
            if (_orderOverrides[i].label === label) {
                _orderOverrides[i].order = ord;
                updatedOverride = true;
                break;
            }
        }
        if (!updatedOverride)
            _orderOverrides.push({ label, order: ord });

        for (let i = 0; i < _widgets.length; i++) {
            if (_widgets[i].label === label) {
                _widgets[i].order = ord;
                syncWidget(_widgets[i]);
            }
        }
    }
}
