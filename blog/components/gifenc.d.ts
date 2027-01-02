declare module "gifenc" {
  type Palette = number[][];
  export function quantize(data: Uint8ClampedArray, colors: number, options: { format: "rgb444" }): Palette;
  export function applyPalette(data: Uint8ClampedArray, palette: Palette, format: "rgb444"): Uint8Array;
  export function GIFEncoder(): {
    writeFrame(indices: Uint8Array, width: number, height: number, options: { palette: Palette; delay: number; repeat: number }): void;
    finish(): void;
    bytesView(): Uint8Array<ArrayBuffer>;
  };
}
