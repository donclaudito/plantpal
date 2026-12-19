import React from 'react';
import { formatarHoras } from '@/lib/shiftHours';
import useContagemAgenda from '@/components/shifts/useContagemAgenda';

export default function ResumoContagemAgenda({ user, filters }) {
  const { data, isPending, error, refetch } = useContagemAgenda(user, filters);
  if (isPending) return <p className="mt-1 text-xs text-muted-foreground" role="status">Calculando plantões...</p>;
  if (error) return (
    <div className="mt-1 text-xs text-destructive" role="alert">
      Não foi possível calcular os plantões. <button type="button" className="underline" onClick={() => refetch()}>Tentar novamente</button>
    </div>
  );
  const { counts, hours, equivalent, durations } = data;
  return (
    <>
      <span className="mt-1 px-3 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 text-xs font-black uppercase tracking-widest">
        {counts.plantoes} {counts.plantoes === 1 ? 'plantão' : 'plantões'}
        <span className="ml-1 font-bold normal-case tracking-normal text-blue-600/80 dark:text-blue-300/80">({formatarHoras(hours)}h de plantão)</span>
        {counts.consultas > 0 && ` · ${counts.consultas} consultas`}
        {counts.ambulatorios > 0 && ` · ${counts.ambulatorios} ambulatórios`}
        {counts.cirurgias > 0 && ` · ${counts.cirurgias} cirurgias`}
      </span>
      {durations.length > 0 && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          {durations.map(([duration, quantity]) => (
            <span key={duration} className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-700 text-[10px] font-black uppercase tracking-wide text-slate-600 dark:text-slate-300">
              {quantity} {quantity === 1 ? 'plantão' : 'plantões'} de {formatarHoras(duration)}h
            </span>
          ))}
          <span title={`${formatarHoras(hours)} horas de plantão ÷ 12. Consultas, ambulatórios e cirurgias não entram nesta soma.`} className="px-2.5 py-1 rounded-md bg-blue-600 dark:bg-blue-500 text-white text-sm font-black uppercase tracking-wide">
            = {formatarHoras(equivalent)} {equivalent === 1 ? 'plantão equivalente' : 'plantões equivalentes'} de 12h
          </span>
        </div>
      )}
    </>
  );
}