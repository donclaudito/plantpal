import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

const TZ = 'America/Sao_Paulo';
const CONECTOR = 'googlecalendar';
const CALENDARIO = 'primary';
const API = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(CALENDARIO)}/events`;

const normalizar = (valor) =>
  String(valor || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();

// Médico do utilizador com sessão iniciada: nome completo igual ou primeiro nome único
const nomeDoMedicoDoUsuario = (user, doutores) => {
  const nome = normalizar(user?.full_name);
  if (!nome) return null;
  const exato = doutores.find((doutor) => normalizar(doutor.full_name) === nome);
  if (exato) return exato.full_name;
  const primeiro = nome.split(' ')[0];
  const mesmoPrimeiro = doutores.filter((doutor) => normalizar(doutor.full_name).split(' ')[0] === primeiro);
  return mesmoPrimeiro.length === 1 ? mesmoPrimeiro[0].full_name : null;
};

const dataNoFuso = (deslocamentoDias = 0) => {
  const alvo = new Date(Date.now() + deslocamentoDias * 86400000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(alvo);
};

const somarMinutos = (data, minutos) => {
  const [ano, mes, dia] = String(data).split('-').map(Number);
  const instante = new Date(Date.UTC(ano, mes - 1, dia));
  instante.setUTCMinutes(instante.getUTCMinutes() + minutos);
  return instante.toISOString().slice(0, 19);
};

const VERSAO_EVENTO = 'v2-horario-real';

// Horário escrito no próprio tipo: "ESPECIAL(DAS10 AS 22)" ou "DAS 8 AS 14"
const janelaExplicita = (tipo) => {
  const achado = tipo.match(/DAS?\s*(\d{1,2})\s*(?:H(?:S|ORAS)?)?\s*(?:AS|A|ATE)\s*(\d{1,2})/);
  if (!achado) return null;
  const inicio = Number(achado[1]);
  let fim = Number(achado[2]);
  if (!Number.isFinite(inicio) || !Number.isFinite(fim) || inicio > 23 || fim > 24) return null;
  if (fim <= inicio) fim += 24;
  return [inicio * 60, fim * 60];
};

const JANELAS_POR_TIPO = [
  { chave: (t) => t.includes('24H'), janela: [420, 1860] },
  { chave: (t) => t.includes('DIURN') && t.includes('MANHA'), janela: [420, 780] },
  { chave: (t) => t.includes('DIURN') && t.includes('TARDE'), janela: [780, 1140] },
  { chave: (t) => t.includes('NOTURNO') || t.includes('NOTURN') || t.includes('NOITE'), janela: [1140, 1860] },
  { chave: (t) => t.includes('DIURN'), janela: [420, 1140] },
];

const JANELAS_POR_PERIODO = {
  '24H': [420, 1860],
  '12H': [420, 1140],
  '6H': [420, 780],
};

const janelaDoPlantao = (shift) => {
  const tipo = normalizar(shift.shift_type);
  const explicita = janelaExplicita(tipo);
  if (explicita) return explicita;
  const porTipo = JANELAS_POR_TIPO.find((item) => item.chave(tipo));
  if (porTipo) return porTipo.janela;
  const porPeriodo = JANELAS_POR_PERIODO[normalizar(shift.period)];
  if (porPeriodo) return porPeriodo;
  const horas = Number(String(shift.period || '').replace(/[^0-9]/g, ''));
  if (horas > 0 && horas <= 24) return [420, 420 + horas * 60];
  return [420, 1140];
};

const lembrar = () => ({
  useDefault: false,
  overrides: [
    { method: 'popup', minutes: 1440 },
    { method: 'popup', minutes: 60 },
  ],
});

const eventoDoPlantao = (shift) => {
  const [inicio, fim] = janelaDoPlantao(shift);
  const descricao = [
    shift.doctor_name ? `Médico: ${shift.doctor_name}` : null,
    shift.hospital ? `Hospital: ${shift.hospital}` : null,
    shift.shift_type ? `Tipo: ${shift.shift_type}` : null,
    shift.period ? `Período: ${shift.period}` : null,
    shift.notes ? `Observações: ${shift.notes}` : null,
    'Sincronizado pelo PlantPal',
  ].filter(Boolean);

  return {
    summary: `Plantão · ${shift.hospital || 'Hospital'}`,
    location: shift.hospital || undefined,
    description: descricao.join('\n'),
    start: { dateTime: somarMinutos(shift.date, inicio), timeZone: TZ },
    end: { dateTime: somarMinutos(shift.date, fim), timeZone: TZ },
    reminders: lembrar(),
  };
};

const eventoDaCirurgia = (cirurgia) => {
  const descricao = [
    cirurgia.paciente ? `Paciente: ${cirurgia.paciente}` : null,
    cirurgia.hospital_name ? `Hospital: ${cirurgia.hospital_name}` : null,
    cirurgia.descricao ? `Procedimento: ${cirurgia.descricao}` : null,
    cirurgia.tipo_pagamento ? `Pagamento: ${cirurgia.tipo_pagamento}` : null,
    cirurgia.observacoes ? `Observações: ${cirurgia.observacoes}` : null,
    'Sincronizado pelo PlantPal',
  ].filter(Boolean);

  return {
    summary: `Cirurgia · ${cirurgia.hospital_name || 'Hospital'}`,
    location: cirurgia.hospital_name || undefined,
    description: descricao.join('\n'),
    start: { date: cirurgia.data },
    end: { date: somarMinutos(cirurgia.data, 1440).slice(0, 10) },
    reminders: {
      useDefault: false,
      overrides: [
        { method: 'popup', minutes: 1440 },
        { method: 'popup', minutes: 120 },
      ],
    },
  };
};

const listar = async (base44, entidade, filtro, limite = 500) => {
  const resultado = await base44.asServiceRole.entities[entidade].filter(filtro, { limit: limite });
  return Array.isArray(resultado) ? resultado : resultado.items || [];
};

// Executa tarefas independentes em paralelo, com limite de chamadas simultâneas
const emParalelo = async (itens, limite, tarefa) => {
  const resultados = new Array(itens.length);
  let proximo = 0;
  const trabalhadores = Array.from({ length: Math.min(limite, itens.length) }, async () => {
    while (proximo < itens.length) {
      const posicao = proximo++;
      resultados[posicao] = await tarefa(itens[posicao]);
    }
  });
  await Promise.all(trabalhadores);
  return resultados;
};

// Sincronizações simultâneas podem já ter apagado o vínculo: não é um erro
const ignorarAusente = async (acao) => {
  try {
    return await acao();
  } catch (erro) {
    if (String(erro?.message || '').includes('not found')) return null;
    throw erro;
  }
};

const somar = (alvo, feito) => {
  if (!feito) return alvo;
  alvo.created += feito.created || 0;
  alvo.updated += feito.updated || 0;
  alvo.removed += feito.removed || 0;
  alvo.pulled += feito.pulled || 0;
  return alvo;
};

const RECUPERAVEIS = [403, 429, 500, 502, 503];

// O Google limita pedidos seguidos: repete com uma pequena pausa
const fetchGoogle = async (url, opcoes, tentativas = 4) => {
  let ultima = null;
  for (let tentativa = 1; tentativa <= tentativas; tentativa += 1) {
    const resposta = await fetch(url, opcoes);
    if (resposta.ok || !RECUPERAVEIS.includes(resposta.status)) return resposta;
    ultima = resposta;
    await new Promise((resolver) => setTimeout(resolver, 500 * tentativa));
  }
  return ultima;
};

const erroDoGoogle = async (resposta) => {
  const corpo = await resposta.text().catch(() => '');
  const motivo = /"message"\s*:\s*"([^"]+)"/.exec(corpo)?.[1];
  return new Error(`Google Calendar respondeu ${resposta.status}${motivo ? `: ${motivo}` : ''}`);
};

const salvarEvento = async (accessToken, eventoId, corpo) => {
  const headers = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  };

  if (eventoId) {
    const resposta = await fetchGoogle(`${API}/${eventoId}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify(corpo),
    });
    if (resposta.ok) {
      const dados = await resposta.json();
      return { id: dados.id, criado: false };
    }
    if (resposta.status !== 404 && resposta.status !== 410) {
      throw await erroDoGoogle(resposta);
    }
  }

  const resposta = await fetchGoogle(API, {
    method: 'POST',
    headers,
    body: JSON.stringify(corpo),
  });
  if (!resposta.ok) throw await erroDoGoogle(resposta);
  const dados = await resposta.json();
  return { id: dados.id, criado: true };
};

const removerEvento = async (accessToken, eventoId) => {
  if (!eventoId) return;
  await fetchGoogle(`${API}/${eventoId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  }).catch(() => null);
};

// Lê do Google os eventos já ligados ao app. Uma única listagem do período
// substitui um pedido por evento (era a parte mais lenta da sincronização).
const buscarEventos = async (accessToken, ids) => {
  const cache = new Map();
  const unicos = [...new Set(ids.filter(Boolean))];
  if (!unicos.length) return cache;

  const procurados = new Set(unicos);
  const encontrados = new Set();
  let pageToken = null;

  do {
    const params = new URLSearchParams({
      timeMin: `${dataNoFuso(-90)}T00:00:00-03:00`,
      timeMax: `${dataNoFuso(300)}T23:59:59-03:00`,
      maxResults: '2500',
      singleEvents: 'true',
      showDeleted: 'true',
      fields: 'items(id,status,start),nextPageToken',
    });
    if (pageToken) params.set('pageToken', pageToken);

    const resposta = await fetchGoogle(`${API}?${params.toString()}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!resposta.ok) throw await erroDoGoogle(resposta);

    const dados = await resposta.json();
    for (const evento of dados.items || []) {
      if (!procurados.has(evento.id)) continue;
      cache.set(evento.id, evento.status === 'cancelled' ? null : evento);
      encontrados.add(evento.id);
    }
    pageToken = dados.nextPageToken || null;
  } while (pageToken);

  // Eventos que a listagem não devolveu: confirma um a um para não os dar como apagados
  const faltantes = unicos.filter((id) => !encontrados.has(id));
  await emParalelo(faltantes, 6, async (id) => {
    const resposta = await fetchGoogle(`${API}/${encodeURIComponent(id)}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (resposta.status === 404 || resposta.status === 410) {
      cache.set(id, null);
      return;
    }
    if (!resposta.ok) throw await erroDoGoogle(resposta);
    cache.set(id, await resposta.json());
  });

  return cache;
};

const dataDoEvento = (evento) => {
  if (!evento?.start) return null;
  if (evento.start.date) return evento.start.date;
  if (!evento.start.dateTime) return null;
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(evento.start.dateTime));
};

// Identidade do plantão: médico, hospital, tipo e período no mesmo dia
const chaveDoPlantao = (shift) =>
  [
    shift.date,
    normalizar(shift.hospital),
    normalizar(shift.doctor_name),
    normalizar(shift.shift_type),
    normalizar(shift.period),
  ].join('|');

const chaveDoEvento = (evento) => {
  const dia = dataDoEvento(evento);
  if (!dia) return null;
  const linhas = String(evento.description || '').split('\n');
  const campo = (rotulo) => {
    const linha = linhas.find((l) => l.startsWith(rotulo));
    return linha ? normalizar(linha.slice(rotulo.length)) : '';
  };
  return [dia, campo('Hospital:'), campo('Médico:'), campo('Tipo:'), campo('Período:')].join('|');
};

const preferirPlantao = (atual, novo, mapa) => {
  const vinculadoAtual = mapa.has(`Shift:${atual.id}`);
  const vinculadoNovo = mapa.has(`Shift:${novo.id}`);
  if (vinculadoAtual !== vinculadoNovo) return vinculadoAtual ? atual : novo;
  const valorAtual = Number(atual.value) || 0;
  const valorNovo = Number(novo.value) || 0;
  if (valorAtual !== valorNovo) return valorAtual > valorNovo ? atual : novo;
  return String(atual.created_date || '') <= String(novo.created_date || '') ? atual : novo;
};

// Eventos de plantão que o próprio app criou na agenda
const listarEventosPlantao = async (accessToken, inicio, fim) => {
  const eventos = [];
  let pageToken = null;

  do {
    const params = new URLSearchParams({
      timeMin: `${inicio}T00:00:00-03:00`,
      timeMax: `${fim}T23:59:59-03:00`,
      maxResults: '2500',
      singleEvents: 'true',
      fields: 'items(id,summary,description,start,status),nextPageToken',
    });
    if (pageToken) params.set('pageToken', pageToken);

    const resposta = await fetchGoogle(`${API}?${params.toString()}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!resposta.ok) throw await erroDoGoogle(resposta);

    const dados = await resposta.json();
    for (const evento of dados.items || []) {
      if (evento.status === 'cancelled') continue;
      if (!String(evento.summary || '').startsWith('Plantão')) continue;
      if (!String(evento.description || '').includes('Sincronizado pelo PlantPal')) continue;
      eventos.push(evento);
    }
    pageToken = dados.nextPageToken || null;
  } while (pageToken);

  return eventos;
};

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });

    let accessToken = null;
    try {
      const conexao = await base44.asServiceRole.connectors.getConnection(CONECTOR);
      accessToken = conexao?.accessToken || null;
    } catch {
      accessToken = null;
    }
    if (!accessToken) {
      return Response.json(
        { connected: false, needs_connection: true, error: 'Google Calendar não conectado' },
        { status: 409 }
      );
    }

    const inicio = dataNoFuso(-30);
    const limite = dataNoFuso(730);

    const [shiftsBrutos, cirurgiasBrutas, vinculos, doutores] = await Promise.all([
      listar(base44, 'Shift', { date: { $gte: inicio } }),
      listar(base44, 'Procedimento', { tipo: 'Cirurgia', data: { $gte: inicio } }),
      listar(base44, 'CalendarSync', {}, 1000),
      listar(base44, 'Doctor', {}, 500),
    ]);

    // A agenda do Google recebe só os compromissos do próprio médico: os dos
    // restantes profissionais deixam de ser enviados e os eventos antigos saem.
    const meuNome = nomeDoMedicoDoUsuario(user, doutores);
    const apenasMeus = (lista, campo) =>
      meuNome ? lista.filter((item) => normalizar(item[campo]) === normalizar(meuNome)) : lista;

    const cirurgias = apenasMeus(cirurgiasBrutas, 'doctor_name');

    // A agenda cobre todos os plantões e cirurgias registados (até dois anos à frente)
    const maisRecente = [...shiftsBrutos.map((s) => s.date), ...cirurgias.map((c) => c.data)]
      .filter(Boolean)
      .sort()
      .pop();
    const fim = maisRecente && maisRecente < limite ? maisRecente : limite;

    const mapa = new Map(vinculos.map((v) => [`${v.record_type}:${v.record_id}`, v]));

    // O mesmo plantão pode estar registado mais de uma vez: só um evento o representa
    const porConteudo = new Map();
    for (const shift of shiftsBrutos.filter((s) => s.date)) {
      const chave = chaveDoPlantao(shift);
      const atual = porConteudo.get(chave);
      porConteudo.set(chave, atual ? preferirPlantao(atual, shift, mapa) : shift);
    }
    const shifts = apenasMeus([...porConteudo.values()], 'doctor_name');

    // Sincronizações simultâneas podem deixar mais de um vínculo por registo:
    // mantém o mais antigo e apaga os eventos extra no Google
    const porRegisto = new Map();
    for (const vinculo of vinculos) {
      const chave = `${vinculo.record_type}:${vinculo.record_id}`;
      const lista = porRegisto.get(chave) || [];
      lista.push(vinculo);
      porRegisto.set(chave, lista);
    }
    for (const [chave, lista] of porRegisto.entries()) {
      if (lista.length < 2) continue;
      const [manter, ...extras] = lista.sort((a, b) =>
        String(a.created_date || '').localeCompare(String(b.created_date || ''))
      );
      for (const extra of extras) {
        await removerEvento(accessToken, extra.google_event_id);
        await ignorarAusente(() => base44.asServiceRole.entities.CalendarSync.delete(extra.id));
      }
      mapa.set(chave, manter);
    }

    const eventos = await buscarEventos(
      accessToken,
      [...mapa.values()].map((v) => v.google_event_id)
    );

    // Eventos de plantão que já estão no Google sem vínculo no app: são reaproveitados
    // em vez de criar outro evento igual (era daqui que vinham as duplicidades)
    const eventosPlantao = await listarEventosPlantao(accessToken, inicio, fim);
    const vinculados = new Set([...mapa.values()].map((v) => v.google_event_id).filter(Boolean));
    const livres = new Map();
    for (const evento of eventosPlantao) {
      if (vinculados.has(evento.id)) continue;
      const chave = chaveDoEvento(evento);
      if (!chave) continue;
      const lista = livres.get(chave) || [];
      lista.push(evento);
      livres.set(chave, lista);
    }

    const gravarVinculo = async (tipo, recordId, eventoId, data, marca) => {
      const chave = `${tipo}:${recordId}`;
      const vinculo = mapa.get(chave);

      if (vinculo) {
        if (
          vinculo.google_event_id === eventoId &&
          vinculo.event_date === data &&
          (vinculo.record_updated || null) === (marca || null) &&
          !vinculo.removido_no_google
        ) {
          // Já está exatamente assim no Google: não reenvia
          return;
        }
        await ignorarAusente(() =>
          base44.asServiceRole.entities.CalendarSync.update(vinculo.id, {
            google_event_id: eventoId,
            event_date: data,
            record_updated: marca || null,
            removido_no_google: false,
          })
        );
        mapa.set(chave, {
          ...vinculo,
          google_event_id: eventoId,
          event_date: data,
          record_updated: marca || null,
          removido_no_google: false,
        });
      } else {
        const criado = await base44.asServiceRole.entities.CalendarSync.create({
          record_type: tipo,
          record_id: recordId,
          google_event_id: eventoId,
          event_date: data,
          record_updated: marca || null,
          removido_no_google: false,
        });
        mapa.set(chave, criado);
      }
    };

    const contadoresPlantoes = { created: 0, updated: 0, removed: 0, pulled: 0 };
    const contadoresCirurgias = { created: 0, updated: 0, removed: 0, pulled: 0 };

    const sincronizarPlantao = async (shift) => {
      const feito = { created: 0, updated: 0, removed: 0, pulled: 0 };
      const chave = `Shift:${shift.id}`;
      const vinculo = mapa.get(chave);
      // A versão garante que eventos antigos com horário errado sejam reenviados
      const marca = `${shift.updated_date || ''}|${VERSAO_EVENTO}`;

      if (shift.status === 'Cancelado') {
        if (vinculo) {
          await removerEvento(accessToken, vinculo.google_event_id);
          await ignorarAusente(() => base44.asServiceRole.entities.CalendarSync.delete(vinculo.id));
          mapa.delete(chave);
          feito.removed += 1;
        }
        return feito;
      }

      if (!vinculo) {
        const reaproveitado = (livres.get(chaveDoPlantao(shift)) || []).shift();
        if (reaproveitado) {
          const evento = await salvarEvento(accessToken, reaproveitado.id, eventoDoPlantao(shift));
          await gravarVinculo('Shift', shift.id, evento.id, shift.date, marca);
          feito.updated += 1;
          return feito;
        }
        const criado = await salvarEvento(accessToken, null, eventoDoPlantao(shift));
        await gravarVinculo('Shift', shift.id, criado.id, shift.date, marca);
        feito.created += 1;
        return feito;
      }

      const eventoGoogle = vinculo.google_event_id ? eventos.get(vinculo.google_event_id) : undefined;
      const apagadoNoGoogle =
        Boolean(vinculo.google_event_id) && (eventoGoogle === null || eventoGoogle?.status === 'cancelled');

      if (apagadoNoGoogle) {
        // Evento apagado no celular: o plantão passa a cancelado no app
        await base44.asServiceRole.entities.Shift.update(shift.id, { status: 'Cancelado' });
        await ignorarAusente(() => base44.asServiceRole.entities.CalendarSync.delete(vinculo.id));
        mapa.delete(chave);
        feito.pulled += 1;
        return feito;
      }

      const dataGoogle = dataDoEvento(eventoGoogle);
      const mudouNoApp = shift.date !== vinculo.event_date;
      const mudouNoGoogle = Boolean(dataGoogle) && dataGoogle !== vinculo.event_date;

      if (mudouNoGoogle && !mudouNoApp) {
        // Data alterada no Google Calendar e o app não mudou: traz para o app
        await base44.asServiceRole.entities.Shift.update(shift.id, { date: dataGoogle });
        await base44.asServiceRole.entities.CalendarSync.update(vinculo.id, {
          event_date: dataGoogle,
          alterado_no_google: true,
        });
        mapa.set(chave, { ...vinculo, event_date: dataGoogle });
        feito.pulled += 1;
        return feito;
      }

      if (vinculo.record_updated && vinculo.record_updated === marca) {
        // Sem alterações desde a última sincronização: nada a reenviar
        return feito;
      }

      const evento = await salvarEvento(accessToken, vinculo.google_event_id, eventoDoPlantao(shift));
      await gravarVinculo('Shift', shift.id, evento.id, shift.date, marca);
      if (evento.criado) feito.created += 1;
      else feito.updated += 1;
      return feito;
    };

    const resultadosPlantoes = await emParalelo(
      shifts.filter((shift) => shift.date),
      4,
      sincronizarPlantao
    );
    for (const feito of resultadosPlantoes) somar(contadoresPlantoes, feito);

    // Sobras: eventos de plantão que continuam sem vínculo e que já têm um evento
    // correspondente no app são cópias antigas e saem da agenda
    const chavesComPlantao = new Set(shifts.map(chaveDoPlantao));
    const sobras = [...livres.entries()]
      .filter(([chave]) => chavesComPlantao.has(chave))
      .flatMap(([, lista]) => lista);

    await emParalelo(sobras, 4, async (evento) => {
      await removerEvento(accessToken, evento.id);
      contadoresPlantoes.removed += 1;
    });

    const sincronizarCirurgia = async (cirurgia) => {
      const feito = { created: 0, updated: 0, removed: 0, pulled: 0 };
      const chave = `Procedimento:${cirurgia.id}`;
      const vinculo = mapa.get(chave);

      if (!vinculo) {
        const criado = await salvarEvento(accessToken, null, eventoDaCirurgia(cirurgia));
        await gravarVinculo('Procedimento', cirurgia.id, criado.id, cirurgia.data, cirurgia.updated_date);
        feito.created += 1;
        return feito;
      }

      const editadoNoApp = new Date(cirurgia.updated_date || 0) > new Date(vinculo.updated_date || 0);
      const eventoGoogle = vinculo.google_event_id ? eventos.get(vinculo.google_event_id) : undefined;
      const apagadoNoGoogle =
        Boolean(vinculo.google_event_id) && (eventoGoogle === null || eventoGoogle?.status === 'cancelled');

      if (apagadoNoGoogle && !editadoNoApp) {
        // Cirurgia removida do Google: não é recriada até ser editada no app
        if (!vinculo.removido_no_google) {
          await base44.asServiceRole.entities.CalendarSync.update(vinculo.id, {
            removido_no_google: true,
            google_event_id: '',
          });
          mapa.set(chave, { ...vinculo, removido_no_google: true, google_event_id: '' });
          feito.pulled += 1;
        }
        return feito;
      }

      // Cirurgia já removida do Google e sem edição no app: mantém fora da agenda
      if (vinculo.removido_no_google && !editadoNoApp) return feito;

      const dataGoogle = apagadoNoGoogle ? null : dataDoEvento(eventoGoogle);
      const mudouNoApp = cirurgia.data !== vinculo.event_date;
      const mudouNoGoogle = Boolean(dataGoogle) && dataGoogle !== vinculo.event_date;

      if (mudouNoGoogle && !mudouNoApp) {
        await base44.asServiceRole.entities.Procedimento.update(cirurgia.id, { data: dataGoogle });
        await base44.asServiceRole.entities.CalendarSync.update(vinculo.id, {
          event_date: dataGoogle,
          alterado_no_google: true,
        });
        mapa.set(chave, { ...vinculo, event_date: dataGoogle });
        feito.pulled += 1;
        return feito;
      }

      if (!apagadoNoGoogle && vinculo.record_updated && vinculo.record_updated === cirurgia.updated_date) {
        // Sem alterações desde a última sincronização: nada a reenviar
        return feito;
      }

      const evento = await salvarEvento(
        accessToken,
        apagadoNoGoogle ? null : vinculo.google_event_id,
        eventoDaCirurgia(cirurgia)
      );
      await gravarVinculo('Procedimento', cirurgia.id, evento.id, cirurgia.data, cirurgia.updated_date);
      if (evento.criado) feito.created += 1;
      else feito.updated += 1;
      return feito;
    };

    const resultadosCirurgias = await emParalelo(
      cirurgias.filter((cirurgia) => cirurgia.data),
      4,
      sincronizarCirurgia
    );
    for (const feito of resultadosCirurgias) somar(contadoresCirurgias, feito);

    const ativos = new Set([
      ...shifts.map((shift) => `Shift:${shift.id}`),
      ...cirurgias.map((cirurgia) => `Procedimento:${cirurgia.id}`),
    ]);

    const obsoletos = [...mapa.values()].filter((vinculo) => {
      const data = vinculo.event_date || '';
      if (data < inicio || data > fim) return false;
      return !ativos.has(`${vinculo.record_type}:${vinculo.record_id}`);
    });

    await emParalelo(obsoletos, 4, async (vinculo) => {
      await removerEvento(accessToken, vinculo.google_event_id);
      await ignorarAusente(() => base44.asServiceRole.entities.CalendarSync.delete(vinculo.id));
      if (vinculo.record_type === 'Shift') contadoresPlantoes.removed += 1;
      else contadoresCirurgias.removed += 1;
    });

    return Response.json({
      connected: true,
      shifts: contadoresPlantoes,
      surgeries: contadoresCirurgias,
      synced_at: new Date().toISOString(),
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}