import React, { useState } from 'react';
import { Conta, Cartao, Categoria, Lancamento, ParticipanteDespesa } from '../types';
import { Plus, X, Calendar, Check, ArrowRight, Wallet, CreditCard, Info, Share2, Users, Percent, Trash2, Pin } from 'lucide-react';
import { FloatingInfoModal } from './FloatingInfoModal';

import { formatCurrency, parseCurrencyInput, formatCurrencyInput } from '../utils/currency';

interface LancamentoModalProps {
  isOpen: boolean;
  onClose: () => void;
  contas: Conta[];
  cartoes: Cartao[];
  categorias: Categoria[];
  onAddLancamento: (l: Omit<Lancamento, 'id'>) => void;
  isTutorialActive?: boolean;
  onlyProvavel?: boolean;
}

type LancamentoType = 'receita' | 'despesa' | 'despesa_cartao' | 'transferencia' | 'despesa_provavel' | 'receita_provavel';

export function LancamentoModal({
  isOpen,
  onClose,
  contas,
  cartoes,
  categorias,
  onAddLancamento,
  isTutorialActive = false,
  onlyProvavel = false
}: LancamentoModalProps) {
  const [tipo, setTipo] = useState<LancamentoType>(onlyProvavel ? 'despesa_provavel' : 'receita');
  const [valor, setValor] = useState<string>('');
  
  // Fields
  const [recebidoPagoEfetivado, setRecebidoPagoEfetivado] = useState<boolean>(true);
  const [estorno, setEstorno] = useState<boolean>(false);
  const [dataSelection, setDataSelection] = useState<'hoje' | 'ontem' | 'personalizado'>('hoje');
  const [customData, setCustomData] = useState<string>(new Date().toISOString().split('T')[0]);
  const [descricao, setDescricao] = useState<string>('');
  const [categoriaId, setCategoriaId] = useState<string>('');
  const [contaId, setContaId] = useState<string>('');
  const [paraContaId, setParaContaId] = useState<string>('');
  const [cartaoId, setCartaoId] = useState<string>('');
  const [provavelDestino, setProvavelDestino] = useState<'conta' | 'cartao'>('conta');
  
  // Shared Expense
  const [isShared, setIsShared] = useState<boolean>(false);
  const [showSharedInfo, setShowSharedInfo] = useState<boolean>(false);
  const [participantes, setParticipantes] = useState<ParticipanteDespesa[]>([]);
  
  // Recurrence / Installments / Fixar
  const [fixoRecorrente, setFixoRecorrente] = useState<boolean>(false);
  const [parcelado, setParcelado] = useState<boolean>(false);
  const [fixar, setFixar] = useState<boolean>(false);
  const [numParcelas, setNumParcelas] = useState<number | string>('');
  const [valorEhPorParcela, setValorEhPorParcela] = useState<boolean>(false);
  const [showValorParcelaInfo, setShowValorParcelaInfo] = useState<boolean>(false);

  // Categories filtered by type
  const filteredCategorias = categorias;

  const isProvavel = tipo === 'despesa_provavel' || tipo === 'receita_provavel';

  // Default selections when modal type shifts
  const handleTipoChange = (newTipo: LancamentoType) => {
    setTipo(newTipo);
    // Reset secondary flags to logical defaults
    setRecebidoPagoEfetivado(newTipo === 'despesa_provavel' || newTipo === 'receita_provavel' ? false : true);
    setEstorno(false);
    setFixoRecorrente(false);
    setParcelado(false);
    setFixar(false);

    // Auto select category matching new type when possible
    const targetCatType = newTipo === 'receita' || newTipo === 'receita_provavel' ? 'receita' : 'despesa';
    const matchingCats = categorias.filter(c => c.tipo === targetCatType);
    if (matchingCats.length > 0) {
      setCategoriaId(matchingCats[0].id);
    } else if (categorias.length > 0 && !categoriaId) {
      setCategoriaId(categorias[0].id);
    }

    if (newTipo === 'despesa_cartao' && cartoes.length > 0) {
      setCartaoId(cartoes[0].id);
    } else if (contas.length > 0) {
      const mainConta = contas.find(c => c.isMain);
      const defaultId = mainConta ? mainConta.id : contas[0].id;
      setContaId(defaultId);
      if (contas.length > 1) {
        setParaContaId(contas.find(c => c.id !== defaultId)?.id || contas[1].id);
      } else {
        setParaContaId(contas[0].id);
      }
    }

    if (newTipo === 'transferencia') {
      setIsShared(false);
      setParticipantes([]);
    }
  };

  // Sync modal mode when opening or switching onlyProvavel
  React.useEffect(() => {
    if (isOpen) {
      if (onlyProvavel) {
        setTipo('despesa_provavel');
        setRecebidoPagoEfetivado(false);
        setEstorno(false);
        setFixoRecorrente(false);
        setParcelado(false);
        setFixar(false);
        setProvavelDestino(contas.length > 0 ? 'conta' : cartoes.length > 0 ? 'cartao' : 'conta');
        const expenseCats = categorias.filter(c => c.tipo === 'despesa');
        if (expenseCats.length > 0) {
          setCategoriaId(expenseCats[0].id);
        } else if (categorias.length > 0) {
          setCategoriaId(categorias[0].id);
        }
      } else if (tipo === 'despesa_provavel' || tipo === 'receita_provavel') {
        setTipo('receita');
        setRecebidoPagoEfetivado(true);
      }
    }
  }, [isOpen, onlyProvavel]);

  // Set default accounts & categories on opening
  React.useEffect(() => {
    if (isOpen) {
      // Set initial state based on active tipo
      const cats = categorias.filter(c => c.tipo === (tipo === 'receita' || tipo === 'receita_provavel' ? 'receita' : 'despesa'));
      if (cats.length > 0 && !categoriaId) {
        setCategoriaId(cats[0].id);
      }
      if (contas.length > 0 && !contaId) {
        const mainConta = contas.find(c => c.isMain);
        const defaultId = mainConta ? mainConta.id : contas[0].id;
        setContaId(defaultId);
        if (contas.length > 1) {
          setParaContaId(contas.find(c => c.id !== defaultId)?.id || contas[1].id);
        }
      }
      if (cartoes.length > 0 && !cartaoId) {
        setCartaoId(cartoes[0].id);
      }
    }
  }, [isOpen, tipo, contas, cartoes, categorias]);

  const getFinalDate = () => {
    const today = new Date();
    if (dataSelection === 'hoje') {
      return today.toISOString().split('T')[0];
    } else if (dataSelection === 'ontem') {
      const yesterday = new Date();
      yesterday.setDate(today.getDate() - 1);
      return yesterday.toISOString().split('T')[0];
    }
    return customData;
  };

  const handleConfirm = () => {
    const parsedValor = parseCurrencyInput(valor);
    if (isNaN(parsedValor) || parsedValor <= 0) {
      window.showToast?.('Por favor, digite um valor válido.', 'erro');
      return;
    }

    if (!descricao.trim()) {
      window.showToast?.('Por favor, insira uma descrição.', 'erro');
      return;
    }

    if ((tipo === 'receita' || tipo === 'despesa') && !contaId) {
      window.showToast?.('Por favor, selecione uma conta.', 'erro');
      return;
    }
    
    if (tipo === 'despesa_cartao' && !cartaoId) {
      window.showToast?.('Por favor, selecione um cartão.', 'erro');
      return;
    }

    if (tipo === 'despesa_provavel') {
      if (provavelDestino === 'conta' && !contaId && contas.length > 0) {
        window.showToast?.('Por favor, selecione uma conta.', 'erro');
        return;
      }
      if (provavelDestino === 'cartao' && !cartaoId && cartoes.length > 0) {
        window.showToast?.('Por favor, selecione um cartão.', 'erro');
        return;
      }
    }

    if (tipo === 'receita_provavel' && !contaId && contas.length > 0) {
      window.showToast?.('Por favor, selecione uma conta.', 'erro');
      return;
    }

    let finalParticipantes = participantes;
    if (isShared) {
      if (participantes.length === 0) {
        window.showToast?.(
          tipo === 'receita' || tipo === 'receita_provavel'
            ? 'Por favor, adicione ao menos um participante para o reembolso.'
            : 'Por favor, adicione ao menos um participante para a despesa compartilhada.',
          'erro'
        );
        return;
      }
      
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

    const payload: Omit<Lancamento, 'id'> = {
      tipo,
      valor: parsedValor,
      recebidoPagoEfetivado: isProvavel ? false : recebidoPagoEfetivado,
      data: isProvavel ? '' : getFinalDate(),
      descricao: descricao.trim(),
      isShared,
      participantes: isShared ? finalParticipantes : undefined
    };

    if (tipo === 'receita') {
      payload.categoriaId = categoriaId;
      payload.contaId = contaId;
      payload.fixoRecorrente = fixoRecorrente;
      payload.parcelado = parcelado;
      if (parcelado) {
        const p = typeof numParcelas === 'string' ? parseInt(numParcelas) : numParcelas;
        if (isNaN(p) || p < 2) {
          window.showToast?.('Por favor, insira um número de parcelas válido (mínimo 2).', 'erro');
          return;
        }
        payload.numParcelas = p;
        payload.isValorParcela = valorEhPorParcela;
      }
    } else if (tipo === 'despesa') {
      payload.categoriaId = categoriaId;
      payload.contaId = contaId;
      payload.fixoRecorrente = fixoRecorrente;
      payload.parcelado = parcelado;
      if (parcelado) {
        const p = typeof numParcelas === 'string' ? parseInt(numParcelas) : numParcelas;
        if (isNaN(p) || p < 2) {
          window.showToast?.('Por favor, insira um número de parcelas válido (mínimo 2).', 'erro');
          return;
        }
        payload.numParcelas = p;
        payload.isValorParcela = valorEhPorParcela;
      }
    } else if (tipo === 'despesa_provavel') {
      payload.categoriaId = categoriaId;
      if (provavelDestino === 'cartao' && cartaoId) {
        payload.cartaoId = cartaoId;
      } else if (contaId) {
        payload.contaId = contaId;
      }
      payload.fixar = fixar;
      payload.valorOriginal = parsedValor;
    } else if (tipo === 'receita_provavel') {
      payload.categoriaId = categoriaId;
      if (contaId) {
        payload.contaId = contaId;
      }
      payload.fixar = fixar;
      payload.valorOriginal = parsedValor;
    } else if (tipo === 'despesa_cartao') {
      payload.cartaoId = cartaoId;
      payload.categoriaId = categoriaId;
      payload.estorno = estorno;
      payload.fixoRecorrente = fixoRecorrente;
      payload.parcelado = parcelado;
      if (parcelado) {
        const p = typeof numParcelas === 'string' ? parseInt(numParcelas) : numParcelas;
        if (isNaN(p) || p < 2) {
          window.showToast?.('Por favor, insira um número de parcelas válido (mínimo 2).', 'erro');
          return;
        }
        payload.numParcelas = p;
        payload.isValorParcela = valorEhPorParcela;
      }
      // despesa_cartao: fixed recurring starts deactivated by default unless user explicitly marked it
      payload.recebidoPagoEfetivado = fixoRecorrente ? recebidoPagoEfetivado : true;
    } else if (tipo === 'transferencia') {
      payload.contaId = contaId; // "da conta"
      payload.paraContaId = paraContaId; // "para conta"
      if (contaId === paraContaId) {
        window.showToast?.('As contas de origem e destino devem ser diferentes.', 'erro');
        return;
      }
    }

    onAddLancamento(payload);
    
    // Reset fields
    setValor('');
    setDescricao('');
    setIsShared(false);
    setParticipantes([]);
    setFixar(false);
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

  if (!isOpen) return null;

  return (
    <div className={`fixed inset-0 z-50 flex items-center justify-center p-4 ${
      isTutorialActive ? 'bg-transparent backdrop-blur-none pointer-events-none' : 'bg-black/60 backdrop-blur-xs'
    }`}>
      <div className="w-full max-w-lg bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] rounded-[24px] overflow-hidden flex flex-col focus:outline-hidden pointer-events-auto shadow-2xl">
        
        {/* Header Tabs */}
        <div id="modal-type-tabs" className="flex bg-[var(--bg-app)] border-b border-[var(--bg-tertiary)] p-1.5 text-sm font-medium gap-1.5">
          {onlyProvavel ? (
            (['despesa_provavel', 'receita_provavel'] as LancamentoType[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => handleTipoChange(t)}
                className={`flex-1 py-2.5 px-2 text-center rounded-[12px] transition-all duration-200 border text-xs sm:text-sm cursor-pointer ${
                  tipo === t
                    ? t === 'receita_provavel'
                      ? 'bg-[#00a2ff] text-white font-bold border-[#00a2ff] shadow-sm'
                      : 'bg-[#6c00ff] text-white font-bold border-[#6c00ff] shadow-sm'
                    : 'text-[var(--text-discreto)] hover:text-[var(--text-general)] hover:bg-[var(--bg-primary)]/40 border-transparent bg-transparent'
                }`}
              >
                {t === 'despesa_provavel' ? 'Despesa Indefinida' : 'Receita Indefinida'}
              </button>
            ))
          ) : (
            (['receita', 'despesa', 'despesa_cartao', 'transferencia'] as LancamentoType[]).map((t) => (
              <button
                key={t}
                onClick={() => handleTipoChange(t)}
                className={`flex-1 py-2.5 px-1 text-center rounded-[12px] transition-all duration-200 border text-xs sm:text-sm ${
                  tipo === t
                    ? t === 'receita'
                      ? 'bg-[#00cc52] text-white font-bold border-[#00cc52] shadow-sm'
                      : t === 'despesa'
                      ? 'bg-[#d03c4d] text-white font-bold border-[#d03c4d] shadow-sm'
                      : t === 'despesa_cartao'
                      ? 'bg-[#ed793a] text-white font-bold border-[#ed793a] shadow-sm'
                      : 'bg-[#1c7ae4] text-white font-bold border-[#1c7ae4] shadow-sm'
                    : 'text-[var(--text-discreto)] hover:text-[var(--text-general)] hover:bg-[var(--bg-primary)]/40 border-transparent bg-transparent'
                }`}
              >
                {t === 'receita' && 'Receita'}
                {t === 'despesa' && 'Despesa'}
                {t === 'despesa_cartao' && 'Cartão'}
                {t === 'transferencia' && 'Transf.'}
              </button>
            ))
          )}
        </div>

        {/* Form Body */}
        <div className="p-6 space-y-5 overflow-y-auto max-h-[80vh]">
          
          {/* Top Row: Value and Toggle Switch */}
          <div className="flex items-center justify-between gap-4">
            {/* Value input (Left) */}
            <div className="flex-1">
              <span className="text-xs font-semibold text-[var(--text-discreto)] block mb-1">VALOR (R$)</span>
              <input
                type="text"
                inputMode="decimal"
                value={valor}
                onChange={(e) => setValor(formatCurrencyInput(e.target.value))}
                placeholder="0,00"
                className="w-full text-3xl font-bold bg-transparent text-[var(--text-general)] focus:outline-hidden border-b border-dashed border-[var(--bg-secondary)] pb-1"
                id="modal-value-input"
              />
            </div>

            {/* Toggle Switch (Right) */}
            <div className="text-right">
              {tipo === 'receita' && (
                <>
                  <span className="text-[10px] font-semibold text-[var(--text-discreto)] block mb-1">RECEBIDO</span>
                  <button
                    onClick={() => setRecebidoPagoEfetivado(!recebidaStatus())}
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

              {tipo === 'despesa' && (
                <>
                  <span className="text-[10px] font-semibold text-[var(--text-discreto)] block mb-1">PAGO</span>
                  <button
                    onClick={() => setRecebidoPagoEfetivado(!recebidaStatus())}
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

              {tipo === 'despesa_cartao' && (
                <>
                  <span className="text-[10px] font-semibold text-[var(--text-discreto)] block mb-1">ESTORNO / AJUSTE</span>
                  <button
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

              {tipo === 'despesa_cartao' && fixoRecorrente && (
                <>
                  <span className="text-[10px] font-semibold text-[var(--text-discreto)] block mb-1">EFETIVADO</span>
                  <button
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

              {tipo === 'transferencia' && (
                <>
                  <span className="text-[10px] font-semibold text-[var(--text-discreto)] block mb-1">EFETIVADO</span>
                  <button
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
                  tipo === 'receita_provavel'
                    ? 'bg-[#00a2ff]/15 text-[#00a2ff]'
                    : 'bg-[#6c00ff]/15 text-[#6c00ff]'
                }`}>
                  {tipo === 'receita_provavel' ? 'Sem Data • Receita Indefinida' : 'Sem Data • Despesa Indefinida'}
                </span>
              )}
            </div>
          </div>

          {/* Shared / Reimbursement Toggle */}
          {(tipo === 'despesa' || tipo === 'despesa_cartao' || tipo === 'receita' || isProvavel) && (
            <div className="border-t border-b border-[var(--bg-tertiary)] py-4 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Share2 size={18} className="text-[#ff006c]" />
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-semibold text-[var(--text-general)]">
                        {(tipo === 'receita' || tipo === 'receita_provavel') ? 'Reembolso' : 'Despesa Compartilhada'}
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
                      {(tipo === 'receita' || tipo === 'receita_provavel')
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
                    <div key={`part-new-${idx}`} className="bg-[var(--bg-app)] p-3 rounded-xl border border-[var(--bg-tertiary)] space-y-3">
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
                                    const num = parseCurrencyInput(parts[0]);
                                    const den = parseCurrencyInput(parts[1]);
                                    if (!isNaN(num) && !isNaN(den) && den !== 0) {
                                      const total = parseCurrencyInput(valor);
                                      newValor = total * (num / den);
                                    }
                                  }
                                } else if (p.rawValor) {
                                  newValor = parseCurrencyInput(p.rawValor);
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
                                    const num = parseCurrencyInput(parts[0]);
                                    const den = parseCurrencyInput(parts[1]);
                                    if (!isNaN(num) && !isNaN(den) && den !== 0) {
                                      newValor = 100 * (num / den);
                                    }
                                  }
                                } else if (p.rawValor) {
                                  newValor = parseCurrencyInput(p.rawValor);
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

          {/* Date Selector (hidden for Lançamentos Indefinidos) */}
          {!isProvavel && (
            <div>
              <span className="text-xs font-semibold text-[var(--text-discreto)] block mb-2">DATA</span>
              <div className="flex gap-2 text-sm">
                {(['hoje', 'ontem', 'personalizado'] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setDataSelection(opt)}
                    className={`flex-1 py-2 px-3 rounded-[12px] flex items-center justify-center gap-1.5 border transition-all ${
                      dataSelection === opt
                        ? 'bg-[var(--bg-secondary)] border-[var(--bg-secondary)] text-white font-medium'
                        : 'bg-transparent border-[var(--bg-tertiary)] text-[var(--text-discreto)] hover:text-[var(--text-general)]'
                    }`}
                  >
                    {opt === 'personalizado' && <Calendar size={14} />}
                    {opt === 'hoje' && 'Hoje'}
                    {opt === 'ontem' && 'Ontem'}
                    {opt === 'personalizado' && 'Outro'}
                  </button>
                ))}
              </div>

              {dataSelection === 'personalizado' && (
                <input
                  type="date"
                  value={customData}
                  onChange={(e) => setCustomData(e.target.value)}
                  className="w-full mt-2 py-2.5 px-4 bg-[var(--bg-app)] border border-[var(--bg-tertiary)] rounded-[12px] text-[var(--text-general)] focus:outline-hidden text-sm"
                />
              )}
            </div>
          )}

          {/* Description */}
          <div>
            <span className="text-xs font-semibold text-[var(--text-discreto)] block mb-1">DESCRIÇÃO</span>
            <input
              type="text"
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder="Ex: Almoço no restaurante, Salário..."
              className="w-full py-2.5 px-4 bg-[var(--bg-app)] border border-[var(--bg-tertiary)] rounded-[16px] text-[var(--text-general)] focus:outline-hidden focus:border-[var(--bg-secondary)] text-sm"
              id="modal-desc-input"
            />
          </div>

          {/* Type specific drop downs */}
          {tipo === 'despesa_provavel' && (
            <div className="space-y-3">
              <div>
                <span className="text-xs font-semibold text-[var(--text-discreto)] block mb-1.5">FORMA DE PAGAMENTO PREVISTA</span>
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
                  <span className="text-xs font-semibold text-[var(--text-discreto)] block mb-1">CONTA BANCÁRIA</span>
                  <select
                    value={contaId}
                    onChange={(e) => setContaId(e.target.value)}
                    className="w-full py-2.5 px-4 bg-[var(--bg-app)] border border-[var(--bg-tertiary)] rounded-[16px] text-[var(--text-general)] focus:outline-hidden text-sm"
                  >
                    {contas.length === 0 ? (
                      <option value="">Nenhuma conta cadastrada</option>
                    ) : (
                      contas.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.nome}
                        </option>
                      ))
                    )}
                  </select>
                </div>
              ) : (
                <div>
                  <span className="text-xs font-semibold text-[var(--text-discreto)] block mb-1">CARTÃO DE CRÉDITO</span>
                  <select
                    value={cartaoId}
                    onChange={(e) => setCartaoId(e.target.value)}
                    className="w-full py-2.5 px-4 bg-[var(--bg-app)] border border-[var(--bg-tertiary)] rounded-[16px] text-[var(--text-general)] focus:outline-hidden text-sm"
                  >
                    {cartoes.length === 0 ? (
                      <option value="">Nenhum cartão cadastrado</option>
                    ) : (
                      cartoes.map((card) => (
                        <option key={card.id} value={card.id}>
                          {card.nome} (Fatura Dia {card.diaVencimento})
                        </option>
                      ))
                    )}
                  </select>
                </div>
              )}
            </div>
          )}

          {tipo === 'despesa_cartao' && (
            <div>
              <span className="text-xs font-semibold text-[var(--text-discreto)] block mb-1">CARTÃO DE CRÉDITO</span>
              <select
                value={cartaoId}
                onChange={(e) => setCartaoId(e.target.value)}
                className="w-full py-2.5 px-4 bg-[var(--bg-app)] border border-[var(--bg-tertiary)] rounded-[16px] text-[var(--text-general)] focus:outline-hidden text-sm"
              >
                {cartoes.length === 0 ? (
                  <option value="">Nenhum cartão cadastrado</option>
                ) : (
                  cartoes.map((card) => (
                    <option key={card.id} value={card.id}>
                      {card.nome} (Fatura Dia {card.diaVencimento})
                    </option>
                  ))
                )}
              </select>
            </div>
          )}

          {/* Category Selector (not for transfers) */}
          {tipo !== 'transferencia' && (
            <div>
              <span className="text-xs font-semibold text-[var(--text-discreto)] block mb-1">CATEGORIA</span>
              <select
                value={categoriaId}
                onChange={(e) => setCategoriaId(e.target.value)}
                className="w-full py-2.5 px-4 bg-[var(--bg-app)] border border-[var(--bg-tertiary)] rounded-[16px] text-[var(--text-general)] focus:outline-hidden text-sm"
              >
                {filteredCategorias.length === 0 ? (
                  <option value="">Nenhuma categoria cadastrada</option>
                ) : (
                  filteredCategorias.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.nome}
                    </option>
                  ))
                )}
              </select>
            </div>
          )}

          {/* Source Account (For Income/Expense/Transfer) */}
          {tipo !== 'despesa_cartao' && tipo !== 'despesa_provavel' && (
            <div>
              <span className="text-xs font-semibold text-[var(--text-discreto)] block mb-1">
                {tipo === 'transferencia' ? 'DA CONTA (ORIGEM)' : 'CONTA BANCÁRIA'}
              </span>
              <select
                value={contaId}
                onChange={(e) => setContaId(e.target.value)}
                className="w-full py-2.5 px-4 bg-[var(--bg-app)] border border-[var(--bg-tertiary)] rounded-[16px] text-[var(--text-general)] focus:outline-hidden text-sm"
              >
                {contas.length === 0 ? (
                  <option value="">Nenhuma conta cadastrada</option>
                ) : (
                  contas.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.nome}
                    </option>
                  ))
                )}
              </select>
            </div>
          )}

          {/* Destination Account (Only for Transfer) */}
          {tipo === 'transferencia' && (
            <div>
              <span className="text-xs font-semibold text-[var(--text-discreto)] block mb-1">PARA CONTA (DESTINO)</span>
              <select
                value={paraContaId}
                onChange={(e) => setParaContaId(e.target.value)}
                className="w-full py-2.5 px-4 bg-[var(--bg-app)] border border-[var(--bg-tertiary)] rounded-[16px] text-[var(--text-general)] focus:outline-hidden text-sm"
              >
                {contas.length === 0 ? (
                  <option value="">Nenhuma conta cadastrada</option>
                ) : (
                  contas.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.nome}
                    </option>
                  ))
                )}
              </select>
            </div>
          )}

          {/* Fixar Toggle (Only for Lançamentos Indefinidos) */}
          {isProvavel && (
            <div className="border-t border-[var(--bg-tertiary)] pt-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <Pin size={18} className={`${tipo === 'receita_provavel' ? 'text-[#00a2ff]' : 'text-[#6c00ff]'} shrink-0 mt-0.5`} />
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
                      ? (tipo === 'receita_provavel' ? 'bg-[#00a2ff]' : 'bg-[#6c00ff]')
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
            </div>
          )}

          {/* Recurrence Toggles (Only for Receita, Despesa, Despesa de Cartão) */}
          {tipo !== 'transferencia' && !isProvavel && (
            <div className="border-t border-[var(--bg-tertiary)] pt-4 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-sm font-semibold text-[var(--text-general)] block">Fixo / Recorrente</span>
                  <span className="text-xs text-[var(--text-discreto)]">Repetir todos os meses sem limite</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setFixoRecorrente(!fixoRecorrente);
                    if (!fixoRecorrente) setParcelado(false); // mutually exclusive
                  }}
                  className={`toggle-switch rounded-full transition-colors ${
                    fixoRecorrente ? 'bg-[var(--bg-secondary)]' : 'bg-[var(--bg-tertiary)]'
                  }`}
                >
                  <span
                    className={`absolute top-[2px] left-[2px] w-5 h-5 bg-white rounded-full transition-transform ${
                      fixoRecorrente ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <span className="text-sm font-semibold text-[var(--text-general)] block">
                    {tipo === 'receita' ? 'Receita Parcelada' : tipo === 'despesa' ? 'Despesa Parcelada' : 'Parcelado'}
                  </span>
                  <span className="text-xs text-[var(--text-discreto)]">Repetir por um número fixo de meses</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setParcelado(!parcelado);
                    if (!parcelado) setNumParcelas(''); // Reset to empty when toggling ON
                    if (!parcelado) setFixoRecorrente(false); // mutually exclusive
                  }}
                  className={`toggle-switch rounded-full transition-colors ${
                    parcelado ? 'bg-[var(--bg-secondary)]' : 'bg-[var(--bg-tertiary)]'
                  }`}
                >
                  <span
                    className={`absolute top-[2px] left-[2px] w-5 h-5 bg-white rounded-full transition-transform ${
                      parcelado ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {parcelado && (
                <div className="flex flex-col gap-3 bg-[var(--bg-app)] p-3 rounded-[16px] border border-[var(--bg-tertiary)]">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-[var(--text-discreto)] uppercase">Número de Parcelas:</span>
                    <input
                      type="number"
                      min="2"
                      max="120"
                      value={numParcelas}
                      onChange={(e) => {
                        const val = e.target.value;
                        setNumParcelas(val === '' ? '' : parseInt(val));
                      }}
                      className="w-16 text-center bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] rounded-[8px] py-1 text-sm text-[var(--text-general)] focus:outline-hidden"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-3 relative">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-[var(--text-discreto)] uppercase">Valor da Parcela:</span>
                      <button type="button" onClick={() => setShowValorParcelaInfo(true)}>
                        <Info size={14} className="text-[var(--text-discreto)]" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setValorEhPorParcela(!valorEhPorParcela)}
                      className={`toggle-switch rounded-full transition-colors ${
                        valorEhPorParcela ? 'bg-[var(--bg-secondary)]' : 'bg-[var(--bg-tertiary)]'
                      }`}
                    >
                      <span
                        className={`absolute top-[2px] left-[2px] w-5 h-5 bg-white rounded-full transition-transform ${
                          valorEhPorParcela ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

        </div>

        {/* Action Buttons */}
        <div className="p-4 bg-[var(--bg-app)] border-t border-[var(--bg-tertiary)] flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 py-3 text-center border border-[var(--bg-tertiary)] hover:bg-[var(--bg-primary)] rounded-[16px] text-sm text-[var(--text-general)] font-medium transition-colors"
          >
            Cancelar
          </button>
          <button
            id="modal-confirm-button"
            onClick={handleConfirm}
            className={`flex-1 py-3 text-center rounded-[16px] text-sm text-white font-bold transition-all hover:opacity-90 flex items-center justify-center gap-1 shadow-sm ${
              tipo === 'receita'
                ? 'bg-[#00cc52]'
                : tipo === 'despesa'
                ? 'bg-[#d03c4d]'
                : tipo === 'despesa_cartao'
                ? 'bg-[#ed793a]'
                : tipo === 'receita_provavel'
                ? 'bg-[#00a2ff]'
                : tipo === 'despesa_provavel'
                ? 'bg-[#6c00ff]'
                : 'bg-[#1c7ae4]'
            }`}
          >
            <Check size={16} /> Confirmar
          </button>
        </div>

      </div>
      <FloatingInfoModal
        isOpen={showValorParcelaInfo}
        onClose={() => setShowValorParcelaInfo(false)}
        title="Configuração das Parcelas"
        subtitle="Divisão ou Repetição"
        icon={<Info size={20} />}
        description="Escolha como o valor de cada parcela do seu lançamento parcelado deve ser calculado:"
        bullets={[
          {
            title: "Dividir Valor Total (Desativado)",
            text: "O valor digitado no campo principal é considerado o total e será dividido igualmente entre todas as parcelas."
          },
          {
            title: "Repetir por Parcela (Ativado)",
            text: "O valor digitado no campo principal será aplicado integralmente em cada uma das parcelas individualmente."
          }
        ]}
      />
    </div>
  );

  function recebidaStatus() {
    return recebidoPagoEfetivado;
  }
}
