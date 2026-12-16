import React, { useState, useEffect } from 'react';
import { Conta, Cartao, Categoria, Lancamento } from '../types';
import { X, Calendar, Check, Wallet, CreditCard, ArrowRight, Share2, Users, Percent, Trash2, Plus, Info, Pin } from 'lucide-react';
import { ParticipanteDespesa } from '../types';

import { formatCurrency, parseCurrencyInput, formatCurrencyInput } from '../utils/currency';
import { getLancamentoPrimaryDate } from '../utils/dateUtils';

interface EditLancamentoModalProps {
  isOpen: boolean;
  onClose: () => void;
  lancamento: Lancamento | null;
  lancamentos?: Lancamento[];
  contas: Conta[];
  cartoes: Cartao[];
  categorias: Categoria[];
  onSave: (id: string, updatedFields: Partial<Lancamento>, mode: 'este' | 'futuros' | 'todos') => void;
}

export function EditLancamentoModal({
  isOpen,
  onClose,
  lancamento,
  lancamentos,
  contas,
  cartoes,
  categorias,
  onSave
}: EditLancamentoModalProps) {
  const [valor, setValor] = useState<string>('');
  const [recebidoPagoEfetivado, setRecebidoPagoEfetivado] = useState<boolean>(true);
  const [estorno, setEstorno] = useState<boolean>(false);
  const [data, setData] = useState<string>('');
  const [descricao, setDescricao] = useState<string>('');
  const [categoriaId, setCategoriaId] = useState<string>('');
  const [contaId, setContaId] = useState<string>('');
  const [paraContaId, setParaContaId] = useState<string>('');
  const [cartaoId, setCartaoId] = useState<string>('');
  
  // Shared Expense
  const [isShared, setIsShared] = useState<boolean>(false);
  const [showSharedInfo, setShowSharedInfo] = useState<boolean>(false);
  const [participantes, setParticipantes] = useState<ParticipanteDespesa[]>([]);
  
  // Probable Expense payment method & Fixar
  const [provavelDestino, setProvavelDestino] = useState<'conta' | 'cartao'>('conta');
  const [fixar, setFixar] = useState<boolean>(false);

  // Show save choice sub-screen
  const [showSaveOptions, setShowSaveOptions] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen && lancamento) {
      setValor(formatCurrency(lancamento.valor));
      setRecebidoPagoEfetivado(lancamento.recebidoPagoEfetivado);
      setEstorno(lancamento.estorno || false);
      setData(getLancamentoPrimaryDate(lancamento, lancamentos));
      setDescricao(lancamento.descricao);
      setCategoriaId(lancamento.categoriaId || '');
      setContaId(lancamento.contaId || (contas.find(c => c.isMain)?.id || contas[0]?.id || ''));
      setParaContaId(lancamento.paraContaId || '');
      setCartaoId(lancamento.cartaoId || (cartoes[0]?.id || ''));
      setProvavelDestino(lancamento.cartaoId ? 'cartao' : 'conta');
      setFixar(Boolean(lancamento.fixar));
      setIsShared(lancamento.isShared || false);
      setParticipantes(lancamento.participantes || []);
      setShowSaveOptions(false);
    }
  }, [isOpen, lancamento]);

  if (!isOpen || !lancamento) return null;

  const isIncome = lancamento.tipo === 'receita';
  const isCard = lancamento.tipo === 'despesa_cartao';
  const isTransf = lancamento.tipo === 'transferencia';
  const isExpense = lancamento.tipo === 'despesa';
  const isDespesaProvavel = lancamento.tipo === 'despesa_provavel';
  const isReceitaProvavel = lancamento.tipo === 'receita_provavel';
  const isProvavel = isDespesaProvavel || isReceitaProvavel;
  const isCofDep = lancamento.tipo === 'deposito_cofrinho';
  const isCofRet = lancamento.tipo === 'retirada_cofrinho';

  const filteredCategorias = categorias;

  const handlePreSave = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedValor = parseCurrencyInput(valor);
    if (isNaN(parsedValor) || parsedValor <= 0) {
      window.showToast?.('Por favor, digite um valor válido.', 'erro');
      return;
    }
    if (!descricao.trim()) {
      window.showToast?.('Por favor, insira uma descrição.', 'erro');
      return;
    }

    if (isShared && participantes.length === 0) {
      window.showToast?.(
        isIncome || isReceitaProvavel
          ? 'Por favor, adicione ao menos um participante para o reembolso.'
          : 'Por favor, adicione ao menos um participante para a despesa compartilhada.',
        'erro'
      );
      return;
    }
    
    // Se o lançamento pertencer a um grupo, mostra as opções de salvamento. Caso contrário, salva direto.
    if (lancamento && lancamento.grupoId) {
      setShowSaveOptions(true);
    } else {
      handleExecuteSave('este');
    }
  };

  const handleExecuteSave = (mode: 'este' | 'futuros' | 'todos') => {
    const parsedValor = parseCurrencyInput(valor);
    
    let finalParticipantes = participantes;
    if (isShared) {
      finalParticipantes = participantes.map(p => {
        if (p.rawValor && p.rawValor.includes('/')) {
          const parts = p.rawValor.split('/');
          if (parts.length === 2) {
            const num = parseCurrencyInput(parts[0]);
            const den = parseCurrencyInput(parts[1]);
            if (!isNaN(num) && !isNaN(den) && den !== 0) {
              if (p.isPorcentagem) {
                return { ...p, valor: 100 * (num / den) };
              } else {
                return { ...p, valor: parsedValor * (num / den) };
              }
            }
          }
        }
        return p;
      });
    }

    const updated: Partial<Lancamento> = {
      valor: parsedValor,
      descricao: descricao.trim(),
      data: isProvavel ? '' : data,
      recebidoPagoEfetivado: isProvavel ? false : recebidoPagoEfetivado,
      isShared,
      participantes: isShared ? finalParticipantes : undefined
    };

    if (isIncome || isExpense) {
      updated.categoriaId = categoriaId;
      updated.contaId = contaId;
    } else if (isProvavel) {
      updated.categoriaId = categoriaId;
      updated.fixar = fixar;
      updated.fixoRecorrente = false;
      updated.parcelado = false;
      const hadNoSeparateOriginal =
        lancamento.valorOriginal === undefined ||
        Math.abs(lancamento.valorOriginal - lancamento.valor) < 0.001;
      const valorWasEdited = Math.abs(parsedValor - lancamento.valor) >= 0.001;
      if (valorWasEdited && hadNoSeparateOriginal) {
        updated.valorOriginal = parsedValor;
      } else {
        updated.valorOriginal = lancamento.valorOriginal !== undefined ? lancamento.valorOriginal : parsedValor;
      }
      if (isDespesaProvavel && provavelDestino === 'cartao' && cartaoId) {
        updated.cartaoId = cartaoId;
        updated.contaId = undefined;
      } else {
        updated.contaId = contaId || undefined;
        updated.cartaoId = undefined;
      }
    } else if (isCard) {
      updated.categoriaId = categoriaId;
      updated.cartaoId = cartaoId;
      updated.estorno = estorno;
    } else if (isTransf) {
      updated.contaId = contaId;
      updated.paraContaId = paraContaId;
    }

    onSave(lancamento.id, updated, mode);
    onClose();
  };

  const addParticipante = () => {
    setParticipantes([...participantes, { nome: '', valor: 0, isPorcentagem: false }]);
  };

  const updateParticipante = (index: number, fields: Partial<ParticipanteDespesa>) => {
    const updated = [...participantes];
    updated[index] = { ...updated[index], ...fields };
    setParticipantes(updated);
  };

  const removeParticipante = (index: number) => {
    setParticipantes(participantes.filter((_, i) => i !== index));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs" id="edit-lancamento-modal">
      <div className="w-full max-w-lg bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] rounded-[24px] overflow-hidden flex flex-col focus:outline-hidden">
        
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-[var(--bg-tertiary)]">
          <div>
            <span className="text-[10px] font-bold text-[var(--text-discreto)] uppercase tracking-wider">Edição de Lançamento</span>
            <h3 className="text-sm font-extrabold text-[var(--text-general)]">
              {isIncome && 'Editar Receita'}
              {isExpense && 'Editar Despesa'}
              {isProvavel && 'Editar Despesa Indefinida'}
              {isCard && 'Editar Lançamento Cartão'}
              {isTransf && 'Editar Transferência'}
              {isCofDep && 'Editar Depósito em Reserva'}
              {isCofRet && 'Editar Retirada de Reserva'}
            </h3>
          </div>
          <button 
            onClick={onClose}
            className="p-1.5 hover:bg-[var(--bg-app)] text-[var(--text-discreto)] hover:text-[var(--text-general)] rounded-full transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {!showSaveOptions ? (
          <form onSubmit={handlePreSave} className="p-6 space-y-5 overflow-y-auto max-h-[75vh]">
            {/* Value Row */}
            <div className="flex items-center justify-between gap-4">
              <div className="flex-1">
                <span className="text-[10px] font-semibold text-[var(--text-discreto)] block mb-1">VALOR (R$)</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={valor}
                  onChange={(e) => setValor(formatCurrencyInput(e.target.value))}
                  placeholder="0,00"
                  className="w-full text-3xl font-bold bg-transparent text-[var(--text-general)] focus:outline-hidden border-b border-dashed border-[var(--bg-secondary)] pb-1"
                />
              </div>

              {/* Status toggles */}
              <div className="text-right">
                {isIncome && (
                  <>
                    <span className="text-[10px] font-semibold text-[var(--text-discreto)] block mb-1">RECEBIDO</span>
                    <button
                      type="button"
                      onClick={() => setRecebidoPagoEfetivado(!recebidoPagoEfetivado)}
                      className={`toggle-switch rounded-full transition-colors ${
                        recebidoPagoEfetivado ? 'bg-[#00cc52]' : 'bg-[var(--bg-tertiary)]'
                      }`}
                    >
                      <span
                        className={`absolute top-[2px] left-[2px] w-5 h-5 bg-white rounded-full transition-transform ${
                          recebidoPagoEfetivado ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </>
                )}

                {isExpense && (
                  <>
                    <span className="text-[10px] font-semibold text-[var(--text-discreto)] block mb-1">PAGO</span>
                    <button
                      type="button"
                      onClick={() => setRecebidoPagoEfetivado(!recebidoPagoEfetivado)}
                      className={`toggle-switch rounded-full transition-colors ${
                        recebidoPagoEfetivado ? 'bg-[#d03c4d]' : 'bg-[var(--bg-tertiary)]'
                      }`}
                    >
                      <span
                        className={`absolute top-[2px] left-[2px] w-5 h-5 bg-white rounded-full transition-transform ${
                          recebidoPagoEfetivado ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </>
                )}

                {isCard && (
                  <>
                    <span className="text-[10px] font-semibold text-[var(--text-discreto)] block mb-1">ESTORNO</span>
                    <button
                      type="button"
                      onClick={() => setEstorno(!estorno)}
                      className={`toggle-switch rounded-full transition-colors ${
                        estorno ? 'bg-[#ed793a]' : 'bg-[var(--bg-tertiary)]'
                      }`}
                    >
                      <span
                        className={`absolute top-[2px] left-[2px] w-5 h-5 bg-white rounded-full transition-transform ${
                          estorno ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </>
                )}

                {isCard && lancamento.fixoRecorrente && (
                  <>
                    <span className="text-[10px] font-semibold text-[var(--text-discreto)] block mb-1">EFETIVADO</span>
                    <button
                      type="button"
                      onClick={() => setRecebidoPagoEfetivado(!recebidoPagoEfetivado)}
                      className={`toggle-switch rounded-full transition-colors ${
                        recebidoPagoEfetivado ? 'bg-[#d03c4d]' : 'bg-[var(--bg-tertiary)]'
                      }`}
                    >
                      <span
                        className={`absolute top-[2px] left-[2px] w-5 h-5 bg-white rounded-full transition-transform ${
                          recebidoPagoEfetivado ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </>
                )}

                {isTransf && (
                  <>
                    <span className="text-[10px] font-semibold text-[var(--text-discreto)] block mb-1">EFETIVADO</span>
                    <button
                      type="button"
                      onClick={() => setRecebidoPagoEfetivado(!recebidoPagoEfetivado)}
                      className={`toggle-switch rounded-full transition-colors ${
                        recebidoPagoEfetivado ? 'bg-[#1c7ae4]' : 'bg-[var(--bg-tertiary)]'
                      }`}
                    >
                      <span
                        className={`absolute top-[2px] left-[2px] w-5 h-5 bg-white rounded-full transition-transform ${
                          recebidoPagoEfetivado ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </>
                )}
                {isProvavel && (
                  <span className={`inline-block px-2.5 py-1 rounded-[10px] text-[10px] font-extrabold uppercase tracking-wider ${
                    isReceitaProvavel ? 'bg-[#00a2ff]/15 text-[#00a2ff]' : 'bg-[#6c00ff]/15 text-[#6c00ff]'
                  }`}>
                    {isReceitaProvavel ? 'Receita Indefinida' : 'Despesa Indefinida'}
                  </span>
                )}
              </div>
            </div>

            {/* Description */}
            <div>
              <label className="text-[10px] font-bold text-[var(--text-discreto)] uppercase tracking-wider block mb-1.5">Descrição</label>
              <input
                type="text"
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                placeholder="Ex: Almoço, Salário, Internet..."
                className="w-full py-2.5 px-3 bg-[var(--bg-app)] border border-[var(--bg-tertiary)] rounded-[14px] text-xs text-[var(--text-general)] focus:outline-hidden"
              />
            </div>

            {/* Category selection (not for Transferencia) */}
            {!isTransf && (
              <div>
                <label className="text-[10px] font-bold text-[var(--text-discreto)] uppercase tracking-wider block mb-1.5">Categoria</label>
                <div className="flex gap-1.5 overflow-x-auto pb-1 text-[11px] font-bold">
                  {filteredCategorias.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategoriaId(cat.id)}
                      className={`px-3 py-1.5 rounded-[10px] border transition-colors shrink-0 ${
                        categoriaId === cat.id
                          ? 'bg-[var(--bg-secondary)] text-white border-[var(--bg-secondary)]'
                          : 'bg-[var(--bg-app)] border-[var(--bg-tertiary)] text-[var(--text-discreto)] hover:text-[var(--text-general)]'
                      }`}
                    >
                      {cat.nome}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Probable Expense Destination Selector (Conta or Cartao - only for Despesa Indefinida) */}
            {isDespesaProvavel && (
              <div className="space-y-3">
                <div>
                  <label className="text-[10px] font-bold text-[var(--text-discreto)] uppercase tracking-wider block mb-1.5">
                    Forma de Pagamento Prevista
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setProvavelDestino('conta')}
                      className={`py-2 px-3 rounded-[12px] text-xs font-bold flex items-center justify-center gap-1.5 border transition-all cursor-pointer ${
                        provavelDestino === 'conta'
                          ? 'bg-[#6c00ff] border-[#6c00ff] text-white'
                          : 'bg-[var(--bg-app)] border-[var(--bg-tertiary)] text-[var(--text-discreto)] hover:text-[var(--text-general)]'
                      }`}
                    >
                      <Wallet size={14} />
                      <span>Conta Bancária</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setProvavelDestino('cartao')}
                      className={`py-2 px-3 rounded-[12px] text-xs font-bold flex items-center justify-center gap-1.5 border transition-all cursor-pointer ${
                        provavelDestino === 'cartao'
                          ? 'bg-[#6c00ff] border-[#6c00ff] text-white'
                          : 'bg-[var(--bg-app)] border-[var(--bg-tertiary)] text-[var(--text-discreto)] hover:text-[var(--text-general)]'
                      }`}
                    >
                      <CreditCard size={14} />
                      <span>Cartão de Crédito</span>
                    </button>
                  </div>
                </div>

                {provavelDestino === 'conta' ? (
                  <div>
                    <label className="text-[10px] font-bold text-[var(--text-discreto)] uppercase tracking-wider block mb-1.5">
                      Conta Bancária
                    </label>
                    <div className="grid grid-cols-2 gap-1.5 text-[11px] font-bold">
                      {contas.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setContaId(c.id)}
                          className={`py-2 px-2.5 rounded-[12px] border text-left flex items-center gap-1.5 transition-all truncate ${
                            contaId === c.id
                              ? 'bg-[var(--bg-primary)] border-[#6c00ff] text-[var(--text-general)] shadow-xs'
                              : 'bg-[var(--bg-app)] border-[var(--bg-tertiary)] text-[var(--text-discreto)] hover:text-[var(--text-general)]'
                          }`}
                        >
                          <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: c.cor }} />
                          <span className="truncate">{c.nome}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="text-[10px] font-bold text-[var(--text-discreto)] uppercase tracking-wider block mb-1.5">
                      Cartão de Crédito
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-[11px] font-bold">
                      {cartoes.map((card) => (
                        <button
                          key={card.id}
                          type="button"
                          onClick={() => setCartaoId(card.id)}
                          className={`py-2 px-2.5 rounded-[12px] border text-left flex items-center gap-1.5 transition-all truncate ${
                            cartaoId === card.id
                              ? 'bg-[var(--bg-primary)] border-[#6c00ff] text-[var(--text-general)] shadow-xs'
                              : 'bg-[var(--bg-app)] border-[var(--bg-tertiary)] text-[var(--text-discreto)] hover:text-[var(--text-general)]'
                          }`}
                        >
                          <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: card.cor }} />
                          <span className="truncate">{card.nome}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Fixar Toggle for both Despesa Indefinida and Receita Indefinida */}
            {isProvavel && (
              <div className="pt-2 border-t border-[var(--bg-tertiary)] space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-start gap-2">
                    <Pin size={16} className={`${isReceitaProvavel ? 'text-[#00a2ff]' : 'text-[#6c00ff]'} shrink-0 mt-0.5`} />
                    <div>
                      <span className="text-sm font-semibold text-[var(--text-general)] block">Fixar</span>
                      <span className="text-xs text-[var(--text-discreto)]">
                        Repetir automaticamente com o valor original sempre que for finalizado
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFixar(!fixar)}
                    className={`toggle-switch rounded-full transition-colors shrink-0 ${
                      fixar
                        ? (isReceitaProvavel ? 'bg-[#00a2ff]' : 'bg-[#6c00ff]')
                        : 'bg-[var(--bg-tertiary)]'
                    }`}
                  >
                    <span
                      className={`absolute top-[2px] left-[2px] w-5 h-5 bg-white rounded-full transition-transform ${
                        fixar ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
                {fixar && lancamento.valorOriginal !== undefined && Math.abs(lancamento.valorOriginal - (parseCurrencyInput(valor) || 0)) >= 0.01 && (
                  <p className={`text-[11px] font-bold rounded-[10px] px-3 py-1.5 border ${
                    isReceitaProvavel
                      ? 'text-[#00a2ff] bg-[#00a2ff]/10 border-[#00a2ff]/20'
                      : 'text-[#6c00ff] bg-[#6c00ff]/10 border-[#6c00ff]/20'
                  }`}>
                    Valor original ao repetir: R$ {formatCurrency(lancamento.valorOriginal)}
                  </p>
                )}
              </div>
            )}

            {/* Account / Card selectors */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Account from (or normal Account) */}
              {(isIncome || isExpense || isTransf || isReceitaProvavel) && (
                <div>
                  <label className="text-[10px] font-bold text-[var(--text-discreto)] uppercase tracking-wider block mb-1.5">
                    {isTransf ? 'Conta de Origem' : 'Conta Bancária'}
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] font-bold">
                    {contas.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setContaId(c.id)}
                        className={`py-2 px-2.5 rounded-[12px] border text-left flex items-center gap-1.5 transition-all truncate ${
                          contaId === c.id
                            ? 'bg-[var(--bg-primary)] border-[var(--text-general)] text-[var(--text-general)] shadow-xs'
                            : 'bg-[var(--bg-app)] border-[var(--bg-tertiary)] text-[var(--text-discreto)] hover:text-[var(--text-general)]'
                        }`}
                      >
                        <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: c.cor }} />
                        <span className="truncate">{c.nome}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Account to (Transfer) */}
              {isTransf && (
                <div>
                  <label className="text-[10px] font-bold text-[var(--text-discreto)] uppercase tracking-wider block mb-1.5">
                    Conta de Destino
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] font-bold">
                    {contas.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setParaContaId(c.id)}
                        className={`py-2 px-2.5 rounded-[12px] border text-left flex items-center gap-1.5 transition-all truncate ${
                          paraContaId === c.id
                            ? 'bg-[var(--bg-primary)] border-[var(--text-general)] text-[var(--text-general)] shadow-xs'
                            : 'bg-[var(--bg-app)] border-[var(--bg-tertiary)] text-[var(--text-discreto)] hover:text-[var(--text-general)]'
                        }`}
                      >
                        <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: c.cor }} />
                        <span className="truncate">{c.nome}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Card selector */}
              {isCard && (
                <div className="sm:col-span-2">
                  <label className="text-[10px] font-bold text-[var(--text-discreto)] uppercase tracking-wider block mb-1.5">
                    Cartão de Crédito
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-[11px] font-bold">
                    {cartoes.map((card) => (
                      <button
                        key={card.id}
                        type="button"
                        onClick={() => setCartaoId(card.id)}
                        className={`py-2 px-2.5 rounded-[12px] border text-left flex items-center gap-1.5 transition-all truncate ${
                          cartaoId === card.id
                            ? 'bg-[var(--bg-primary)] border-[var(--text-general)] text-[var(--text-general)] shadow-xs'
                            : 'bg-[var(--bg-app)] border-[var(--bg-tertiary)] text-[var(--text-discreto)] hover:text-[var(--text-general)]'
                        }`}
                      >
                        <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: card.cor }} />
                        <span className="truncate">{card.nome}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Date Selection (hidden for Despesa Provável) */}
            {!isProvavel && (
              <div>
                <label className="text-[10px] font-bold text-[var(--text-discreto)] uppercase tracking-wider block mb-1.5">Data</label>
                <div className="relative">
                  <Calendar size={14} className="absolute left-3 top-3 text-[var(--text-discreto)]" />
                  <input
                    type="date"
                    value={data}
                    onChange={(e) => setData(e.target.value)}
                    className="w-full py-2 pl-9 pr-4 bg-[var(--bg-app)] border border-[var(--bg-tertiary)] rounded-[14px] text-xs text-[var(--text-general)] focus:outline-hidden"
                  />
                </div>
              </div>
            )}

            {/* Shared / Reimbursement Toggle */}
            {(isExpense || isCard || isIncome || isProvavel) && (
              <div className="border-t border-[var(--bg-tertiary)] pt-4 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Share2 size={18} className="text-[#ff006c]" />
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-semibold text-[var(--text-general)]">
                          {(isIncome || isReceitaProvavel) ? 'Reembolso' : 'Despesa Compartilhada'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowSharedInfo(!showSharedInfo)}
                          className={`p-1 rounded-full transition-all cursor-pointer ${
                            showSharedInfo 
                              ? 'text-[#ff006c] bg-[#ff006c]/10' 
                              : 'text-[var(--text-discreto)] hover:text-[#ff006c] hover:bg-[#ff006c]/10'
                          }`}
                          title="Ajuda / Informações"
                        >
                          <Info size={14} />
                        </button>
                      </div>
                      <span className="text-xs text-[var(--text-discreto)]">
                        {(isIncome || isReceitaProvavel)
                          ? 'Atribuir ou abater reembolso de um participante' 
                          : 'Dividir esta despesa com outras pessoas'}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsShared(!isShared)}
                    className={`toggle-switch rounded-full transition-colors ${
                      isShared ? 'bg-[#ff006c]' : 'bg-[var(--bg-tertiary)]'
                    }`}
                  >
                    <span
                      className={`absolute top-[2px] left-[2px] w-5 h-5 bg-white rounded-full transition-transform ${
                        isShared ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {isShared && (
                  <div className="space-y-3 pt-2">
                    {showSharedInfo && (
                      <div className="bg-[#ff006c]/5 border border-[#ff006c]/10 rounded-xl p-3 text-xs text-[var(--text-general)] space-y-2 transition-all">
                        <div className="flex items-center gap-2 font-bold text-[#ff006c]">
                          <Info size={14} />
                          <span>Instruções de Preenchimento</span>
                        </div>
                        <div className="space-y-1.5 text-[10px] leading-relaxed text-[var(--text-discreto)]">
                          <p>
                            <strong className="text-[#ff006c]">💰 Valor Direto (R$):</strong> Digite um valor numérico fixo para o participante (ex: <code className="bg-[#ff006c]/10 text-[#ff006c] px-1 py-0.2 rounded font-mono">15,50</code>).
                          </p>
                          <p>
                            <strong className="text-[#ff006c]">📊 Porcentagem (%):</strong> Altere a unidade para <span className="font-bold text-[#ff006c]">%</span> e insira o percentual do total (ex: <code className="bg-[#ff006c]/10 text-[#ff006c] px-1 py-0.2 rounded font-mono">50</code> para 50%).
                          </p>
                          <p>
                            <strong className="text-[#ff006c]">🧮 Frações Dinâmicas:</strong> Com a unidade em <span className="font-bold text-[#ff006c]">R$</span>, você pode digitar frações como <code className="bg-[#ff006c]/10 text-[#ff006c] px-1 py-0.2 rounded font-mono">1/3</code>, <code className="bg-[#ff006c]/10 text-[#ff006c] px-1 py-0.2 rounded font-mono">2/5</code> etc. O aplicativo dividirá automaticamente o valor total do lançamento pela fração inserida.
                          </p>
                        </div>
                      </div>
                    )}

                    {participantes.map((p, idx) => (
                      <div key={`part-edit-${idx}`} className="bg-[var(--bg-app)] p-3 rounded-xl border border-[var(--bg-tertiary)] space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold text-[var(--text-discreto)] uppercase tracking-wider">Participante {idx + 1}</span>
                          <button 
                            type="button" 
                            onClick={() => removeParticipante(idx)}
                            className="text-red-500 hover:bg-red-500/10 p-1 rounded-lg transition-colors"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                        
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <input
                              type="text"
                              placeholder="Nome do participante"
                              value={p.nome}
                              onChange={(e) => updateParticipante(idx, { nome: e.target.value })}
                              className="w-full py-2 px-3 bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] rounded-lg text-xs text-[var(--text-general)] focus:outline-hidden"
                            />
                          </div>
                          <div className="flex gap-2">
                            <div className="relative flex-1">
                              <input
                                type="text"
                                placeholder="Valor, Fração ou % (ex: 1/3)"
                                value={p.rawValor !== undefined ? p.rawValor : (p.valor || '')}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  let parsedValor = 0;
                                  if (val.includes('/')) {
                                    const parts = val.split('/');
                                    if (parts.length === 2) {
                                      const num = parseCurrencyInput(parts[0]);
                                      const den = parseCurrencyInput(parts[1]);
                                      if (!isNaN(num) && !isNaN(den) && den !== 0) {
                                        if (p.isPorcentagem) {
                                          parsedValor = 100 * (num / den);
                                        } else {
                                          const total = parseCurrencyInput(valor);
                                          parsedValor = total * (num / den);
                                        }
                                      }
                                    }
                                  } else {
                                    parsedValor = parseCurrencyInput(val);
                                  }
                                  updateParticipante(idx, { valor: parsedValor, rawValor: val });
                                }}
                                className="w-full py-2 px-3 pr-20 bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] rounded-lg text-xs text-[var(--text-general)] focus:outline-hidden"
                              />
                              {p.isPorcentagem ? (
                                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-[#ff006c]">
                                  {(() => {
                                    if (p.rawValor && p.rawValor.includes('/')) {
                                      const parts = p.rawValor.split('/');
                                      if (parts.length === 2) {
                                        const num = parseCurrencyInput(parts[0]);
                                        const den = parseCurrencyInput(parts[1]);
                                        if (!isNaN(num) && !isNaN(den) && den !== 0) {
                                          return formatCurrency(parseCurrencyInput(valor) * (num / den));
                                        }
                                      }
                                    }
                                    return formatCurrency(parseCurrencyInput(valor) * (p.valor / 100));
                                  })()}
                                </span>
                              ) : (p.rawValor && p.rawValor.includes('/')) ? (
                                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-[#ff006c]">
                                  {(() => {
                                     const parts = p.rawValor.split('/');
                                     if (parts.length === 2) {
                                       const num = parseCurrencyInput(parts[0]);
                                       const den = parseCurrencyInput(parts[1]);
                                       if (!isNaN(num) && !isNaN(den) && den !== 0) {
                                         return formatCurrency(parseCurrencyInput(valor) * (num / den));
                                       }
                                     }
                                     return '';
                                  })()}
                                </span>
                              ) : null}
                            </div>
                            <div className="flex bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] rounded-lg p-0.5 gap-0.5">
                              <button
                                type="button"
                                onClick={() => {
                                  let newValor = p.valor;
                                  if (p.rawValor && p.rawValor.includes('/')) {
                                    const parts = p.rawValor.split('/');
                                    if (parts.length === 2) {
                                      const num = parseFloat(parts[0].replace(',', '.'));
                                      const den = parseFloat(parts[1].replace(',', '.'));
                                      if (!isNaN(num) && !isNaN(den) && den !== 0) {
                                        const total = parseFloat(valor.replace(',', '.')) || 0;
                                        newValor = total * (num / den);
                                      }
                                    }
                                  } else if (p.rawValor) {
                                    newValor = parseFloat(p.rawValor.replace(',', '.')) || 0;
                                  }
                                  updateParticipante(idx, { isPorcentagem: false, valor: newValor });
                                }}
                                className={`px-2.5 py-1.5 rounded-md text-[10px] font-bold transition-all ${
                                  !p.isPorcentagem 
                                    ? 'bg-[#ff006c] text-white shadow-xs' 
                                    : 'text-[var(--text-discreto)] hover:bg-[var(--bg-tertiary)]'
                                }`}
                              >
                                R$
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  let newValor = p.valor;
                                  if (p.rawValor && p.rawValor.includes('/')) {
                                    const parts = p.rawValor.split('/');
                                    if (parts.length === 2) {
                                      const num = parseFloat(parts[0].replace(',', '.'));
                                      const den = parseFloat(parts[1].replace(',', '.'));
                                      if (!isNaN(num) && !isNaN(den) && den !== 0) {
                                        newValor = 100 * (num / den);
                                      }
                                    }
                                  } else if (p.rawValor) {
                                    newValor = parseFloat(p.rawValor.replace(',', '.')) || 0;
                                  }
                                  updateParticipante(idx, { isPorcentagem: true, valor: newValor });
                                }}
                                className={`px-3 py-1.5 rounded-md text-[10px] font-bold transition-all ${
                                  p.isPorcentagem 
                                    ? 'bg-[#ff006c] text-white shadow-xs' 
                                    : 'text-[var(--text-discreto)] hover:bg-[var(--bg-tertiary)]'
                                }`}
                              >
                                %
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                    
                    <button
                      type="button"
                      onClick={addParticipante}
                      className="w-full py-2.5 border border-dashed border-[var(--bg-tertiary)] rounded-xl text-[#ff006c] flex items-center justify-center gap-2 hover:bg-[#ff006c]/5 transition-all text-xs font-bold"
                    >
                      <Plus size={16} /> Adicionar Participante
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Save Button */}
            <div className="pt-2">
              <button
                type="submit"
                className={`w-full py-3 hover:opacity-90 text-white text-xs font-bold rounded-[14px] transition-all cursor-pointer flex items-center justify-center gap-2 ${
                  isIncome
                    ? 'bg-[#00cc52]'
                    : isExpense
                    ? 'bg-[#d03c4d]'
                    : isCard
                    ? 'bg-[#ed793a]'
                    : isReceitaProvavel
                    ? 'bg-[#00a2ff]'
                    : isDespesaProvavel
                    ? 'bg-[#6c00ff]'
                    : 'bg-[#1c7ae4]'
                }`}
              >
                <Check size={16} className="stroke-[2.5]" />
                <span>Salvar Alterações</span>
              </button>
            </div>
          </form>
        ) : (
          /* Save choices screen as requested by user */
          <div className="p-6 space-y-5 text-center">
            <div className="py-2">
              <span className="w-12 h-12 rounded-full bg-blue-500/10 text-blue-500 flex items-center justify-center mx-auto mb-3">
                <ArrowRight size={22} className="stroke-[2.5]" />
              </span>
              <h4 className="text-sm font-bold text-[var(--text-general)]">Como deseja salvar estas alterações?</h4>
              <p className="text-[11px] text-[var(--text-discreto)] mt-1 max-w-sm mx-auto">
                Este lançamento pode fazer parte de um grupo recorrente ou parcelado. Escolha o escopo da atualização.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2.5 pt-1">
              <button
                onClick={() => handleExecuteSave('este')}
                className="w-full py-3 bg-[var(--bg-app)] hover:bg-[var(--bg-tertiary)] border border-[var(--bg-tertiary)] text-[var(--text-general)] text-xs font-bold rounded-[14px] transition-all cursor-pointer flex flex-col items-center justify-center gap-0.5 p-3"
              >
                <span className={`font-extrabold text-sm ${
                  isIncome
                    ? 'text-[#00cc52]'
                    : isExpense
                    ? 'text-[#d03c4d]'
                    : isCard
                    ? 'text-[#ed793a]'
                    : 'text-[#1c7ae4]'
                }`}>Este</span>
                <span className="text-[10px] text-[var(--text-discreto)] font-normal">Altera apenas este lançamento no mês selecionado ({data.split('-').reverse().slice(1).join('/')})</span>
              </button>

              <button
                onClick={() => handleExecuteSave('futuros')}
                className={`w-full py-3 text-white hover:opacity-90 text-xs font-bold rounded-[14px] transition-all cursor-pointer flex flex-col items-center justify-center gap-0.5 p-3 ${
                  isIncome
                    ? 'bg-[#00cc52]'
                    : isExpense
                    ? 'bg-[#d03c4d]'
                    : isCard
                    ? 'bg-[#ed793a]'
                    : 'bg-[#1c7ae4]'
                }`}
              >
                <span className="font-extrabold text-sm">Este e Futuros</span>
                <span className="text-[10px] text-white/80 font-normal">Altera o lançamento selecionado e todas as suas recorrências futuras</span>
              </button>

              <button
                onClick={() => handleExecuteSave('todos')}
                className="w-full py-3 bg-[var(--bg-secondary)] text-white hover:opacity-90 text-xs font-bold rounded-[14px] transition-all cursor-pointer flex flex-col items-center justify-center gap-0.5 p-3"
              >
                <span className="font-extrabold text-sm">Todos</span>
                <span className="text-[10px] text-white/80 font-normal">Altera todos os lançamentos (passados, presentes e futuros) deste grupo</span>
              </button>
            </div>

            <div className="pt-2 border-t border-[var(--bg-tertiary)]">
              <button
                onClick={() => setShowSaveOptions(false)}
                className="text-xs font-bold text-[var(--text-discreto)] hover:text-[var(--text-general)] py-1.5 transition-all cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
