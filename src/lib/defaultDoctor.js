import { normalizarNome } from '@/lib/shiftFilters';

export const MEDICO_PADRAO = 'CLAUDIO';

export const idMedicoPadrao = (doctors = []) =>
  doctors.find((d) => normalizarNome(d.full_name) === MEDICO_PADRAO)?.id || 'all';

// Médico que corresponde ao utilizador com sessão iniciada: nome completo igual
// ou, quando só o primeiro nome existe na lista, o primeiro nome.
export const medicoDoUsuario = (user, doctors = []) => {
  const nome = normalizarNome(user?.full_name);
  if (!nome) return null;

  const exato = doctors.find((d) => normalizarNome(d.full_name) === nome);
  if (exato) return exato.full_name;

  const primeiro = nome.split(' ')[0];
  const porPrimeiroNome = doctors.filter((d) => normalizarNome(d.full_name).split(' ')[0] === primeiro);
  return porPrimeiroNome.length === 1 ? porPrimeiroNome[0].full_name : null;
};