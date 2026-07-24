'use client';

import { useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';

// Pointer-events canvas signature pad. Emits a PNG data URL after each stroke,
// null after clear. The PNG travels through the Server Action — the browser
// never talks to object storage directly.
export function SignaturePad({ onChange }: { onChange: (dataUrl: string | null) => void }) {
  const t = useTranslations('checkin');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const hasInk = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const scale = window.devicePixelRatio || 1;
    canvas.width = canvas.offsetWidth * scale;
    canvas.height = canvas.offsetHeight * scale;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.scale(scale, scale);
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#111';
    }
  }, []);

  function pos(e: React.PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  return (
    <div className="flex flex-col gap-2">
      <canvas
        ref={canvasRef}
        data-testid="signature-pad"
        className="h-36 w-full touch-none rounded-xl border border-dashed border-neutral-300 bg-[#fdfdfb] shadow-inner"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drawing.current = true;
          const ctx = e.currentTarget.getContext('2d');
          const { x, y } = pos(e);
          ctx?.beginPath();
          ctx?.moveTo(x, y);
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return;
          const ctx = e.currentTarget.getContext('2d');
          const { x, y } = pos(e);
          ctx?.lineTo(x, y);
          ctx?.stroke();
          hasInk.current = true;
        }}
        onPointerUp={(e) => {
          drawing.current = false;
          if (hasInk.current) onChange(e.currentTarget.toDataURL('image/png'));
        }}
      />
      <button
        type="button"
        className="self-start rounded-lg px-2.5 py-1.5 text-xs font-semibold text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-900"
        onClick={() => {
          const canvas = canvasRef.current;
          const ctx = canvas?.getContext('2d');
          if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
          hasInk.current = false;
          onChange(null);
        }}
      >
        {t('clearSignature')}
      </button>
    </div>
  );
}
