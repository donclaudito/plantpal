import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { MessageCircle } from 'lucide-react';

export default function WhatsAppTeste() {
  const [aEnviar, setAEnviar] = useState(false);
  const [estado, setEstado] = useState(null);

  const enviarTeste = async () => {
    setAEnviar(true);
    setEstado(null);
    try {
      const { data } = await base44.functions.invoke('alertarPlantoes24h', { teste: true });
      const whatsapp = data?.whatsapp;
      const motivo = whatsapp?.motivo || 'O WhatsApp não confirmou o envio.';
      setEstado(
        whatsapp?.success
          ? { ok: true, texto: 'Teste enviado para o seu WhatsApp.' }
          : {
              ok: false,
              texto: motivo === 'WhatsApp ainda não configurado'
                ? 'Falta configurar o WhatsApp em Segredos, no painel do app.'
                : motivo,
            }
      );
    } catch (error) {
      setEstado({ ok: false, texto: error.message });
    } finally {
      setAEnviar(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-4 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl px-5 py-4 mb-6">
      <div className="flex items-center gap-3">
        <div className="p-2.5 rounded-xl bg-green-50 dark:bg-green-900/30 text-green-600 dark:text-green-400">
          <MessageCircle size={18} />
        </div>
        <div>
          <p className="text-xs font-black uppercase tracking-widest text-slate-700 dark:text-slate-200">
            Avisos de plantões no WhatsApp
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Um aviso por plantão, 24 horas antes do início.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-3">
        {estado && (
          <p className={`text-xs font-bold ${estado.ok ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
            {estado.texto}
          </p>
        )}
        <button
          type="button"
          onClick={enviarTeste}
          disabled={aEnviar}
          className="px-4 py-2.5 bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-black uppercase tracking-widest hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors disabled:opacity-60"
        >
          {aEnviar ? 'Enviando...' : 'Enviar teste'}
        </button>
      </div>
    </div>
  );
}