import React, { useEffect, useRef, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Send, Plus, Sparkles, Mic, Volume2, VolumeX, PanelLeft, MessageSquarePlus, MoreVertical, Printer } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import MessageBubble from '@/components/assistente/MessageBubble';
import ConversasSidebar from '@/components/assistente/ConversasSidebar';
import AreaImpressao from '@/components/assistente/AreaImpressao';
import useConversasAssistente from '@/lib/useConversasAssistente';
import useVoz from '@/lib/useVoz';
import compartilharResposta from '@/lib/compartilharResposta';

const SUGESTOES = [
  'Quantos plantões tenho este mês?',
  'Quem está comigo no próximo plantão?',
  'Qual é o valor dos meus plantões este mês?',
  'Quanto faturei com procedimentos neste mês?',
  'Qual foi meu faturamento no mês passado?',
  'Quais procedimentos realizei neste período?',
  'Como meu faturamento se compara ao mês anterior?',
  'Qual é meu histórico de cirurgias?',
];

const ecraPequeno = () => typeof window !== 'undefined' && window.innerWidth < 1024;

export default function Assistente() {
  const {
    conversas,
    carregando: carregandoLista,
    erro: erroLista,
    criar,
    renomear,
    fixar,
    excluir,
  } = useConversasAssistente();

  const [conversaId, setConversaId] = useState(null);
  const [conversa, setConversa] = useState(null);
  const [mensagens, setMensagens] = useState([]);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [carregandoConversa, setCarregandoConversa] = useState(false);
  const [erro, setErro] = useState('');
  const [lerRespostas, setLerRespostas] = useState(true);
  const [sidebarAberta, setSidebarAberta] = useState(() => !ecraPequeno());
  const [impressao, setImpressao] = useState(null);
  const [aviso, setAviso] = useState('');
  const fimRef = useRef(null);
  const falaTimerRef = useRef(null);
  const faladoRef = useRef('');
  const perguntaInicial = useRef(new URLSearchParams(window.location.search).get('pergunta') || '');
  const perguntaEnviada = useRef(false);

  const voz = useVoz();

  // Escolhe uma conversa quando a lista carrega ou quando a aberta desaparece
  useEffect(() => {
    if (carregandoLista) return;
    if (conversas.length === 0) {
      if (conversaId) {
        setConversaId(null);
        setConversa(null);
        setMensagens([]);
      }
      return;
    }
    if (!conversaId || !conversas.some((item) => item.id === conversaId)) {
      setConversaId(conversas[0].id);
    }
  }, [conversas, carregandoLista, conversaId]);

  useEffect(() => {
    if (!conversaId) {
      setConversa(null);
      setMensagens([]);
      return undefined;
    }
    let ativo = true;
    setCarregandoConversa(true);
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
      } finally {
        if (ativo) setCarregandoConversa(false);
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

  // Pergunta vinda de outro módulo (?pergunta=...): envia uma única vez.
  useEffect(() => {
    if (!perguntaInicial.current || perguntaEnviada.current) return;
    if (carregandoLista || enviando) return;
    if (!conversaId) {
      if (conversas.length > 0) return;
      perguntaEnviada.current = true;
      const textoInicial = perguntaInicial.current;
      perguntaInicial.current = '';
      (async () => {
        try {
          const nova = await criar();
          setConversaId(nova.id);
          setConversa(nova);
          setMensagens([]);
          await base44.agents.addMessage(nova, { role: 'user', content: textoInicial });
        } catch (e) {
          setErro(e.message || 'Não foi possível enviar a pergunta.');
        }
      })();
      return;
    }
    if (carregandoConversa || !conversa) return;
    perguntaEnviada.current = true;
    const textoInicial = perguntaInicial.current;
    perguntaInicial.current = '';
    window.history.replaceState({}, '', window.location.pathname);
    enviar(null, textoInicial);
  }, [carregandoLista, conversas.length, conversaId, carregandoConversa, conversa, enviando]);

  useEffect(() => {
    const terminar = () => {
      setImpressao(null);
      document.body.classList.remove('imprimindo');
    };
    window.addEventListener('afterprint', terminar);
    return () => {
      window.removeEventListener('afterprint', terminar);
      document.body.classList.remove('imprimindo');
    };
  }, []);

  useEffect(() => {
    if (!aviso) return undefined;
    const temporizador = setTimeout(() => setAviso(''), 4000);
    return () => clearTimeout(temporizador);
  }, [aviso]);

  const imprimir = (documento) => {
    setImpressao(documento);
    document.body.classList.add('imprimindo');
    setTimeout(() => window.print(), 180);
  };

  const imprimirResposta = (mensagem) => {
    imprimir({ tipo: 'resposta', mensagem, titulo: tituloAtual });
  };

  const imprimirConversa = () => {
    if (!conversaId) return;
    imprimir({ tipo: 'conversa', mensagens, titulo: tituloAtual });
  };

  const partilharResposta = async (mensagem) => {
    setAviso('');
    try {
      const resultado = await compartilharResposta(mensagem.content);
      if (resultado === 'copiado') setAviso('Resposta copiada.');
    } catch (e) {
      setAviso(e?.message || 'Não foi possível compartilhar esta resposta.');
    }
  };

  const novaConversa = async () => {
    setErro('');
    try {
      const nova = await criar();
      setConversaId(nova.id);
      setConversa(nova);
      setMensagens([]);
      if (ecraPequeno()) setSidebarAberta(false);
    } catch (e) {
      setErro(e.message || 'Não foi possível criar a conversa.');
    }
  };

  const abrirConversa = (id) => {
    setErro('');
    if (id !== conversaId) setConversaId(id);
    if (ecraPequeno()) setSidebarAberta(false);
  };

  const tituloAtual = conversas.find((item) => item.id === conversaId)?.titulo || 'Nova conversa';

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-slate-50">
      <div className="flex">
        {sidebarAberta && (
          <div
            className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
            onClick={() => setSidebarAberta(false)}
            aria-hidden="true"
          />
        )}

        <aside
          aria-label="Lista de conversas"
          className={`${
            sidebarAberta ? 'flex' : 'hidden'
          } fixed inset-y-0 left-0 z-40 w-72 flex-col border-r border-slate-200 bg-white lg:sticky lg:top-16 lg:z-auto lg:h-[calc(100vh-4rem)] lg:self-start`}
        >
          <ConversasSidebar
            conversas={conversas}
            conversaId={conversaId}
            carregando={carregandoLista}
            erro={erroLista}
            onAbrir={abrirConversa}
            onNova={novaConversa}
            onFixar={fixar}
            onRenomear={renomear}
            onExcluir={excluir}
            onImprimir={imprimirConversa}
            onFechar={() => setSidebarAberta(false)}
          />
        </aside>

        <main className="flex h-[calc(100vh-4rem)] min-w-0 flex-1 flex-col">
          <header className="border-b border-slate-200 bg-white px-3 py-3 sm:px-4">
            <div className="mx-auto flex max-w-3xl items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setSidebarAberta((atual) => !atual)}
                  aria-label={sidebarAberta ? 'Recolher lista de conversas' : 'Abrir lista de conversas'}
                  title="Conversas"
                  className="shrink-0 text-slate-600"
                >
                  <PanelLeft className="w-4 h-4" />
                </Button>
                <div className="hidden shrink-0 rounded-xl bg-blue-100 p-2 sm:block">
                  <Sparkles className="w-5 h-5 text-blue-600" />
                </div>
                <div className="min-w-0">
                  <h1 className="truncate text-base font-bold text-slate-900">Assistente de escalas</h1>
                  <p className="truncate text-xs text-slate-500">
                    {conversaId ? tituloAtual : 'Pergunte sobre plantões, cirurgias e colegas'}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {voz.suportaFala && (
                  <Button
                    onClick={alternarLeitura}
                    size="sm"
                    variant="outline"
                    className={`gap-1 ${
                      lerRespostas
                        ? 'border-blue-300 bg-blue-50 text-blue-700 hover:bg-blue-100'
                        : 'text-slate-600'
                    }`}
                    title={lerRespostas ? 'Desligar a leitura das respostas' : 'Ler as respostas em voz alta'}
                    aria-label={lerRespostas ? 'Desligar a leitura das respostas' : 'Ler as respostas em voz alta'}
                  >
                    {lerRespostas ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                    <span className="hidden sm:inline">{lerRespostas ? 'Voz ligada' : 'Voz desligada'}</span>
                  </Button>
                )}
                <Button onClick={novaConversa} size="sm" variant="outline" className="gap-1" title="Nova conversa">
                  <Plus className="w-4 h-4" />
                  <span className="hidden sm:inline">Nova</span>
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="outline"
                      size="icon"
                      className="text-slate-600"
                      aria-label="Ações da conversa aberta"
                      title="Ações da conversa aberta"
                    >
                      <MoreVertical className="w-4 h-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-52">
                    <DropdownMenuItem onClick={imprimirConversa} disabled={!conversaId}>
                      <Printer className="w-4 h-4" />
                      Imprimir conversa
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          </header>

          <div className="flex-1 overflow-y-auto px-3 py-4 sm:px-4">
            <div className="mx-auto max-w-3xl space-y-3 pb-4">
              {(carregandoLista || carregandoConversa) && (
                <p className="text-sm text-slate-500">A abrir o assistente...</p>
              )}

              {!carregandoLista && !carregandoConversa && !conversaId && (
                <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center">
                  <MessageSquarePlus className="mx-auto mb-3 h-8 w-8 text-slate-300" />
                  <p className="text-sm font-bold text-slate-800">Nenhuma conversa aberta</p>
                  <p className="mt-1 text-sm text-slate-500">
                    Crie uma nova conversa para perguntar sobre plantões, cirurgias e colegas.
                  </p>
                  <Button onClick={novaConversa} className="mt-4 gap-2 bg-blue-600 hover:bg-blue-700">
                    <Plus className="w-4 h-4" />
                    Nova conversa
                  </Button>
                </div>
              )}

              {!carregandoConversa && conversaId && mensagens.length === 0 && (
                <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
                  <p className="text-sm text-slate-600">
                    Olá! Posso consultar os seus plantões, procedimentos e colegas de escala. O que quer saber?
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {SUGESTOES.map((sugestao) => (
                      <button
                        key={sugestao}
                        type="button"
                        onClick={() => enviar(null, sugestao)}
                        className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-left text-xs font-bold text-blue-700"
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
                  onImprimir={imprimirResposta}
                  onCompartilhar={partilharResposta}
                />
              ))}
              <div ref={fimRef} />
            </div>
          </div>

          <div className="border-t border-slate-200 bg-white px-3 py-3 sm:px-4">
            <div className="mx-auto max-w-3xl">
              {erro && (
                <p className="mb-2 text-sm text-red-600" role="alert">
                  {erro}
                </p>
              )}
              {aviso && (
                <p className="mb-2 text-sm font-medium text-green-700" role="status">
                  {aviso}
                </p>
              )}
              <form
                onSubmit={enviar}
                className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm"
              >
                <input
                  value={texto}
                  onChange={(e) => setTexto(e.target.value)}
                  disabled={!conversaId}
                  placeholder={
                    !conversaId
                      ? 'Crie uma nova conversa para começar'
                      : voz.ouvindo
                      ? 'A ouvir... fale agora'
                      : 'Escreva ou fale a sua pergunta...'
                  }
                  aria-label="Mensagem para o assistente"
                  className="min-w-0 flex-1 bg-transparent px-3 py-2 text-sm text-slate-900 outline-none disabled:text-slate-400"
                />
                {voz.suportaEscuta && (
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={ditar}
                    disabled={!conversaId}
                    className={`shrink-0 ${
                      voz.ouvindo
                        ? 'animate-pulse bg-red-100 text-red-600 hover:bg-red-200'
                        : 'text-slate-500 hover:text-blue-600'
                    }`}
                    title={voz.ouvindo ? 'A ouvir... toque para parar' : 'Falar a pergunta'}
                    aria-label={voz.ouvindo ? 'Parar de ouvir' : 'Falar a pergunta'}
                  >
                    <Mic className="w-4 h-4" />
                  </Button>
                )}
                <Button
                  type="submit"
                  size="icon"
                  className="shrink-0 bg-blue-600 hover:bg-blue-700"
                  disabled={enviando || !texto.trim() || !conversaId}
                  aria-label="Enviar mensagem"
                >
                  <Send className="w-4 h-4" />
                </Button>
              </form>
            </div>
          </div>
        </main>
      </div>
      <AreaImpressao documento={impressao} />
    </div>
  );
}