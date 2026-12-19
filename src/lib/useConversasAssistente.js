import { useCallback, useEffect, useRef, useState } from 'react';
import { base44 } from '@/api/base44Client';

const AGENTE = 'assistente_escalas';

const tituloDaConversa = (conversa, meta) => {
  const personalizado = (meta?.titulo || '').trim();
  if (personalizado) return personalizado;
  const nome = (conversa?.metadata?.name || '').trim();
  if (nome) return nome;
  return (conversa?.title || '').trim();
};

const ordenar = (itens) =>
  [...itens].sort((a, b) => {
    if (a.fixada !== b.fixada) return a.fixada ? -1 : 1;
    return new Date(b.criadaEm || 0).getTime() - new Date(a.criadaEm || 0).getTime();
  });

export default function useConversasAssistente() {
  const [conversas, setConversas] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const metasRef = useRef(new Map());

  const carregar = useCallback(async () => {
    setCarregando(true);
    try {
      const [lista, metas] = await Promise.all([
        base44.agents.listConversations({ agent_name: AGENTE }),
        base44.entities.ConversaAssistente.list({ sort: '-created_date', limit: 200 }),
      ]);
      const itens = Array.isArray(lista) ? lista : lista?.items || [];
      const registos = Array.isArray(metas) ? metas : metas?.items || [];
      const mapa = new Map();
      registos.forEach((registo) => mapa.set(registo.conversa_id, registo));
      metasRef.current = mapa;

      const unidas = itens
        .map((item) => {
          const meta = mapa.get(item.id);
          return {
            id: item.id,
            conversa: item,
            titulo: tituloDaConversa(item, meta),
            fixada: Boolean(meta?.fixada),
            removida: Boolean(meta?.removida),
            criadaEm: item.created_date,
          };
        })
        .filter((item) => !item.removida);

      setConversas(ordenar(unidas));
      setErro('');
    } catch (e) {
      setErro(e?.message || 'Não foi possível carregar as conversas.');
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const guardarMeta = async (conversaId, dados) => {
    const atual = metasRef.current.get(conversaId);
    const registo = atual
      ? await base44.entities.ConversaAssistente.update(atual.id, dados)
      : await base44.entities.ConversaAssistente.create({ conversa_id: conversaId, ...dados });
    metasRef.current.set(conversaId, { ...(atual || {}), ...(registo || {}), ...dados });
  };

  const criar = async () => {
    const nova = await base44.agents.createConversation({
      agent_name: AGENTE,
      metadata: { description: 'Assistente de escalas' },
    });
    setConversas((anteriores) =>
      ordenar([
        ...anteriores,
        {
          id: nova.id,
          conversa: nova,
          titulo: tituloDaConversa(nova, null),
          fixada: false,
          removida: false,
          criadaEm: nova.created_date,
        },
      ])
    );
    setErro('');
    return nova;
  };

  const renomear = async (conversaId, titulo) => {
    const limpo = (titulo || '').trim();
    await guardarMeta(conversaId, { titulo: limpo });
    setConversas((anteriores) =>
      anteriores.map((item) => (item.id === conversaId ? { ...item, titulo: limpo } : item))
    );
  };

  const fixar = async (conversaId, fixada) => {
    await guardarMeta(conversaId, { fixada });
    setConversas((anteriores) =>
      ordenar(anteriores.map((item) => (item.id === conversaId ? { ...item, fixada } : item)))
    );
  };

  const excluir = async (conversaId) => {
    await guardarMeta(conversaId, { removida: true });
    setConversas((anteriores) => anteriores.filter((item) => item.id !== conversaId));
  };

  return { conversas, carregando, erro, setErro, carregar, criar, renomear, fixar, excluir };
}