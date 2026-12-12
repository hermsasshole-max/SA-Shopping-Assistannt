import { useMemo } from 'react';
import type { BarcodeFormat } from '../types';
import { generateBarcodeBits } from '../utils/barcodeGenerator';

interface BarcodeSvgProps {
  cardNumber: string;
  format: BarcodeFormat;
  height?: number;
  className?: string;
}

export function BarcodeSvg({
  cardNumber,
  format,
  height = 84,
  className = '',
}: BarcodeSvgProps) {
  const { bits, formatUsed, displayValue } = useMemo(
    () => generateBarcodeBits(cardNumber, format),
    [cardNumber, format]
  );

  const quietZone = 10;
  const totalWidth = bits.length + quietZone * 2;

  // Group consecutive '1' bits into single rect widths for ultra-crisp rendering
  const bars = useMemo(() => {
    const rects: Array<{ x: number; w: number }> = [];
    let i = 0;
    while (i < bits.length) {
      if (bits[i] === '1') {
        let j = i;
        while (j < bits.length && bits[j] === '1') {
          j++;
        }
        rects.push({ x: quietZone + i, w: j - i });
        i = j;
      } else {
        i++;
      }
    }
    return rects;
  }, [bits]);

  return (
    <div className={`bg-white rounded-xl p-3 text-slate-950 select-all ${className}`}>
      <svg
        viewBox={`0 0 ${totalWidth} ${height}`}
        className="w-full h-auto block"
        shapeRendering="crispEdges"
        role="img"
        aria-label={`${formatUsed} barcode for ${displayValue}`}
      >
        <rect x="0" y="0" width={totalWidth} height={height} fill="#FFFFFF" />
        {bars.map((bar, idx) => (
          <rect
            key={idx}
            x={bar.x}
            y={4}
            width={bar.w}
            height={height - 8}
            fill="#020617"
          />
        ))}
      </svg>
      <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono-num text-slate-700 px-1">
        <span>{displayValue}</span>
        <span>{formatUsed}</span>
      </div>
    </div>
  );
}
