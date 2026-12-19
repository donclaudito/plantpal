import React from 'react';
import { CheckCircle2 } from 'lucide-react';

export default function ResultadoImportacaoSheets({ resultado, onAbrir }) {
  const meses = (resultado.meses || []).map((mes) =>
    new Date(`${mes}-01T12:00:00Z`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' })
  );
  return (
    <div className="rounded-xl border border-border bg-secondary p-3 space-y-2">
      <p className="flex items-center gap-2 text-sm font-bold text-foreground">
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        {resultado.criados || 0} criados · {resultado.atualizados || 0} atualizados · {resultado.removidos || 0} removidos
      </p>
      <p className="text-xs text-muted-foreground">
        {resultado.encontrados} plantões na escala, em {resultado.hospital}
        {resultado.profissionais?.length ? ` · ${resultado.profissionais.length} profissionais` : ''}.
      </p>
      {meses.length > 0 && <p className="text-sm font-semibold text-foreground">Mês atualizado: {meses.join(', ')}.</p>}
      {resultado.aviso && <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">{resultado.aviso}</p>}
      <button type="button" onClick={onAbrir} className="w-full rounded-lg bg-primary px-3 py-2 text-sm font-bold text-primary-foreground">
        Ver escala atualizada
      </button>
    </div>
  );
}