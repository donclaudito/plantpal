import React from 'react';
import { Trash2, Check, Sun, Moon } from 'lucide-react';
import { corDoPlantao } from '@/lib/corDoPlantao';
import { chaveDoTipoPlantao } from '@/lib/tipoPlantao';
import { normalizarNome } from '@/lib/shiftFilters';

export function ordenarPlantoes(shifts = []) {
  return [...shifts].sort((a, b) => {
    const aDiurno = chaveDoTipoPlantao(a.shift_type) === 'DIURNO';
    const bDiurno = chaveDoTipoPlantao(b.shift_type) === 'DIURNO';
    return bDiurno - aDiurno;
  });
}

// Sol para os plantões de dia e meia-lua para os da noite.
const iconeDoTurno = (shift) => {
  const chave = chaveDoTipoPlantao(shift?.shift_type);
  if (chave === 'DIURNO') return { Icone: Sun, cor: 'text-amber-600 dark:text-amber-300' };
  if (chave === 'NOTURNO') return { Icone: Moon, cor: 'text-indigo-700 dark:text-indigo-300' };
  return null;
};

export function resumoPlantao(shift) {
  const periodo = shift.period === 'consultas' ? 'Consultas' : shift.period || '12h';
  // O mesmo turno de 6h aparece com o mesmo nome, mesmo quando a escala escreve
  // só "6H" (Diurno) numa aba e "6H MANHÃ" noutra.
  if (String(shift.period || '').trim().toLowerCase() === '6h' && chaveDoTipoPlantao(shift.shift_type) === 'DIURNO') {
    const tarde = normalizarNome(shift.shift_type).includes('TARDE');
    return `${tarde ? '6H TARDE' : '6H MANHÃ'} • 6h`;
  }
  return `${shift.shift_type || 'Plantão'} • ${periodo}`;
}

export default function CalendarShiftCard({
  shift,
  isSelected = false,
  isDragging = false,
  isViewer = false,
  dragProps = {},
  onClick,
  onDelete,
  compact = false,
}) {
  const isPaid = shift.status === 'Pago';
  const color = corDoPlantao(shift);
  const turno = iconeDoTurno(shift);
  const IconeTurno = turno?.Icone;

  return (
    <div
      {...dragProps}
      title={`${shift.doctor_name || ''} • ${shift.hospital || ''} • ${resumoPlantao(shift)}`}
      onClick={(e) => {
        e.stopPropagation();
        if (!isDragging && onClick) onClick(shift);
      }}
      className={`group relative rounded-xl transition-all hover:shadow-lg ${compact ? 'p-2 text-xs' : 'p-3'} ${
        !isViewer ? 'cursor-move' : onClick ? 'cursor-pointer' : 'cursor-default'
      } ${isDragging ? 'opacity-50 scale-95' : ''} ${color.bg} border ${color.border} ${
        isSelected ? 'ring-2 ring-blue-600 dark:ring-blue-400' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-1">
        <div className="font-black text-slate-800 dark:text-slate-200 truncate uppercase tracking-wide text-[10px]">
          {shift.doctor_name}
        </div>
        {IconeTurno && (
          <IconeTurno size={11} strokeWidth={2.5} className={`flex-shrink-0 ${turno.cor}`} />
        )}
      </div>
      <div className={`text-slate-600 dark:text-slate-400 truncate mt-0.5 ${compact ? 'text-[9px]' : 'text-[11px]'}`}>
        {shift.hospital}
      </div>
      <div className="flex items-center justify-between gap-1 mt-1">
        <span className={`font-bold text-slate-500 dark:text-slate-400 truncate ${compact ? 'text-[9px]' : 'text-[10px]'}`}>
          {resumoPlantao(shift)}
        </span>
        {isPaid && <Check size={10} className="text-green-600 dark:text-green-400 flex-shrink-0" />}
      </div>

      {!isViewer && onDelete && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            onDelete(shift.id, shift.doctor_name);
          }}
          className={`absolute -top-1 -right-1 w-5 h-5 bg-red-600 dark:bg-red-500 text-white rounded-full transition-opacity flex items-center justify-center shadow-lg ${
            compact ? 'opacity-100 sm:opacity-0 sm:group-hover:opacity-100' : 'opacity-100'
          }`}
        >
          <Trash2 size={10} />
        </button>
      )}
    </div>
  );
}