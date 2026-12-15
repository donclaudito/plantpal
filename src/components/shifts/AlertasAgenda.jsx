import React, { useState } from 'react';
import { Bell, X } from 'lucide-react';
import { dataHoje, formatarDataCurta } from '@/lib/shiftConflicts';
import { normalizarNome } from '@/lib/shiftFilters';

export default function AlertasAgenda({ shifts = [], cirurgiasHoje = [], medico = 'TODOS' }) {
  const [fechado, setFechado] = useState(false);
  const hoje = dataHoje();
  const doMedico = (registo) =>
    !medico || medico === 'TODOS' || normalizarNome(registo.doctor_name) === normalizarNome(medico);
  const plantoesHoje = shifts.filter(shift => shift.date === hoje && shift.status !== 'Cancelado' && doMedico(shift));
  const cirurgiasDoMedico = cirurgiasHoje.filter(doMedico);

  const total = plantoesHoje.length + cirurgiasDoMedico.length;
  if (fechado || total === 0) return null;

  return (
    <div className="bg-white dark:bg-slate-800 rounded-3xl border-2 border-amber-300 dark:border-amber-600 shadow-lg p-5 space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="relative w-10 h-10 rounded-full bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center">
            <Bell className="text-amber-700 dark:text-amber-400" size={20} />
            <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-amber-600 text-white text-[11px] font-black flex items-center justify-center">
              {total}
            </span>
          </div>
          <div>
            <h3 className="text-sm font-black uppercase tracking-widest text-slate-800 dark:text-white">Avisos da agenda</h3>
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
              Hoje, {formatarDataCurta(hoje)} • {plantoesHoje.length} plantão(ões) • {cirurgiasDoMedico.length} cirurgia(s)
            </p>
          </div>
        </div>
        <button
          onClick={() => setFechado(true)}
          className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-400"
          aria-label="Fechar avisos"
        >
          <X size={18} />
        </button>
      </div>

      {(plantoesHoje.length > 0 || cirurgiasDoMedico.length > 0) && (
        <div className="space-y-2">
          <p className="text-[11px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">Agendado para hoje</p>
          <div className="flex flex-wrap gap-2">
            {plantoesHoje.map(shift => (
              <span key={shift.id} className="px-3 py-1.5 rounded-xl bg-blue-100 dark:bg-blue-900/30 text-blue-800 dark:text-blue-200 text-xs font-bold">
                Plantão • {shift.doctor_name} • {shift.hospital} • {shift.shift_type}
              </span>
            ))}
            {cirurgiasDoMedico.map(cirurgia => (
              <span key={cirurgia.id} className="px-3 py-1.5 rounded-xl bg-rose-100 dark:bg-rose-900/30 text-rose-800 dark:text-rose-200 text-xs font-bold">
                Cirurgia • {cirurgia.hospital_name}{cirurgia.paciente ? ` • ${cirurgia.paciente}` : ''}
              </span>
            ))}
          </div>
        </div>
      )}

    </div>
  );
}