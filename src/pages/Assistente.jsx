import React, { useEffect, useRef, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Send, Plus, Sparkles, Mic, Volume2, VolumeX } from 'lucide-react';
import MessageBubble from '@/components/assistente/MessageBubble';
import useVoz from '@/lib/useVoz';

const AGENTE = 'assistente_escalas';

const SUGESTOES = [
  'Quantos plantões tenho este mês?',
  'Quem está comigo no próximo plantão?',
  'Qual o meu histórico de cirurgias?',
];

const nomeDaConversa = (conversa) =>
  conversa?.metadata?.name ||
  (conversa?.created_date
    ? new Date(conversa.created_date).toLocaleDateString('pt-BR')
    : 'Conversa');

export default function Assistente() {
  const [conversas, setConversas] = useState([]);
  const [conversaId, setConversaId] = useState(null);
  const [conversa, setConversa] = useState(null);
  const [mensagens, setMensagens] = useState([]);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [lerRespostas, setLerRespostas] = useState(true);
  const fimRef = useRef(null);
  const falaTimerRef = useRef(null);
  const faladoRef = useRef('');

  const voz = useVoz();

  useEffect(() => {
    let ativo = true;
    (async () => {
      try {
        const lista = await base44.agents.listConversations({ agent_name: AGENTE });
        const itens = Array.isArray(lista) ? lista : lista?.items || [];
        if (!ativo) return;
        setConversas(itens);
        if (itens.length > 0) {
          setConversaId(itens[0].id);
        } else {
          const nova = await base44.agents.createConversation({
            agent_name: AGENTE,
            metadata: { name: 'Conversa inicial', description: 'Assistente de escalas' },
          });
          if (!ativo) return;
          setConversas([nova]);
          setConversaId(nova.id);
        }
      } catch (e) {
        if (ativo) setErro(e.message || 'Não foi possível abrir o assistente.');
      } finally {
        if (ativo) setCarregando(false);
      }
    })();
    return () => {
      ativo = false;
    };
  }, []);

  useEffect(() => {
    if (!conversaId) return undefined;
    let ativo = true;
    setMensagens([]);
    (async () => {
      try {
        const atual = await base44.agents.getConversation(conversaId);
        if (!ativo) return;
        setConversa(atual);
        setMensagens(atual?.messages || []);
        // Não lê em voz alta o histórico ao abrir a conversa
        const ultimaDoHistorico = [...(atual?.messages || [])]
          .reverse()
          .find((m) => m.role !== 'user' && m.content);
        faladoRef.current = ultimaDoHistorico?.content || '';
      } catch (e) {
        if (ativo) setErro(e.message || 'Não foi possível carregar a conversa.');
      }
    })();
    const cancelar = base44.agents.subscribeToConversation(conversaId, (dados) => {
      if (dados?.messages) setMensagens(dados.messages);
    });
    return () => {
      ativo = false;
      if (cancelar) cancelar();
    };
  }, [conversaId]);

  useEffect(() => {
    fimRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [mensagens]);

  useEffect(() => {
    voz.pararFala();
    faladoRef.current = '';
  }, [conversaId]);

  // Lê a resposta em voz alta quando a mensagem do assistente fica estável
  useEffect(() => {
    if (!lerRespostas || !voz.suportaFala) return undefined;
    const ultima = mensagens[mensagens.length - 1];
    if (!ultima || ultima.role === 'user' || !ultima.content) return undefined;
    if (faladoRef.current === ultima.content) return undefined;
    clearTimeout(falaTimerRef.current);
    falaTimerRef.current = setTimeout(() => {
      faladoRef.current = ultima.content;
      voz.falar(ultima.content);
    }, 1200);
    return () => clearTimeout(falaTimerRef.current);
  }, [mensagens, lerRespostas]);

  const enviar = async (evento, sugestao) => {
    evento?.preventDefault();
    const conteudo = (sugestao ?? texto).trim();
    if (!conteudo || !conversa || enviando) return;
    setTexto('');
    setErro('');
    setEnviando(true);
    setMensagens((anteriores) => [...anteriores, { role: 'user', content: conteudo }]);
    try {
      await base44.agents.addMessage(conversa, { role: 'user', content: conteudo });
    } catch (e) {
      setErro(e.message || 'Não foi possível enviar a mensagem.');
    } finally {
      setEnviando(false);
    }
  };

  const ditar = () => {
    voz.alternarEscuta((transcricao) =>
      setTexto((atual) => (atual ? `${atual} ${transcricao}` : transcricao))
    );
  };

  const alternarLeitura = () => {
    setLerRespostas((atual) => {
      if (atual) voz.pararFala();
      return !atual;
    });
  };

  const novaConversa = async () => {
    try {
      const nova = await base44.agents.createConversation({
        agent_name: AGENTE,
        metadata: {
          name: `Conversa ${new Date().toLocaleDateString('pt-BR')}`,
          description: 'Assistente de escalas',
        },
      });
      setConversas((anteriores) => [nova, ...anteriores]);
      setConversaId(nova.id);
      setErro('');
    } catch (e) {
      setErro(e.message || 'Não foi possível criar a conversa.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <div className="max-w-3xl w-full mx-auto flex flex-col flex-1 px-3 sm:px-4 py-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2 min-w-0">
            <div className="p-2 bg-blue-100 rounded-xl shrink-0">
              <Sparkles className="w-5 h-5 text-blue-600" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-bold text-slate-900 truncate">Assistente de escalas</h1>
              <p className="text-xs text-slate-500 truncate">Pergunte sobre plantões, cirurgias e colegas</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {voz.suportaFala && (
              <Button
                onClick={alternarLeitura}
                size="sm"
                variant="outline"
                className={`gap-1 ${lerRespostas ? 'border-blue-300 text-blue-700 bg-blue-50 hover:bg-blue-100' : 'text-slate-600'}`}
                title={lerRespostas ? 'Desligar a leitura das respostas' : 'Ler as respostas em voz alta'}
              >
                {lerRespostas ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                <span className="hidden sm:inline">{lerRespostas ? 'Voz ligada' : 'Voz desligada'}</span>
              </Button>
            )}
            <Button onClick={novaConversa} size="sm" variant="outline" className="gap-1">
              <Plus className="w-4 h-4" />
              Nova
            </Button>
          </div>
        </div>

        {conversas.length > 1 && (
          <select
            value={conversaId || ''}
            onChange={(e) => setConversaId(e.target.value)}
            className="mb-3 w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-700"
          >
            {conversas.map((item) => (
              <option key={item.id} value={item.id}>{nomeDaConversa(item)}</option>
            ))}
          </select>
        )}

        <div className="flex-1 space-y-3 pb-4">
          {carregando && <p className="text-sm text-slate-500">A abrir o assistente...</p>}

          {!carregando && mensagens.length === 0 && (
            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
              <p className="text-sm text-slate-600">
                Olá! Posso consultar os seus plantões, procedimentos e colegas de escala. O que quer saber?
              </p>
              <div className="flex flex-wrap gap-2">
                {SUGESTOES.map((sugestao) => (
                  <button
                    key={sugestao}
                    type="button"
                    onClick={() => enviar(null, sugestao)}
                    className="text-xs font-bold text-blue-700 bg-blue-50 border border-blue-200 rounded-xl px-3 py-2 text-left"
                  >
                    {sugestao}
                  </button>
                ))}
              </div>
            </div>
          )}

          {mensagens.map((mensagem, indice) => (
            <MessageBubble
              key={indice}
              message={mensagem}
              onOuvir={voz.suportaFala ? voz.falar : null}
            />
          ))}
          <div ref={fimRef} />
        </div>

        {erro && <p className="text-sm text-red-600 mb-2">{erro}</p>}

        <form
          onSubmit={enviar}
          className="flex items-center gap-2 bg-white border border-slate-200 rounded-2xl p-2 sticky bottom-2 shadow-sm"
        >
          <input
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder={voz.ouvindo ? 'A ouvir... fale agora' : 'Escreva ou fale a sua pergunta...'}
            className="flex-1 min-w-0 px-3 py-2 text-sm bg-transparent outline-none text-slate-900"
          />
          {voz.suportaEscuta && (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              onClick={ditar}
              className={`shrink-0 ${
                voz.ouvindo
                  ? 'bg-red-100 text-red-600 hover:bg-red-200 animate-pulse'
                  : 'text-slate-500 hover:text-blue-600'
              }`}
              title={voz.ouvindo ? 'A ouvir... toque para parar' : 'Falar a pergunta'}
            >
              <Mic className="w-4 h-4" />
            </Button>
          )}
          <Button
            type="submit"
            size="icon"
            className="bg-blue-600 hover:bg-blue-700 shrink-0"
            disabled={enviando || !texto.trim()}
          >
            <Send className="w-4 h-4" />
          </Button>
        </form>
      </div>
    </div>
  );
}