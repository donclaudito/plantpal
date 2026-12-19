import React from 'react';
import { formatarHoras } from '@/lib/shiftHours';

export default function QuantidadePlantoes({ quantidade = 0, seis = 0, doze = 0 }) {
  return (
    <div>
      <strong className="text-base text-foreground">{formatarHoras(quantidade)} de 12h</strong>
      {(seis > 0 || doze > 0) && (
        <div className="mt-1 whitespace-nowrap text-xs font-normal text-muted-foreground">
          {seis} de 6h + {doze} de 12h
        </div>
      )}
    </div>
  );
}