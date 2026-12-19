import React from 'react';
import { MessageSquarePlus, PanelLeftClose, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import ConversaItem from '@/components/assistente/ConversaItem';

export default function ConversasSidebar({
  conversas,
  conversaId,
  carregando,
  erro,
  onAbrir,
  onNova,
  onFixar,
  onRenomear,
  onExcluir,
  onImprimir,
  onFechar,
}) {
  const fixadas = conversas.filter((item) => item.fixada);
  const recentes = conversas.filter((item) => !item.fixada);

  const renderItem = (item) => (
    <ConversaItem
      key={item.id}
      conversa={item}
      ativa={item.id === conversaId}
      onAbrir={onAbrir}
      onFixar={onFixar}
      onRenomear={onRenomear}
      onExcluir={onExcluir}
      onImprimir={onImprimir}
    />
  );

  return (
    <div className="flex h-full flex-col bg-white">
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-3 py-3">
        <p className="text-xs font-black uppercase tracking-wide text-slate-500">Conversas</p>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-slate-500"
          onClick={onFechar}
          aria-label="Recolher lista de conversas"
          title="Recolher lista de conversas"
        >
          <PanelLeftClose className="w-4 h-4" />
        </Button>
      </div>

      <div className="p-3">
        <Button onClick={onNova} size="sm" className="w-full gap-2 bg-blue-600 hover:bg-blue-700">
          <Plus className="w-4 h-4" />
          Nova conversa
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto px-2 pb-4">
        {carregando && <p className="px-2 py-3 text-xs text-slate-500">A carregar conversas...</p>}

        {!carregando && erro && (
          <p className="px-2 py-3 text-xs text-red-600" role="alert">
            {erro}
          </p>
        )}

        {!carregando && !erro && conversas.length === 0 && (
          <div className="px-2 py-6 text-center">
            <MessageSquarePlus className="mx-auto mb-2 w-6 h-6 text-slate-300" />
            <p className="text-xs text-slate-500">Nenhuma conversa ainda. Crie uma nova conversa para começar.</p>
          </div>
        )}

        {fixadas.length > 0 && (
          <div className="mb-3">
            <p className="px-2 pb-1 text-[10px] font-black uppercase tracking-wide text-slate-400">Fixadas</p>
            <div className="space-y-0.5">{fixadas.map(renderItem)}</div>
          </div>
        )}

        {recentes.length > 0 && (
          <div>
            {fixadas.length > 0 && <div className="mx-2 my-2 border-t border-slate-200" />}
            <p className="px-2 pb-1 text-[10px] font-black uppercase tracking-wide text-slate-400">
              {fixadas.length > 0 ? 'Outras conversas' : 'Recentes'}
            </p>
            <div className="space-y-0.5">{recentes.map(renderItem)}</div>
          </div>
        )}
      </div>
    </div>
  );
}