import { Lancamento } from '../types';

export function isProvavelLancamento(l: Pick<Lancamento, 'tipo'>): boolean {
  return l.tipo === 'despesa_provavel' || l.tipo === 'receita_provavel';
}

export function getProvavelReimbursementValue(l: Lancamento): number {
  if (!l.isShared || !l.participantes || l.participantes.length === 0) return 0;
  const totalReimb = l.participantes.reduce((sum, p) => {
    if (!p.nome || !p.nome.trim()) return sum;
    const share = p.isPorcentagem
      ? Number((l.valor * (p.valor / 100)).toFixed(2))
      : p.valor;
    return sum + (isNaN(share) ? 0 : share);
  }, 0);
  return Number(totalReimb.toFixed(2));
}

export function getProvavelEffectiveValue(l: Lancamento): number {
  const reimb = getProvavelReimbursementValue(l);
  if (l.tipo === 'receita_provavel') {
    return Number((l.valor + reimb).toFixed(2));
  }
  return Number((l.valor - reimb).toFixed(2));
}

/**
 * Signed impact of an indefinite transaction on the forecast balance:
 * + for receita_provavel (inflow), - for despesa_provavel (outflow).
 */
export function getProvavelBalanceDelta(l: Lancamento): number {
  const effective = getProvavelEffectiveValue(l);
  return l.tipo === 'receita_provavel' ? effective : -effective;
}
