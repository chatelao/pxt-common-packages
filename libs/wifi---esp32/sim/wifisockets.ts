namespace pxsim {
    export interface WifiSocketBoard extends CommonBoard {
        wifiSocketState: WifiSocketState;
    }

    export class WifiSocket {
        ws: WebSocket
        _err: number
        buffers: Uint8Array[] = []
        readers: (() => void)[] = []
        bytesAvail = 0

        reqInit: RequestInit = {
            headers: {},
            credentials: "omit",
            mode: "cors",
            cache: "no-cache",
            redirect: "manual",
            referrer: "",
        }
        reqUrl: string
        reqSent = false

        constructor(private fd: number) { }

        async openReq(host: string, port: number) {
            if (!/^[\w\-\.]+$/.test(host))
                throw new Error("bad host")
            this.reqUrl = "https://" + host + ":" + port + "/"
            return 0
        }

        _queue(data: string | Uint8Array | ArrayBuffer) {
            let buf: Uint8Array
            if (data instanceof ArrayBuffer)
                buf = new Uint8Array(data)
            else if (data instanceof Uint8Array)
                buf = data
            else
                buf = U.stringToUint8Array(U.toUTF8(data))
            this.buffers.push(buf)
            if (buf.length && this.bytesAvail == 0)
                _wifi._raiseEvent(1000 + this.fd)
            this.bytesAvail += buf.length
            const rr = this.readers
            this.readers = []
            for (const r of rr) r()
        }

        openWS(url: string, proto: string[]) {
            this.ws = new WebSocket(url, proto)
            this.ws.binaryType = "arraybuffer"
            return new Promise<number>((resolve) => {
                this.ws.onopen = () => {
                    this.ws.onerror = err => {
                        console.log("ws error", err)
                        this._err = -2
                    }
                    resolve(0)
                }
                this.ws.onclose = () => {
                    console.log("ws close")
                    this._err = -20
                }
                this.ws.onmessage = ev => {
                    this._queue(ev.data)
                }
                this.ws.onerror = () => resolve(-1)
            })
        }

        waitRead() {
            return new Promise<void>(resolve => {
                this.readers.push(resolve)
            })
        }

        read(maxlen: number) {
            if (this._err)
                return this._err
            let b = this.buffers[0]
            if (b) {
                if (b.length <= maxlen) {
                    this.buffers.shift()
                } else {
                    this.buffers[0] = b.slice(maxlen)
                    b = b.slice(0, maxlen)
                }
                this.bytesAvail -= b.length
                return new RefBuffer(b)
            }
            return null
        }

        private async handleFetch() {
            // we ignore post for now
            this.reqSent = true
            const resp = await fetch(this.reqUrl, this.reqInit)
            this._queue(`HTTP/1.1 ${resp.status} ${resp.statusText}\r\n`)
            resp.headers.forEach((v, k) => {
                if (k.toLowerCase() == "content-length")
                    return
                this._queue(`${k}: ${v}\r\n`)
            })
            const data = await resp.arrayBuffer()
            this._queue(`Content-Length: ${data.byteLength}\r\n`)
            this._queue(`\r\n`)
            this._queue(data)
            return 0
        }

        async write(buf: RefBuffer) {
            if (this._err)
                return this._err
            if (this.ws)
                this.ws.send(buf.data)
            else {
                if (this.reqSent)
                    return -2
                let str = U.fromUTF8(U.uint8ArrayToString(buf.data))
                if (str == "\r\n") {
                    const dummy = this.handleFetch()
                    return 0
                }
                str = str.replace(/\r?\n$/, "")
                if (!this.reqInit.method) {
                    const m = /^\s*(\S+)\s+\/(\S+)/.exec(str)
                    if (m) {
                        this.reqInit.method = m[1]
                        this.reqUrl += m[2]
                    }
                } else {
                    const m = /^([^:]+):\s*(.*)/.exec(str)
                    if (m) {
                        (this.reqInit.headers as Record<string, string>)[m[1]] = m[2]
                    }
                }
            }
            return 0
        }

        close() {
            if (this.ws)
                this.ws.close()
        }
    }

    export interface SimDashboardWidget {
        id: number;
        kind: number;
        label: string;
        minVal: number;
        maxVal: number;
        value: number;
        text: string;
        order: number;
    }

    export interface SimMicHandle {
        stream: MediaStream;
        ctx: AudioContext;
        timer: any;
    }

    export class WifiSocketState {
        sockets: WifiSocket[] = [null];
        dashActive: boolean = false;
        dashCollapsed: boolean = false;
        dashTitle: string = "MakeCode Control";
        dashWidgets: SimDashboardWidget[] = [];
        dashEvents: [number, number][] = [];
        dashBusyId: number = -1;
        dashSig: string = "";
        dashMics: { [id: number]: SimMicHandle } = {};
    }
}

namespace pxsim._wifi {
    type int32 = number
    const MAX_SOCKET = 16
    const WIFI_ID = 1234

    export function _allowed() {
        const bid = board()?.runOptions?.boardDefinition?.id
        return !bid || /esp32|-s2|-c6|xmas-tree-pro/.test(bid)
    }

    function getState() {
        const b = board() as WifiSocketBoard
        if (!b.wifiSocketState) {
            if (!_allowed())
                throw new Error("_wifi not enabled")
            b.wifiSocketState = new WifiSocketState()
        }
        return b.wifiSocketState
    }

    function getSock(fd: int32) {
        if (fd < 0 || fd >= MAX_SOCKET)
            return null
        return getState().sockets[fd]
    }

    export function socketAlloc(): int32 {
        const state = getState()
        for (let i = 1; i < state.sockets.length; ++i) {
            if (!state.sockets[i]) {
                state.sockets[i] = new WifiSocket(i)
                return i
            }
        }
        const idx = state.sockets.length
        if (idx >= MAX_SOCKET)
            return -1
        state.sockets.push(new WifiSocket(idx))
        return idx
    }

    export function socketConnectTLS(fd: int32, host: string, port: int32): Promise<int32> {
        const sock = getSock(fd)
        if (!sock)
            return Promise.resolve(-11)
        // TODO loosen this up in future
        if (port == 8883 && /\.azure-devices.net$/.test(host)) {
            return sock.openWS("wss://" + host + "/$iothub/websocket?iothub-no-client-cert=true", ["mqtt"])
        } else if (port == 443 && host == "microsoft.github.io") {
            return sock.openReq(host, port)
        } else {
            console.log("invalid host: " + host)
            return Promise.resolve(-1)
        }
    }

    export function socketConnectTCP(fd: int32, host: string, port: int32): Promise<int32> {
        const sock = getSock(fd)
        if (!sock)
            return Promise.resolve(-11)
        if (!host || port <= 0 || port > 0xffff)
            return Promise.resolve(-3)
        return sock.openWS("ws://" + host + ":" + port + "/", [])
            .catch(() => -1)
    }

    export function socketConnectUDP(fd: int32, host: string, port: int32): Promise<int32> {
        const sock = getSock(fd)
        if (!sock)
            return Promise.resolve(-11)
        if (port <= 0 || port > 0xffff)
            return Promise.resolve(-3)
        // Simulator UDP loopback/broadcast channel over Runtime.postMessage
        sock.write = async (buf: RefBuffer) => {
            if (sock._err === -20)
                return -11
            Runtime.postMessage({
                type: "wifiudp",
                broadcast: true,
                host,
                port,
                data: buf.data
            } as any)
            return buf.data.length
        }
        board().addMessageListener((msg: SimulatorMessage) => {
            if (sock._err === -20)
                return
            const u = msg as any
            if (u && u.type === "wifiudp" && u.port === port && u.data) {
                sock._queue(u.data)
            }
        })
        return Promise.resolve(1)
    }

    export async function socketWrite(fd: int32, data: RefBuffer): Promise<int32> {
        const sock = getSock(fd)
        if (!sock)
            return -11
        return sock.write(data)
    }

    export async function socketRead(fd: int32, size: int32): Promise<number | RefBuffer> {
        const sock = getSock(fd)
        if (!sock)
            return -11
        for (; ;) {
            const buf = sock.read(size)
            if (buf)
                return buf
            await sock.waitRead()
        }
    }

    export function socketBytesAvailable(fd: int32): int32 {
        const sock = getSock(fd)
        if (!sock)
            return -11
        return sock.bytesAvail
    }

    export function socketClose(fd: int32): int32 {
        const sock = getSock(fd)
        if (!sock)
            return -11
        sock._err = -20
        sock.close()
        getState().sockets[fd] = null
        return 0
    }

    export function eventID(): int32 {
        return WIFI_ID
    }

    export function scanStart(): void {
        _raiseEvent(WifiEvent.ScanDone)
    }

    let apEnabled = false
    let apClients = 0
    let loginServerEnabled = false

    export function startLoginServer(): void {
        loginServerEnabled = true
        _raiseEvent(WifiEvent.LoginServerStarted)
    }

    export function isLoginServerEnabled(): boolean {
        return loginServerEnabled
    }

    export function scanResults(): RefBuffer {
        const AP_ENTRY_SIZE = 48
        const IEEE_802_11AX = 0x2000
        const entry = new Uint8Array(AP_ENTRY_SIZE)
        const view = new DataView(entry.buffer)
        view.setUint32(0, IEEE_802_11AX, true) // flags
        view.setInt8(8, -40)                   // rssi (dBm)
        view.setUint8(9, 6)                    // channel
        entry.set(U.stringToUint8Array("WiFi"), 16)
        return new RefBuffer(entry)
    }

    export function connect(ssid: string, pass: string): int32 {
        _raiseEvent(WifiEvent.GotIP)
        return 0
    }
    export function disconnect(): int32 {
        return 0
    }
    export function isConnected(): boolean { return true }
    export function ipInfo(): RefBuffer { return new RefBuffer(new Uint8Array(4 * 3)) }
    export function rssi(): number { return -24 }

    export function startAP(ssid: string, password: string, channel: int32, maxConnections: int32): int32 {
        if (!ssid || ssid.length > 32)
            return -1
        if (password && password.length > 0 && (password.length < 8 || password.length > 63))
            return -2
        apEnabled = true
        _raiseEvent(WifiEvent.APStarted)
        return 0
    }

    export function stopAP(): void {
        if (!apEnabled)
            return
        apEnabled = false
        apClients = 0
        _raiseEvent(WifiEvent.APStopped)
    }

    export function isAPEnabled(): boolean {
        return apEnabled
    }

    export function apIpInfo(): RefBuffer {
        const b = new Uint8Array(4 * 3)
        if (apEnabled) {
            // 192.168.4.1 / 255.255.255.0 / 192.168.4.1
            b.set([192, 168, 4, 1, 255, 255, 255, 0, 192, 168, 4, 1], 0)
        }
        return new RefBuffer(b)
    }

    export function apStationCount(): int32 {
        return apClients
    }

    const DASH_PANEL_ID = "sim-web-dashboard";
    const DASH_STYLE_ID = "sim-web-dashboard-style";
    const DASH_SWATCHES = ["#ff2424", "#ffd9a0", "#ffb300", "#22c55e", "#06b6d4", "#3b82f6", "#a855f7", "#000000"];

    function dashHex(n: number): string {
        return "#" + ((n >>> 0) & 0xffffff).toString(16).padStart(6, "0");
    }

    function dashParseColor(h: string): number {
        return parseInt(h.slice(1), 16) & 0xffffff;
    }

    function dashParseDropdown(raw: string): { labels: string[]; values: string[] } {
        const labels: string[] = [];
        const values: string[] = [];
        const parts = (raw || "").split(",");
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

    function dashEnsureStyle(): void {
        if (typeof document === "undefined" || document.getElementById(DASH_STYLE_ID))
            return;
        const st = document.createElement("style");
        st.id = DASH_STYLE_ID;
        st.textContent = `
#${DASH_PANEL_ID}{flex:0 0 auto;max-height:48%;overflow-y:auto;background:#101521;color:#f1f5f9;border-top:2px solid #14b8a6;padding:8px 10px;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;font-size:12px;box-sizing:border-box}
#${DASH_PANEL_ID} *{box-sizing:border-box}
#${DASH_PANEL_ID} .swd-hdr{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:6px;cursor:pointer;user-select:none}
#${DASH_PANEL_ID} .swd-title{font-weight:700;font-size:12px;color:#e2e8f0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#${DASH_PANEL_ID} .swd-tog{background:#1b2234;color:#94a3b8;border:1px solid #2d3752;border-radius:6px;padding:1px 7px;font-size:11px;cursor:pointer}
#${DASH_PANEL_ID} .swd-grid{display:flex;flex-direction:column;gap:6px}
#${DASH_PANEL_ID} .swd-card{background:#1b2234;border:1px solid #2d3752;border-radius:8px;padding:7px 9px}
#${DASH_PANEL_ID} .swd-row{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:5px}
#${DASH_PANEL_ID} .swd-lbl{font-weight:600;font-size:11.5px;color:#f1f5f9}
#${DASH_PANEL_ID} .swd-val{font-family:ui-monospace,monospace;font-size:10.5px;background:#0f1420;padding:1px 6px;border-radius:999px;border:1px solid #2d3752;color:#cbd5e1}
#${DASH_PANEL_ID} input[type=range]{width:100%;height:20px;accent-color:#14b8a6;cursor:pointer;margin:0}
#${DASH_PANEL_ID} .swd-cwrap{display:flex;align-items:center;gap:6px}
#${DASH_PANEL_ID} input[type=color]{width:30px;height:24px;border:0;background:none;padding:0;cursor:pointer;border-radius:4px}
#${DASH_PANEL_ID} .swd-sws{display:flex;flex-wrap:wrap;gap:4px;flex:1}
#${DASH_PANEL_ID} .swd-sw{width:16px;height:16px;border-radius:50%;border:1px solid rgba(255,255,255,.3);cursor:pointer;padding:0}
#${DASH_PANEL_ID} .swd-btn{width:100%;min-height:28px;border:0;border-radius:7px;background:#14b8a6;color:#042f2e;font-weight:700;font-size:12px;cursor:pointer}
#${DASH_PANEL_ID} .swd-btn:active{opacity:.85}
#${DASH_PANEL_ID} .swd-sel{width:100%;min-height:28px;border-radius:7px;border:1px solid #2d3752;background:#0f1420;color:#f1f5f9;padding:3px 7px;font-size:11.5px;font-weight:600;cursor:pointer}
#${DASH_PANEL_ID} .swd-st{display:flex;align-items:center;justify-content:space-between;gap:8px}
#${DASH_PANEL_ID} .swd-mic-bars{display:grid;grid-template-columns:repeat(6,1fr);gap:4px;margin-top:6px;align-items:end;height:44px}
#${DASH_PANEL_ID} .swd-mic-col{display:flex;flex-direction:column;align-items:center;height:100%;gap:2px}
#${DASH_PANEL_ID} .swd-mic-track{flex:1;width:100%;background:#0f1420;border:1px solid #2d3752;border-radius:4px;display:flex;align-items:flex-end;overflow:hidden}
#${DASH_PANEL_ID} .swd-mic-fill{width:100%;height:0%;background:linear-gradient(to top,#14b8a6,#22c55e 65%,#f59e0b 90%,#ef4444);transition:height .05s linear}
#${DASH_PANEL_ID} .swd-mic-lbl{font-size:9px;color:#94a3b8;white-space:nowrap}
#${DASH_PANEL_ID} .swd-mic-btn.on{background:#ef4444;color:#fff}
#${DASH_PANEL_ID} .swd-mic-note{margin-top:4px;font-size:10px;color:#fca5a5}
#${DASH_PANEL_ID} .swd-empty{text-align:center;color:#94a3b8;padding:10px;border:1px dashed #2d3752;border-radius:8px;font-size:11px}
`;
        document.head.appendChild(st);
    }

    function dashPushEvent(state: WifiSocketState, id: number, val: number): void {
        state.dashEvents.push([id | 0, val | 0]);
        _raiseEvent(WifiEvent.DashboardUpdated);
    }

    const DASH_MIC_LABELS = ["Vol", "Sub", "Bass", "Mid", "Pres", "Bril"];
    const DASH_MIC_RANGES: [number, number][] = [[20, 60], [60, 250], [250, 2000], [2000, 6000], [6000, 20000]];

    function dashMicStop(state: WifiSocketState, id: number): void {
        const m = state.dashMics[id];
        if (!m) return;
        if (m.timer) clearInterval(m.timer);
        if (m.stream) {
            const tracks = m.stream.getTracks();
            for (let i = 0; i < tracks.length; i++) tracks[i].stop();
        }
        if (m.ctx && m.ctx.close) {
            try { m.ctx.close(); } catch { }
        }
        delete state.dashMics[id];
        if (typeof document !== "undefined") {
            const btn = document.getElementById("swd-mb-" + id);
            if (btn) {
                btn.className = "swd-btn swd-mic-btn";
                btn.textContent = "Enable Microphone";
            }
            const st = document.getElementById("swd-v-" + id);
            if (st) st.textContent = "Off";
            for (let i = 0; i < 6; i++) {
                const f = document.getElementById("swd-mf-" + id + "-" + i);
                if (f) f.style.height = "0%";
            }
        }
    }

    function dashMicStopAll(state: WifiSocketState, keep?: { [id: number]: boolean }): void {
        const keys = Object.keys(state.dashMics);
        for (let i = 0; i < keys.length; i++) {
            const id = parseInt(keys[i], 10);
            if (!keep || !keep[id]) dashMicStop(state, id);
        }
    }

    async function dashMicToggle(state: WifiSocketState, id: number): Promise<void> {
        if (state.dashMics[id]) {
            dashMicStop(state, id);
            return;
        }
        const note = typeof document !== "undefined" ? document.getElementById("swd-mn-" + id) : null;
        if (note) note.textContent = "";
        const nav = (typeof navigator !== "undefined" ? navigator : null) as any;
        if (!nav || !nav.mediaDevices || !nav.mediaDevices.getUserMedia) {
            if (note) note.textContent = "Microphone API unavailable (requires HTTPS or localhost).";
            return;
        }
        try {
            const stream: MediaStream = await nav.mediaDevices.getUserMedia({ audio: true });
            const w = window as any;
            const AC = w.AudioContext || w.webkitAudioContext;
            const ctx: AudioContext = new AC();
            if (ctx.state === "suspended") await ctx.resume();
            const src = ctx.createMediaStreamSource(stream);
            const an = ctx.createAnalyser();
            an.fftSize = 2048;
            an.smoothingTimeConstant = 0.6;
            src.connect(an);
            const td = new Uint8Array(an.fftSize);
            const fd = new Uint8Array(an.frequencyBinCount);
            const btn = document.getElementById("swd-mb-" + id);
            if (btn) {
                btn.className = "swd-btn swd-mic-btn on";
                btn.textContent = "Stop Microphone";
            }
            const st = document.getElementById("swd-v-" + id);
            if (st) st.textContent = "Live";
            const timer = setInterval(() => {
                an.getByteTimeDomainData(td);
                let sq = 0;
                for (let i = 0; i < td.length; i++) {
                    const x = (td[i] - 128) / 128;
                    sq += x * x;
                }
                const vol = Math.min(255, Math.round(Math.sqrt(sq / td.length) * 510));
                an.getByteFrequencyData(fd);
                const binHz = ctx.sampleRate / an.fftSize;
                const vals = [vol];
                for (let b = 0; b < 5; b++) {
                    const lo = Math.max(1, Math.floor(DASH_MIC_RANGES[b][0] / binHz));
                    const hi = Math.min(fd.length - 1, Math.ceil(DASH_MIC_RANGES[b][1] / binHz));
                    let sum = 0;
                    let pk = 0;
                    let cnt = 0;
                    for (let i = lo; i <= hi; i++) {
                        const v = fd[i];
                        sum += v;
                        if (v > pk) pk = v;
                        cnt++;
                    }
                    const avg = cnt ? sum / cnt : 0;
                    vals.push(Math.min(255, Math.round(avg * 0.7 + pk * 0.3)));
                }
                for (let i = 0; i < 6; i++) {
                    const f = document.getElementById("swd-mf-" + id + "-" + i);
                    if (f) f.style.height = Math.round((vals[i] * 100) / 255) + "%";
                    dashPushEvent(state, id, (i << 8) | (vals[i] & 0xff));
                }
            }, 50);
            state.dashMics[id] = { stream, ctx, timer };
        } catch {
            if (note) note.textContent = "Microphone permission denied.";
        }
    }

    function dashSortedWidgets(state: WifiSocketState): SimDashboardWidget[] {
        return state.dashWidgets.slice().sort((a, b) => {
            if (a.order !== b.order) return a.order - b.order;
            return a.id - b.id;
        });
    }

    function dashRender(state: WifiSocketState): void {
        if (typeof document === "undefined" || !document.body)
            return;
        if (!state.dashActive) {
            dashMicStopAll(state);
            const existing = document.getElementById(DASH_PANEL_ID);
            if (existing) existing.remove();
            document.body.style.display = "";
            document.body.style.flexDirection = "";
            return;
        }

        dashEnsureStyle();
        document.body.style.display = "flex";
        document.body.style.flexDirection = "column";
        const firstEl = document.body.firstElementChild as HTMLElement | null;
        if (firstEl && firstEl.id !== DASH_PANEL_ID) {
            firstEl.style.flex = "1 1 0";
            firstEl.style.minHeight = "120px";
        }

        let panel = document.getElementById(DASH_PANEL_ID) as HTMLDivElement | null;
        if (!panel) {
            panel = document.createElement("div");
            panel.id = DASH_PANEL_ID;
            document.body.appendChild(panel);
            state.dashSig = "";
        }

        const sorted = dashSortedWidgets(state);
        const sig = JSON.stringify([
            state.dashTitle,
            state.dashCollapsed,
            sorted.map(w => [w.id, w.kind, w.label, w.minVal, w.maxVal, w.kind === 5 ? w.text : ""])
        ]);

        if (sig === state.dashSig) {
            dashSync(state, sorted);
            return;
        }
        const keepMics: { [id: number]: boolean } = {};
        for (let i = 0; i < sorted.length; i++) {
            if (sorted[i].kind === 6) keepMics[sorted[i].id] = true;
        }
        dashMicStopAll(state, keepMics);
        state.dashSig = sig;
        panel.innerHTML = "";

        const hdr = document.createElement("div");
        hdr.className = "swd-hdr";
        const titleEl = document.createElement("span");
        titleEl.className = "swd-title";
        titleEl.textContent = "🌐 " + (state.dashTitle || "MakeCode Control");
        const togBtn = document.createElement("button");
        togBtn.type = "button";
        togBtn.className = "swd-tog";
        togBtn.textContent = state.dashCollapsed ? "▲" : "▼";
        hdr.onclick = () => {
            state.dashCollapsed = !state.dashCollapsed;
            dashRender(state);
        };
        hdr.appendChild(titleEl);
        hdr.appendChild(togBtn);
        panel.appendChild(hdr);

        if (state.dashCollapsed)
            return;

        const grid = document.createElement("div");
        grid.className = "swd-grid";
        panel.appendChild(grid);

        if (!sorted.length) {
            const empty = document.createElement("div");
            empty.className = "swd-empty";
            empty.textContent = "No web controls added yet.";
            grid.appendChild(empty);
            return;
        }

        for (const w of sorted) {
            const card = document.createElement("div");
            card.className = "swd-card";
            card.dataset.id = String(w.id);

            if (w.kind === 1) {
                const hex = dashHex(w.value);
                const row = document.createElement("div");
                row.className = "swd-row";
                const lbl = document.createElement("span");
                lbl.className = "swd-lbl";
                lbl.textContent = w.label;
                const valEl = document.createElement("span");
                valEl.className = "swd-val";
                valEl.id = "swd-v-" + w.id;
                valEl.textContent = hex;
                row.appendChild(lbl);
                row.appendChild(valEl);
                card.appendChild(row);

                const cwrap = document.createElement("div");
                cwrap.className = "swd-cwrap";
                const inp = document.createElement("input");
                inp.type = "color";
                inp.id = "swd-i-" + w.id;
                inp.value = hex;
                const sws = document.createElement("div");
                sws.className = "swd-sws";

                const applyColor = (hv: string) => {
                    inp.value = hv;
                    valEl.textContent = hv;
                    const num = dashParseColor(hv);
                    w.value = num;
                    dashPushEvent(state, w.id, num);
                };
                inp.onfocus = () => { state.dashBusyId = w.id; };
                inp.onblur = () => { if (state.dashBusyId === w.id) state.dashBusyId = -1; };
                inp.oninput = () => { state.dashBusyId = w.id; applyColor(inp.value); };
                inp.onchange = () => { state.dashBusyId = -1; applyColor(inp.value); };

                for (const sc of DASH_SWATCHES) {
                    const sw = document.createElement("button");
                    sw.type = "button";
                    sw.className = "swd-sw";
                    sw.style.background = sc;
                    sw.onclick = () => applyColor(sc);
                    sws.appendChild(sw);
                }
                cwrap.appendChild(inp);
                cwrap.appendChild(sws);
                card.appendChild(cwrap);
            } else if (w.kind === 2) {
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = "swd-btn";
                btn.textContent = w.label;
                btn.onclick = () => dashPushEvent(state, w.id, 1);
                card.appendChild(btn);
            } else if (w.kind === 3) {
                const row = document.createElement("div");
                row.className = "swd-row";
                const lbl = document.createElement("span");
                lbl.className = "swd-lbl";
                lbl.textContent = w.label;
                const valEl = document.createElement("span");
                valEl.className = "swd-val";
                valEl.id = "swd-v-" + w.id;
                valEl.textContent = String(w.value);
                row.appendChild(lbl);
                row.appendChild(valEl);
                card.appendChild(row);

                const inp = document.createElement("input");
                inp.type = "range";
                inp.id = "swd-i-" + w.id;
                inp.min = String(w.minVal);
                inp.max = String(w.maxVal);
                inp.value = String(w.value);
                inp.onpointerdown = () => { state.dashBusyId = w.id; };
                inp.onpointerup = () => { if (state.dashBusyId === w.id) state.dashBusyId = -1; };
                inp.oninput = () => {
                    state.dashBusyId = w.id;
                    const v = parseInt(inp.value, 10) || 0;
                    w.value = v;
                    valEl.textContent = String(v);
                    dashPushEvent(state, w.id, v);
                };
                inp.onchange = () => {
                    state.dashBusyId = -1;
                    const v = parseInt(inp.value, 10) || 0;
                    w.value = v;
                    valEl.textContent = String(v);
                    dashPushEvent(state, w.id, v);
                };
                card.appendChild(inp);
            } else if (w.kind === 5) {
                const parsed = dashParseDropdown(w.text);
                const row = document.createElement("div");
                row.className = "swd-row";
                const lbl = document.createElement("span");
                lbl.className = "swd-lbl";
                lbl.textContent = w.label;
                const valEl = document.createElement("span");
                valEl.className = "swd-val";
                valEl.id = "swd-v-" + w.id;
                row.appendChild(lbl);
                row.appendChild(valEl);
                card.appendChild(row);

                const sel = document.createElement("select") as HTMLSelectElement & { _vals?: string[] };
                sel.className = "swd-sel";
                sel.id = "swd-i-" + w.id;
                sel._vals = parsed.values;
                for (let i = 0; i < parsed.labels.length; i++) {
                    const op = document.createElement("option");
                    op.value = String(i);
                    op.textContent = parsed.labels[i];
                    sel.appendChild(op);
                }
                const idx = parsed.values.length ? Math.max(0, Math.min(parsed.values.length - 1, w.value | 0)) : -1;
                sel.selectedIndex = idx;
                valEl.textContent = idx >= 0 ? (parsed.values[idx] || "") : "";
                sel.onfocus = () => { state.dashBusyId = w.id; };
                sel.onblur = () => { if (state.dashBusyId === w.id) state.dashBusyId = -1; };
                sel.onchange = () => {
                    state.dashBusyId = -1;
                    const i = sel.selectedIndex;
                    w.value = i;
                    valEl.textContent = parsed.values[i] || "";
                    dashPushEvent(state, w.id, i);
                };
                card.appendChild(sel);
            } else if (w.kind === 6) {
                const isOn = !!state.dashMics[w.id];
                const row = document.createElement("div");
                row.className = "swd-row";
                const lbl = document.createElement("span");
                lbl.className = "swd-lbl";
                lbl.textContent = w.label;
                const valEl = document.createElement("span");
                valEl.className = "swd-val";
                valEl.id = "swd-v-" + w.id;
                valEl.textContent = isOn ? "Live" : "Off";
                row.appendChild(lbl);
                row.appendChild(valEl);
                card.appendChild(row);

                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = "swd-btn swd-mic-btn" + (isOn ? " on" : "");
                btn.id = "swd-mb-" + w.id;
                btn.textContent = isOn ? "Stop Microphone" : "Enable Microphone";
                btn.onclick = () => { dashMicToggle(state, w.id); };
                card.appendChild(btn);

                const bars = document.createElement("div");
                bars.className = "swd-mic-bars";
                for (let i = 0; i < 6; i++) {
                    const col = document.createElement("div");
                    col.className = "swd-mic-col";
                    const tr = document.createElement("div");
                    tr.className = "swd-mic-track";
                    const fill = document.createElement("div");
                    fill.className = "swd-mic-fill";
                    fill.id = "swd-mf-" + w.id + "-" + i;
                    tr.appendChild(fill);
                    const bl = document.createElement("span");
                    bl.className = "swd-mic-lbl";
                    bl.textContent = DASH_MIC_LABELS[i];
                    col.appendChild(tr);
                    col.appendChild(bl);
                    bars.appendChild(col);
                }
                card.appendChild(bars);

                const note = document.createElement("div");
                note.className = "swd-mic-note";
                note.id = "swd-mn-" + w.id;
                card.appendChild(note);
            } else {
                const st = document.createElement("div");
                st.className = "swd-st";
                const lbl = document.createElement("span");
                lbl.className = "swd-lbl";
                lbl.textContent = w.label;
                const valEl = document.createElement("span");
                valEl.className = "swd-val";
                valEl.id = "swd-v-" + w.id;
                valEl.textContent = w.text || "";
                st.appendChild(lbl);
                st.appendChild(valEl);
                card.appendChild(st);
            }
            grid.appendChild(card);
        }
    }

    function dashSync(state: WifiSocketState, sorted: SimDashboardWidget[]): void {
        for (const w of sorted) {
            if (state.dashBusyId === w.id) continue;
            const vEl = document.getElementById("swd-v-" + w.id);
            const iEl = document.getElementById("swd-i-" + w.id) as (HTMLInputElement | (HTMLSelectElement & { _vals?: string[] }) | null);
            if (w.kind === 1) {
                const h = dashHex(w.value);
                if (vEl) vEl.textContent = h;
                if (iEl) (iEl as HTMLInputElement).value = h;
            } else if (w.kind === 3) {
                if (vEl) vEl.textContent = String(w.value);
                if (iEl) (iEl as HTMLInputElement).value = String(w.value);
            } else if (w.kind === 5) {
                const sel = iEl as (HTMLSelectElement & { _vals?: string[] }) | null;
                if (sel) {
                    sel.selectedIndex = w.value;
                    if (vEl && sel._vals) vEl.textContent = sel._vals[w.value] || "";
                }
            } else if (w.kind === 4) {
                if (vEl) vEl.textContent = w.text || "";
            }
        }
    }

    export function dashboardStart(title: string, captivePortal: boolean): void {
        const state = getState();
        state.dashTitle = title || "MakeCode Control";
        state.dashActive = true;
        dashRender(state);
    }

    export function dashboardStop(): void {
        const state = getState();
        state.dashActive = false;
        dashRender(state);
    }

    export function dashboardClear(): void {
        const state = getState();
        dashMicStopAll(state);
        state.dashWidgets = [];
        state.dashEvents = [];
        state.dashSig = "";
        if (state.dashActive)
            dashRender(state);
    }

    export function dashboardUpsertWidget(id: int32, kind: int32, label: string, minVal: int32, maxVal: int32, value: int32, text: string, order: int32): void {
        const state = getState();
        let target: SimDashboardWidget = null;
        for (let i = 0; i < state.dashWidgets.length; i++) {
            if (state.dashWidgets[i].id === id) {
                target = state.dashWidgets[i];
                break;
            }
        }
        if (!target) {
            target = {
                id,
                kind,
                label: label || "",
                minVal,
                maxVal,
                value,
                text: text || "",
                order
            };
            state.dashWidgets.push(target);
        } else {
            target.kind = kind;
            target.label = label || "";
            target.minVal = minVal;
            target.maxVal = maxVal;
            target.value = value;
            target.text = text || "";
            target.order = order;
        }
        if (state.dashActive)
            dashRender(state);
    }

    export function dashboardNextEvent(): RefBuffer {
        const state = getState();
        if (!state.dashEvents.length)
            return new RefBuffer(new Uint8Array(0));
        const ev = state.dashEvents.shift();
        const arr = new Int32Array(2);
        arr[0] = ev[0];
        arr[1] = ev[1];
        return new RefBuffer(new Uint8Array(arr.buffer));
    }

    declare const enum WifiEvent {
        ScanDone = 1,
        GotIP = 2,
        Disconnected = 3,
        AccessPointCredentialsAvailable = 4,
        LoginServerStarted = 5,
        APStarted = 6,
        APStopped = 7,
        APStationConnected = 8,
        APStationDisconnected = 9,
        DashboardUpdated = 10,
    }


    export function _raiseEvent(id: number) {
        pxsim.control.raiseEvent(_wifi.eventID(), id, undefined)
    }
}

namespace pxsim.crypto {
    export function _sha256(bufs: RefCollection): Promise<RefBuffer> {
        let len = 0
        const buffers = bufs.toArray().filter(e => e instanceof RefBuffer).map((b: RefBuffer) => {
            len += b.data.length
            return b.data
        })
        const concat = new Uint8Array(len)
        len = 0
        for (const b of buffers) {
            concat.set(b, len)
            len += b.length
        }
        const r = window?.crypto?.subtle?.digest("SHA-256", concat)
        if (r)
            return r.then(buf => new RefBuffer(new Uint8Array(buf)))
        else
            return Promise.resolve(undefined)
    }
}