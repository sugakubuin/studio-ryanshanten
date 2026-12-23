/** 仕様 8.2: ceil(点数 × 10 / BB) / 10 を小数第1位まで表示 */
export function bbText(chips: number, bb: number): string {
  if (bb <= 0) return '0.0BB';
  return `${(Math.ceil((chips * 10) / bb - 1e-9) / 10).toFixed(1)}BB`;
}

export function chipText(chips: number): string {
  return chips.toLocaleString('en-US');
}
