import React, { useState } from 'react';
import { Check, MessageSquare, MoreVertical, Pencil, Pin, PinOff, Printer, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

export default function ConversaItem({
  conversa,
  ativa,
  onAbrir,
  onFixar,
  onRenomear,
  onExcluir,
  onImprimir,
}) {
  const [editando, setEditando] = useState(false);
  const [valor, setValor] = useState(conversa.titulo || '');
  const [confirmar, setConfirmar] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [falha, setFalha] = useState('');

  const nome = conversa.titulo || 'Nova conversa';

  const salvar = async () => {
    setOcupado(true);
    try {
      await onRenomear(conversa.id, valor);
      setEditando(false);
      setFalha('');
    } catch (e) {
      setFalha(e?.message || 'Não foi possível renomear a conversa.');
    } finally {
      setOcupado(false);
    }
  };

  const cancelar = () => {
    setEditando(false);
    setValor(conversa.titulo || '');
    setFalha('');
  };

  const alternarFixacao = async () => {
    try {
      await onFixar(conversa.id, !conversa.fixada);
      setFalha('');
    } catch (e) {
      setFalha(e?.message || 'Não foi possível fixar a conversa.');
    }
  };

  const excluir = async () => {
    try {
      await onExcluir(conversa.id);
      setFalha('');
    } catch (e) {
      setFalha(e?.message || 'Não foi possível remover a conversa da lista.');
    }
  };

  if (editando) {
    return (
      <div className="px-2 py-1.5">
        <input
          autoFocus
          value={valor}
          onChange={(e) => setValor(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              salvar();
            }
            if (e.key === 'Escape') {
              e.preventDefault();
              cancelar();
            }
          }}
          aria-label={`Renomear conversa ${nome}`}
          placeholder="Título da conversa"
          className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm text-slate-900 outline-none focus:border-blue-500"
        />
        <div className="mt-1 flex items-center gap-1">
          <Button size="sm" onClick={salvar} disabled={ocupado} className="h-7 gap-1 bg-blue-600 hover:bg-blue-700">
            <Check className="w-3.5 h-3.5" />
            Salvar
          </Button>
          <Button size="sm" variant="ghost" onClick={cancelar} disabled={ocupado} className="h-7">
            Cancelar
          </Button>
        </div>
        {falha && <p className="mt-1 text-[11px] text-red-600">{falha}</p>}
      </div>
    );
  }

  return (
    <div>
      <div
        className={`group flex items-center gap-1 rounded-xl pr-1 transition-colors ${
          ativa
            ? 'bg-blue-50'
            : 'hover:bg-slate-100 dark:hover:bg-slate-700 dark:group-focus-visible:bg-slate-700'
        }`}
      >
        <button
          type="button"
          onClick={() => onAbrir(conversa.id)}
          aria-current={ativa ? 'true' : undefined}
          className="flex min-w-0 flex-1 items-center gap-2 rounded-xl px-2 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <MessageSquare
            className={`w-4 h-4 shrink-0 ${
              ativa ? 'text-blue-600' : 'text-slate-400 dark:text-slate-300'
            }`}
          />
          <span
            className={`truncate text-sm ${
              ativa ? 'font-bold text-blue-700' : 'font-medium text-slate-700'
            }`}
          >
            {nome}
          </span>
          {conversa.fixada && <Pin className="w-3 h-3 shrink-0 text-amber-500" aria-label="Conversa fixada" />}
        </button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 shrink-0 text-slate-400 hover:text-slate-700 dark:text-slate-300 dark:hover:text-white"
              aria-label={`Ações da conversa ${nome}`}
              title="Ações da conversa"
            >
              <MoreVertical className="w-4 h-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuItem onClick={alternarFixacao}>
              {conversa.fixada ? (
                <PinOff className="w-4 h-4" />
              ) : (
                <Pin className="w-4 h-4" />
              )}
              {conversa.fixada ? 'Desafixar' : 'Fixar'}
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => {
                setValor(conversa.titulo || '');
                setEditando(true);
              }}
            >
              <Pencil className="w-4 h-4" />
              Renomear
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onImprimir(conversa.id)}>
              <Printer className="w-4 h-4" />
              Imprimir conversa
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-red-600" onClick={() => setConfirmar(true)}>
              <Trash2 className="w-4 h-4" />
              Remover da lista
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {falha && <p className="px-2 pt-1 text-[11px] text-red-600">{falha}</p>}

      <AlertDialog open={confirmar} onOpenChange={setConfirmar}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover da lista?</AlertDialogTitle>
            <AlertDialogDescription>
              A conversa “{nome}” deixa de aparecer na sua lista. As mensagens continuam
              guardadas no servidor e não são apagadas: esta aplicação não consegue eliminá-las
              definitivamente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction className="bg-red-600 hover:bg-red-700" onClick={excluir}>
              Remover da lista
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}