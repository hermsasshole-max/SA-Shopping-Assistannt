import type { BarcodeFormat } from '../types';

// EAN-13 digit encoding tables
const EAN_L = [
  '0001101',
  '0011001',
  '0010011',
  '0111101',
  '0100011',
  '0110001',
  '0101111',
  '0111011',
  '0110111',
  '0001011',
];

const EAN_G = [
  '0100111',
  '0110011',
  '0011011',
  '0100001',
  '0011101',
  '0111001',
  '0000101',
  '0010001',
  '0001001',
  '0010111',
];

const EAN_R = [
  '1110010',
  '1100110',
  '1101100',
  '1000010',
  '1011100',
  '1001110',
  '1010000',
  '1000100',
  '1001000',
  '1110100',
];

const EAN_FIRST_PARITY = [
  'LLLLLL',
  'LLGLGG',
  'LLGGLG',
  'LLGGGL',
  'LGLLGG',
  'LGGLLG',
  'LGGGLL',
  'LGLGLG',
  'LGLGGL',
  'LGGLGL',
];

// Code 128B patterns (indices 0..106)
const CODE128_PATTERNS = [
  '11011001100', '11001101100', '11001100110', '10010011000', '10010001100',
  '10001001100', '10011001000', '10011000100', '10001100100', '11001001000',
  '11001000100', '11000100100', '10110011100', '10011011100', '10011001110',
  '10111001100', '10011101100', '10011100110', '11001110010', '11001011100',
  '11001001110', '11011100100', '11001110100', '11101101110', '11101001100',
  '11100101100', '11100100110', '11101100100', '11100110100', '11100110010',
  '11011011000', '11011000110', '11000110110', '10100011000', '10001011000',
  '10001000110', '10110001000', '10001101000', '10001100010', '11010001000',
  '11000101000', '11000100010', '10110111000', '10110001110', '10001101110',
  '10111011000', '10111000110', '10001110110', '11101110110', '11010001110',
  '11000101110', '11011101000', '11011100010', '11011101110', '11101011000',
  '11101000110', '11100010110', '11101101000', '11101100010', '11100011010',
  '11101111010', '11001000010', '11110001010', '10100110000', '10100001100',
  '10010110000', '10010000110', '10000101100', '10000100110', '10110010000',
  '10110000100', '10011010000', '10011000010', '10000110100', '10000110010',
  '11000010010', '11001010000', '11110111010', '11000010100', '10001111010',
  '10100111100', '10010111100', '10010011110', '10111100100', '10011110100',
  '10011110010', '11110100100', '11110010100', '11110010010', '11011011110',
  '11011110110', '11110110110', '10101111000', '10100011110', '10001011110',
  '10111101000', '10111100010', '11110101000', '11110100010', '10111011110',
  '10111101110', '11101011110', '11110101110', '11010000100', '11010010000',
  '11010011100', '1100011101011',
];

function computeEan13CheckDigit(digits12: string): number {
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const val = Number(digits12[i]);
    sum += i % 2 === 0 ? val : val * 3;
  }
  return (10 - (sum % 10)) % 10;
}

export function encodeEan13(rawInput: string): { bits: string; normalized: string } | null {
  const digits = rawInput.replace(/\D/g, '');
  if (digits.length < 12 || digits.length > 13) {
    return null;
  }
  const base12 = digits.slice(0, 12);
  const check = digits.length === 13 ? Number(digits[12]) : computeEan13CheckDigit(base12);
  const full13 = `${base12}${check}`;
  const firstDigit = Number(full13[0]);
  const parityPattern = EAN_FIRST_PARITY[firstDigit];

  let bits = '101'; // Left guard
  for (let i = 1; i <= 6; i++) {
    const d = Number(full13[i]);
    bits += parityPattern[i - 1] === 'L' ? EAN_L[d] : EAN_G[d];
  }
  bits += '01010'; // Center guard
  for (let i = 7; i <= 12; i++) {
    const d = Number(full13[i]);
    bits += EAN_R[d];
  }
  bits += '101'; // Right guard
  return { bits, normalized: full13 };
}

export function encodeCode128B(rawInput: string): { bits: string; normalized: string } {
  const sanitized = rawInput.trim().replace(/[^\x20-\x7E]/g, '') || '00000000';
  const startCode = 104; // Start Code B
  let checksum = startCode;
  let bits = CODE128_PATTERNS[startCode];

  for (let i = 0; i < sanitized.length; i++) {
    const code = sanitized.charCodeAt(i) - 32;
    const clamped = Math.max(0, Math.min(95, code));
    checksum += clamped * (i + 1);
    bits += CODE128_PATTERNS[clamped];
  }

  const checkSymbol = checksum % 103;
  bits += CODE128_PATTERNS[checkSymbol];
  bits += CODE128_PATTERNS[106]; // Stop pattern

  return { bits, normalized: sanitized };
}

export interface BarcodeBars {
  bits: string;
  formatUsed: BarcodeFormat;
  displayValue: string;
}

export function generateBarcodeBits(
  cardNumber: string,
  preferredFormat: BarcodeFormat
): BarcodeBars {
  if (preferredFormat === 'EAN13') {
    const ean = encodeEan13(cardNumber);
    if (ean) {
      return {
        bits: ean.bits,
        formatUsed: 'EAN13',
        displayValue: ean.normalized,
      };
    }
  }
  const c128 = encodeCode128B(cardNumber);
  return {
    bits: c128.bits,
    formatUsed: 'CODE128',
    displayValue: c128.normalized,
  };
}
