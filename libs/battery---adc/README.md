# Generic ADC Battery Monitor (`battery---adc`)

Reusable, pure-TypeScript implementation of the `battery` namespace (`voltageMv()`, `percent()`, `isLow()`) for any MakeCode board with an ADC resistor divider.

Boards configure it once from their `init.ts`:

```ts
// XIAO RP2350: GP29 (ADC3), GP19 active-high enable, 2:1 divider
battery.configure(pins.ADC_BAT, pins.ADC_BAT_EN, false, 2, 1, 3300, 1023, false);

// XIAO nRF52840: P0.31 (AIN7), P0.14 active-low enable (kept LOW for safety), 1M/510k divider
battery.configure(pins.BAT_ADC, pins.BAT_ENABLE, true, 1510, 510, 3300, 1023, true);
```
