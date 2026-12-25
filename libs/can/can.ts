namespace can {
    /**
     * Send a short ASCII string over CAN.
     */
    //% block="can send id $id text $text"
    //% weight=75
    export function sendText(id: number, text: string): boolean {
        return send(id, Buffer.fromUTF8(text), false, false);
    }
}
