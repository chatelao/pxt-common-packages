# nRF52 Analog Frontend (`analog-frontend---nrf52`)

Hardware `COMP` (`0x40013000`) backend for the generic `analog-frontend` package on Nordic nRF52840/nRF52833/nRF52832 boards.

- **OpAmp:** Not present on nRF52 (`getAnalogOpAmp()` returns `nullptr`).
- **Comparator:** `COMP` with `AIN0` (`P0.02` / `D0`), `AIN1` (`P0.03` / `D1`), external reference `AIN2` (`P0.04`), internal 1.2 V bandgap reference, internal 64-step `VDD` resistor-ladder threshold (`0`–`3300 mV`), 50 mV hysteresis, and `COMP_LPCOMP_IRQn` edge interrupts installed dynamically via `NVIC_SetVector`.
