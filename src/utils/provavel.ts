import { Lancamento } from '../types';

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
  return Number((l.valor - getProvavelReimbursementValue(l)).toFixed(2));
}
