import React, { useState, useEffect } from 'react';
import { useFlucState } from './hooks/useFlucState';
import { isProvavelLancamento } from './utils/provavel';
import { ViewType, Lancamento, Conta, Cartao, Categoria, Cofrinho, CofrinhoHistorico } from './types';
import { SyncProvider, useSyncContext } from './context/SyncContext';
import { Navigation } from './components/Navigation';
import { DashboardView } from './components/DashboardView';
import { ExtratoView } from './components/ExtratoView';
import { SyncStatusModal } from './components/SyncStatusModal';
import { CategoriasView } from './components/CategoriasView';
import { ContasCartoesView } from './components/ContasCartoesView';
import { ReservasCofrinhosView } from './components/ReservasCofrinhosView';
import { ConfiguracoesView } from './components/ConfiguracoesView';
import { TutorialView } from './components/TutorialView';
import { LancamentoModal } from './components/LancamentoModal';
import { Menu, Plus, Home, CheckCircle2, AlertTriangle, X, Info } from 'lucide-react';
import { InteractiveTutorial } from './components/InteractiveTutorial';
import { motion, AnimatePresence } from 'motion/react';

import { formatCurrency } from './utils/currency';
import { 
  addMonthsToDateStr, 
  getLancamentoPrimaryDate, 
  getLancamentoSortDate, 
  formatDisplayDate, 
  isLancamentoParcelado 
} from './utils/dateUtils';

function AppContent({ fluc }: { fluc: ReturnType<typeof useFlucState> }) {
  const {
    state,
    updateState,
    getAccountBalance,
    getTotalBalance,
    getCardInvoiceValue,
    getCardUtilizedLimit,
    getCardAvailableLimit,
    getTotalInvoicesValue,
    getTotalReservedValue,
    getTotalProvaveisValue,
    getPeriodStats,
    getForecastData,
    getSaldoMesAnterior,
    getSaldoAtual,
    clearLancamentos,
    resetAllData,
    eraseAllData,
    importStateFromJSON,
    isDateInMonthYear,
    isOnline,
    setState
  } = fluc;

  const { lastSyncUpload, lastSyncDownload } = useSyncContext();
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);

  const [currentView, setCurrentView] = useState<ViewType>('dashboard');
  const [dashboardTab, setDashboardTab] = useState<'contas' | 'cartoes' | 'provaveis'>('contas');
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [isTutorialOpen, setIsTutorialOpen] = useState<boolean>(() => {
    const hasSeen = localStorage.getItem('fluc_tutorial_shown_or_skipped');
    return !hasSeen;
  });

  const isProvaveisMode = currentView === 'dashboard' && dashboardTab === 'provaveis';

  interface ToastItem {
    id: string;
    mensagem: string;
    tipo: 'sucesso' | 'erro' | 'info';
  }

  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const showToast = (mensagem: string, tipo: 'sucesso' | 'erro' | 'info' = 'sucesso') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev, { id, mensagem, tipo }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  };

  useEffect(() => {
    window.showToast = showToast;
    return () => {
      window.showToast = undefined;
    };
  }, []);

  const handleAddSimulatedLancamento = (desc: string, tipo: 'receita' | 'despesa', valor: number) => {
    const contaId = state.contas[0]?.id || 'simulated-conta';
    const categoriaId = state.categorias.find(c => c.tipo === tipo)?.id || 'simulated-cat';
    
    const simLanc: Lancamento = {
      id: `sim-lanc-${Date.now()}`,
      descricao: `${desc} (Simulação)`,
      tipo,
      valor,
      data: new Date().toISOString().split('T')[0],
      recebidoPagoEfetivado: true,
      contaId,
      categoriaId
    };

    updateState((prev) => ({
      ...prev,
      lancamentos: [simLanc, ...prev.lancamentos]
    }));
  };

  // Toggle Theme between 'dark' and 'clean'
  const handleThemeToggle = () => {
    updateState({
      theme: state.theme === 'dark' ? 'clean' : 'dark'
    });
  };

  const handleToggleDefinedMonth = (monthYear: string) => {
    updateState((prev) => {
      const current = prev.mesesDefinidos || [];
      const exists = current.includes(monthYear);
      return {
        ...prev,
        mesesDefinidos: exists
          ? current.filter((m) => m !== monthYear)
          : [...current, monthYear]
      };
    });
  };
  // Add a standard transaction/entry (with support for recurring & installments)
  const handleAddLancamento = (newLanc: Omit<Lancamento, 'id'>) => {
    if (newLanc.tipo === 'despesa_provavel') {
      const mainId = `lanc-${Date.now()}`;
      const provavelLanc: Lancamento = {
        ...newLanc,
        id: mainId,
        data: '',
        recebidoPagoEfetivado: false,
        fixoRecorrente: false,
        parcelado: false,
        valorOriginal: newLanc.valorOriginal !== undefined ? newLanc.valorOriginal : newLanc.valor
      };

      updateState((prev) => ({
        ...prev,
        lancamentos: [provavelLanc, ...prev.lancamentos]
      }));
      return;
    }

    // Se for despesa de cartão (despesa_cartao), calcula a data de cobrança com base na data da compra e no dia de fechamento do cartão.
    // "se o lançamento for feito do primeiro dia após o fechamento até o dia do fechamento de cartão, devem ser lançado no mesmo mês."
    // Exemplo: se o fechamento do cartão for dia 5, todo lançamento no periodo do dia 6/1 ao dia 5/2 será lançado na fatura do mês de fevereiro.
    // Ou seja, se o dia do lançamento for maior que o dia de fechamento do cartão, vai para o mês seguinte. Caso contrário, vai no mesmo mês.
    let baseDate = newLanc.data;
    let originalDataCompra = newLanc.data;

    if (newLanc.tipo === 'despesa_cartao' && !newLanc.descricao.includes('Ajuste de Fatura')) {
      const card = state.cartoes.find((c) => c.id === newLanc.cartaoId);
      if (card) {
        const [, , day] = newLanc.data.split('-').map(Number);
        const diaFechamento = card.diaFechamento;
        if (day > diaFechamento) {
          baseDate = addMonthsToDateStr(newLanc.data, 1);
        }
      }
    }

    let finalContaId = newLanc.contaId;
    if ((newLanc.tipo === 'despesa' || newLanc.tipo === 'receita') && !finalContaId) {
      const mainConta = state.contas.find(c => c.isMain) || state.contas[0];
      if (mainConta) {
        finalContaId = mainConta.id;
      }
    }

    const adjustedLanc = {
      ...newLanc,
      data: baseDate,
      dataCompra: newLanc.tipo === 'despesa_cartao' ? (newLanc.dataCompra || originalDataCompra) : newLanc.dataCompra,
      contaId: finalContaId
    };

    const isParcelado = adjustedLanc.parcelado && adjustedLanc.numParcelas && adjustedLanc.numParcelas > 1;
    const isRecorrente = adjustedLanc.fixoRecorrente;

    if (isParcelado) {
      const num = adjustedLanc.numParcelas!;
      const group = `grupo-${Date.now()}`;
      const entries: Lancamento[] = [];

      let sumOfInstallments = 0;
      const isValorParcela = adjustedLanc.isValorParcela;
      const primaryDate = originalDataCompra || adjustedLanc.data;

      for (let i = 0; i < num; i++) {
        let installmentValor = adjustedLanc.valor;
        
        if (!isValorParcela) {
          if (i === num - 1) {
            // Last installment gets the remainder to prevent rounding issues
            installmentValor = Number((adjustedLanc.valor - sumOfInstallments).toFixed(2));
          } else {
            installmentValor = Number((adjustedLanc.valor / num).toFixed(2));
            sumOfInstallments += installmentValor;
          }
        }

        const installmentDate = addMonthsToDateStr(adjustedLanc.data, i);
        entries.push({
          ...adjustedLanc,
          recebidoPagoEfetivado: i === 0 && adjustedLanc.recebidoPagoEfetivado,
          id: `lanc-${Date.now()}-${i}`,
          descricao: `${adjustedLanc.descricao} (${i + 1}/${num})`,
          data: installmentDate,
          dataCompra: primaryDate,
          valor: installmentValor,
          grupoId: group
        });
      }

      updateState((prev) => ({
        ...prev,
        lancamentos: [...entries, ...prev.lancamentos]
      }));
    } else if (isRecorrente) {
      const num = 24; // Standard 24 months for recurring entries
      const group = `grupo-${Date.now()}`;
      const entries: Lancamento[] = [];

      for (let i = 0; i < num; i++) {
        const recurringDate = addMonthsToDateStr(adjustedLanc.data, i);
        const recurringDataCompra = adjustedLanc.tipo === 'despesa_cartao'
          ? addMonthsToDateStr(originalDataCompra, i)
          : undefined;

        entries.push({
          ...adjustedLanc,
          recebidoPagoEfetivado: i === 0 && Boolean(adjustedLanc.recebidoPagoEfetivado),
          id: `lanc-${Date.now()}-${i}`,
          data: recurringDate,
          dataCompra: recurringDataCompra,
          grupoId: group
        });
      }

      updateState((prev) => ({
        ...prev,
        lancamentos: [...entries, ...prev.lancamentos]
      }));
    } else {
      const mainId = `lanc-${Date.now()}`;
      const lanc: Lancamento = {
        ...adjustedLanc,
        id: mainId
      };

      updateState((prev) => ({
        ...prev,
        lancamentos: [lanc, ...prev.lancamentos]
      }));
    }
  };

  // Finalize a probable expense/income into a real conta or cartao transaction in the selected month
  const handleFinalizeProvavelLancamento = (
    id: string,
    params: {
      valor: number;
      targetType: 'conta' | 'cartao';
      contaId?: string;
      cartaoId?: string;
      monthYear: string;
    }
  ) => {
    const target = state.lancamentos.find(l => l.id === id && isProvavelLancamento(l));
    if (!target) return;

    const pad = (n: number) => String(n).padStart(2, '0');
    const today = new Date();
    const todayMonthYear = `${today.getFullYear()}-${pad(today.getMonth() + 1)}`;
    const [year, month] = params.monthYear.split('-').map(Number);
    const maxDayInMonth = new Date(year, month, 0).getDate();
    const effectiveDay = Math.min(today.getDate(), maxDayInMonth);
    const effectiveDate = params.monthYear === todayMonthYear
      ? `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`
      : `${params.monthYear}-${pad(effectiveDay)}`;

    const isReceitaProvavel = target.tipo === 'receita_provavel';
    const finalTipo: 'receita' | 'despesa' | 'despesa_cartao' = isReceitaProvavel
      ? 'receita'
      : params.targetType === 'cartao'
      ? 'despesa_cartao'
      : 'despesa';
    const nowTs = Date.now();
    const provavelChainId = target.provavelOrigemId || target.id;

    const finalizedEntry: Lancamento = {
      id: `lanc-${nowTs}`,
      tipo: finalTipo,
      valor: params.valor,
      recebidoPagoEfetivado: finalTipo === 'despesa_cartao',
      data: effectiveDate,
      descricao: target.descricao,
      categoriaId: target.categoriaId,
      fixoRecorrente: false,
      parcelado: false,
      provavelOrigemId: provavelChainId,
      provavelMesFinalizado: params.monthYear,
      isShared: target.isShared,
      participantes: target.participantes,
      ...(finalTipo === 'despesa_cartao'
        ? { cartaoId: params.cartaoId, dataCompra: effectiveDate }
        : { contaId: params.contaId })
    };

    const nextEntries: Lancamento[] = [finalizedEntry];

    if (target.fixar) {
      const originalValor = target.valorOriginal !== undefined ? target.valorOriginal : target.valor;
      const nextMesesFinalizados = Array.from(
        new Set([...(target.mesesFinalizados || []), params.monthYear])
      );
      const repeatedProvavel: Lancamento = {
        id: `lanc-prov-${nowTs}-${Math.random().toString(36).slice(2, 6)}`,
        tipo: target.tipo,
        valor: originalValor,
        valorOriginal: originalValor,
        recebidoPagoEfetivado: false,
        data: '',
        descricao: target.descricao,
        categoriaId: target.categoriaId,
        contaId: target.contaId,
        cartaoId: target.cartaoId,
        fixar: true,
        provavelOrigemId: provavelChainId,
        mesesFinalizados: nextMesesFinalizados,
        isShared: target.isShared,
        participantes: target.participantes
      };
      nextEntries.push(repeatedProvavel);
    }

    updateState((prev) => ({
      ...prev,
      lancamentos: [...nextEntries, ...prev.lancamentos.filter(l => l.id !== id)]
    }));
  };

  // Delete a transaction (option: 'este' | 'futuros' | 'todos')
  const handleDeleteLancamento = (id: string, mode: 'este' | 'futuros' | 'todos') => {
    const target = state.lancamentos.find(l => l.id === id);
    if (!target) return;

    updateState((prev) => {
      // Find both the target transaction and any linked/counterpart invoice payment transactions
      const matchedIdsToDelete = new Set<string>([id]);
      if (target.faturaPagamentoId) {
        prev.lancamentos.forEach(l => {
          if (l.faturaPagamentoId === target.faturaPagamentoId) {
            matchedIdsToDelete.add(l.id);
          }
        });
      } else {
        // Fallback for older transactions that don't have the explicit link ID
        const targetMonthYear = target.data.substring(0, 7); // "YYYY-MM"
        if (target.tipo === 'despesa' && target.descricao.startsWith('Fatura Paga:')) {
          const matched = prev.lancamentos.find(l => 
            l.tipo === 'despesa_cartao' && 
            l.descricao === 'Pagamento de Fatura Recibo' && 
            l.valor === target.valor && 
            l.estorno === true && 
            l.data.startsWith(targetMonthYear)
          );
          if (matched) {
            matchedIdsToDelete.add(matched.id);
          }
        } else if (target.tipo === 'despesa_cartao' && target.descricao === 'Pagamento de Fatura Recibo' && target.estorno === true) {
          const matched = prev.lancamentos.find(l => 
            l.tipo === 'despesa' && 
            l.descricao.startsWith('Fatura Paga:') && 
            l.valor === target.valor && 
            l.data.substring(0, 7) === targetMonthYear
          );
          if (matched) {
            matchedIdsToDelete.add(matched.id);
          }
        }
      }

      let filtered: Lancamento[];
      if (mode === 'este') {
        filtered = prev.lancamentos.filter(l => !matchedIdsToDelete.has(l.id));
      } else if (mode === 'todos') {
        // 'todos': delete all occurrences (past, current, and future)
        filtered = prev.lancamentos.filter(l => {
          if (matchedIdsToDelete.has(l.id)) return false;
          if (target.grupoId && l.grupoId === target.grupoId) {
            return false;
          }
          return true;
        });
      } else {
        // 'futuros': delete this one and future ones
        filtered = prev.lancamentos.filter(l => {
          if (matchedIdsToDelete.has(l.id)) return false;
          if (target.grupoId && l.grupoId === target.grupoId && l.data >= target.data) {
            return false;
          }
          return true;
        });
      }

      // If any deleted transaction came from finalizing an indefinite expense,
      // remove that month from the corresponding indefinite expense's mesesFinalizados
      // so it resumes influencing the forecast for that month.
      const remainingIds = new Set(filtered.map(l => l.id));
      const deletedEntries = prev.lancamentos.filter(l => !remainingIds.has(l.id));

      const monthsToClearByChain = new Map<string, Set<string>>();
      const fallbackMonthsToClearByDesc = new Map<string, Set<string>>();

      deletedEntries.forEach((del) => {
        if (del.tipo !== 'despesa' && del.tipo !== 'despesa_cartao' && del.tipo !== 'receita') return;
        const delMonth = del.provavelMesFinalizado || (del.data ? del.data.substring(0, 7) : '');
        if (!delMonth) return;

        if (del.provavelOrigemId) {
          const stillHasOtherForMonth = filtered.some(
            (rem) =>
              !isProvavelLancamento(rem) &&
              rem.provavelOrigemId === del.provavelOrigemId &&
              (rem.provavelMesFinalizado || (rem.data ? rem.data.substring(0, 7) : '')) === delMonth
          );
          if (!stillHasOtherForMonth) {
            if (!monthsToClearByChain.has(del.provavelOrigemId)) {
              monthsToClearByChain.set(del.provavelOrigemId, new Set());
            }
            monthsToClearByChain.get(del.provavelOrigemId)!.add(delMonth);
          }
        } else {
          const descKey = del.descricao.trim().toLowerCase();
          const stillHasOtherForMonth = filtered.some(
            (rem) =>
              (rem.tipo === 'despesa' || rem.tipo === 'despesa_cartao' || rem.tipo === 'receita') &&
              rem.descricao.trim().toLowerCase() === descKey &&
              (rem.data ? rem.data.substring(0, 7) : '') === delMonth
          );
          if (!stillHasOtherForMonth) {
            if (!fallbackMonthsToClearByDesc.has(descKey)) {
              fallbackMonthsToClearByDesc.set(descKey, new Set());
            }
            fallbackMonthsToClearByDesc.get(descKey)!.add(delMonth);
          }
        }
      });

      if (monthsToClearByChain.size > 0 || fallbackMonthsToClearByDesc.size > 0) {
        filtered = filtered.map((item) => {
          if (!isProvavelLancamento(item) || !item.mesesFinalizados || item.mesesFinalizados.length === 0) {
            return item;
          }
          const chainKey = item.provavelOrigemId || item.id;
          const chainMonths = monthsToClearByChain.get(chainKey);
          const descMonths = !item.provavelOrigemId
            ? fallbackMonthsToClearByDesc.get(item.descricao.trim().toLowerCase())
            : undefined;

          if (!chainMonths && !descMonths) return item;

          const nextMonths = item.mesesFinalizados.filter(
            (m) => !(chainMonths?.has(m) || descMonths?.has(m))
          );

          if (nextMonths.length === item.mesesFinalizados.length) return item;

          return {
            ...item,
            mesesFinalizados: nextMonths
          };
        });
      }

      return {
        ...prev,
        lancamentos: filtered
      };
    });
  };

  // Edit a transaction (option: 'este' | 'futuros' | 'todos')
  const handleEditLancamento = (id: string, updated: Partial<Lancamento>, mode: 'este' | 'futuros' | 'todos') => {
    const target = state.lancamentos.find(l => l.id === id);
    if (!target) return;

    // Se for despesa de cartão (despesa_cartao), recalcula a data de cobrança com base na nova data/cartão e fechamento do cartão
    let finalUpdated = { ...updated };
    if (updated.data) {
      const tipo = updated.tipo || target.tipo;
      if (tipo === 'despesa_cartao') {
        finalUpdated.dataCompra = updated.data;
        const cartaoId = updated.cartaoId || target.cartaoId;
        const card = state.cartoes.find((c) => c.id === cartaoId);
        if (card) {
          const [, , day] = updated.data.split('-').map(Number);
          const diaFechamento = card.diaFechamento;
          if (day > diaFechamento) {
            finalUpdated.data = addMonthsToDateStr(updated.data, 1);
          } else {
            finalUpdated.data = updated.data;
          }
        }
      }
    }

    updateState((prev) => {
      const updatedLancamentos = prev.lancamentos.map((l) => {
        // Sync counterparts (like credit card payment and its estorno) if they share the same faturaPagamentoId
        const isFaturaPagamentoIdMatch = target.faturaPagamentoId && l.faturaPagamentoId === target.faturaPagamentoId && l.id !== id;
        
        // Fallback for older transactions without faturaPagamentoId
        let isFallbackMatch = false;
        if (!target.faturaPagamentoId && l.id !== id) {
          const targetMonthYear = target.data.substring(0, 7);
          if (target.tipo === 'despesa' && target.descricao.startsWith('Fatura Paga:')) {
            isFallbackMatch = l.tipo === 'despesa_cartao' && l.descricao === 'Pagamento de Fatura Recibo' && l.valor === target.valor && l.estorno === true && l.data.startsWith(targetMonthYear);
          } else if (target.tipo === 'despesa_cartao' && target.descricao === 'Pagamento de Fatura Recibo' && target.estorno === true) {
            isFallbackMatch = l.tipo === 'despesa' && l.descricao.startsWith('Fatura Paga:') && l.valor === target.valor && l.data.startsWith(targetMonthYear);
          }
        }

        if (isFaturaPagamentoIdMatch || isFallbackMatch) {
           let counterpartUpdate: Partial<Lancamento> = {};
           if (finalUpdated.valor !== undefined) counterpartUpdate.valor = finalUpdated.valor;
           if (finalUpdated.recebidoPagoEfetivado !== undefined) counterpartUpdate.recebidoPagoEfetivado = finalUpdated.recebidoPagoEfetivado;
           if (finalUpdated.data !== undefined) counterpartUpdate.data = finalUpdated.data;
           return { ...l, ...counterpartUpdate };
        }

        if (l.id === id) {
          return { ...l, ...finalUpdated };
        }
        
        if (mode === 'todos' || mode === 'futuros') {
          const isMatch = mode === 'todos'
            ? !!(target.grupoId && l.grupoId === target.grupoId)
            : !!(target.grupoId && l.grupoId === target.grupoId && l.data >= target.data);
            
          if (isMatch) {
            let newDesc = finalUpdated.descricao !== undefined ? finalUpdated.descricao : l.descricao;
            
            // Try to preserve parcel suffix if exists (e.g. " (Parcela X/Y)" or " (X/Y)" or " (1/3)")
            const parcelRegex = /\s*\(\d+\/\d+\)$|\s*\(Parcela\s+\d+\/\d+\)$/i;
            const targetSuffixMatch = l.descricao.match(parcelRegex);
            if (targetSuffixMatch && finalUpdated.descricao) {
              newDesc = finalUpdated.descricao + targetSuffixMatch[0];
            }

            let instanceData = l.data;
            let instanceDataCompra = l.dataCompra;

            if (isLancamentoParcelado(l)) {
              if (finalUpdated.data) {
                instanceDataCompra = finalUpdated.data;
                const oldDay = Number((target.dataCompra || target.data).split('-')[2]);
                const newDay = Number(finalUpdated.data.split('-')[2]);
                if (newDay !== oldDay) {
                  const [y, m] = l.data.split('-');
                  const maxD = new Date(Number(y), Number(m), 0).getDate();
                  const adjustedDay = Math.min(newDay, maxD);
                  const pad = (n: number) => String(n).padStart(2, '0');
                  instanceData = `${y}-${m}-${pad(adjustedDay)}`;
                  
                  if (l.tipo === 'despesa_cartao') {
                    const cartaoId = finalUpdated.cartaoId || l.cartaoId;
                    const card = state.cartoes.find((c) => c.id === cartaoId);
                    if (card && adjustedDay > card.diaFechamento) {
                      instanceData = addMonthsToDateStr(instanceData, 1);
                    }
                  }
                }
              }
            } else if (l.tipo === 'despesa_cartao' && l.dataCompra && target.dataCompra && finalUpdated.dataCompra) {
              const oldDay = Number(target.dataCompra.split('-')[2]);
              const newDay = Number(finalUpdated.dataCompra.split('-')[2]);
              if (newDay !== oldDay) {
                const [y, m] = l.dataCompra.split('-');
                const maxD = new Date(Number(y), Number(m), 0).getDate();
                const adjustedDay = Math.min(newDay, maxD);
                const pad = (n: number) => String(n).padStart(2, '0');
                instanceDataCompra = `${y}-${m}-${pad(adjustedDay)}`;

                const cartaoId = finalUpdated.cartaoId || l.cartaoId;
                const card = state.cartoes.find((c) => c.id === cartaoId);
                if (card && adjustedDay > card.diaFechamento) {
                  instanceData = addMonthsToDateStr(instanceDataCompra, 1);
                } else {
                  instanceData = instanceDataCompra;
                }
              }
            } else if (l.tipo !== 'despesa_cartao' && l.data && target.data && finalUpdated.data) {
              const oldDay = Number(target.data.split('-')[2]);
              const newDay = Number(finalUpdated.data.split('-')[2]);
              if (newDay !== oldDay) {
                const [y, m] = l.data.split('-');
                const maxD = new Date(Number(y), Number(m), 0).getDate();
                const adjustedDay = Math.min(newDay, maxD);
                const pad = (n: number) => String(n).padStart(2, '0');
                instanceData = `${y}-${m}-${pad(adjustedDay)}`;
              }
            }

            return {
              ...l,
              ...finalUpdated,
              descricao: newDesc,
              data: instanceData,
              dataCompra: instanceDataCompra
            };
          }
        }
        
        return l;
      });

      // Process updates to Cofrinho based on recebidoPagoEfetivado changes
      let newCofrinhos = [...prev.cofrinhos];
      let newCofrinhoHistorico = [...prev.cofrinhoHistorico];

      updatedLancamentos.forEach((l) => {
        const oldL = prev.lancamentos.find(ol => ol.id === l.id);
        if (oldL && oldL.recebidoPagoEfetivado !== l.recebidoPagoEfetivado) {
          if (l.cofrinhoId && (l.tipo === 'deposito_cofrinho' || l.tipo === 'retirada_cofrinho')) {
            const cofIndex = newCofrinhos.findIndex(c => c.id === l.cofrinhoId);
            if (cofIndex !== -1) {
              const cof = newCofrinhos[cofIndex];
              const isEfetivado = l.recebidoPagoEfetivado;
              const diff = l.tipo === 'deposito_cofrinho' 
                ? (isEfetivado ? l.valor : -l.valor)
                : (isEfetivado ? -l.valor : l.valor);

              newCofrinhos[cofIndex] = {
                ...cof,
                saldoAtual: Math.max(0, cof.saldoAtual + diff)
              };

              const actionDesc = l.tipo === 'deposito_cofrinho' 
                ? (isEfetivado ? 'Efetivação de Depósito' : 'Estorno de Depósito')
                : (isEfetivado ? 'Efetivação de Retirada' : 'Estorno de Retirada');

              const tipoHist = l.tipo === 'deposito_cofrinho'
                ? (isEfetivado ? 'deposito' : 'retirada') 
                : (isEfetivado ? 'retirada' : 'deposito');

              newCofrinhoHistorico.push({
                id: crypto.randomUUID(),
                cofrinhoId: cof.id,
                tipo: tipoHist as any,
                valor: l.valor,
                data: new Date().toISOString().split('T')[0],
                motivo: actionDesc
              });
            }
          }
        }
      });

      return {
        ...prev,
        lancamentos: updatedLancamentos,
        cofrinhos: newCofrinhos,
        cofrinhoHistorico: newCofrinhoHistorico
      };
    });
  };

  // Confirm credit card invoice payment
  const handleConfirmInvoicePayment = (cartaoId: string, value: number, monthYear: string, overrideContaId?: string) => {
    const card = state.cartoes.find(c => c.id === cartaoId);
    if (!card) return;

    const chosenContaId = overrideContaId || card.contaVinculadaId;

    const pad = (n: number) => String(n).padStart(2, '0');
    const todayStr = new Date().toISOString().split('T')[0];
    let paymentDate = todayStr;
    if (!todayStr.startsWith(monthYear)) {
      paymentDate = `${monthYear}-${pad(card.diaVencimento || 10)}`;
    }

    const linkId = `fatura-link-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

    // Create a paid despesa linked to the card's linked bank account (if available)
    const paymentLanc: Lancamento = {
      id: `lanc-pay-${Date.now()}`,
      tipo: 'despesa',
      valor: value,
      recebidoPagoEfetivado: true,
      data: paymentDate,
      descricao: `Fatura Paga: ${card.nome}`,
      contaId: chosenContaId || undefined,
      // Use general or specific category (e.g., Ajuste or Cartões)
      categoriaId: state.categorias.find(c => c.nome === 'Ajuste' && c.tipo === 'despesa')?.id,
      faturaPagamentoId: linkId
    };

    // Increment credit card invoice limit or log that this month's invoice is cleared.
    // In our system, the card invoice is computed dynamically from 'despesa_cartao' purchases.
    // To represent payment, we can register this despesa to debit the bank account.
    // To clear the invoice, let's also register a corresponding refund or 'estorno' transaction of same value
    // dated in the cycle, OR let's just make the payment lanc, which is the actual cash outflow!
    // Adding a refund 'estorno: true' is a great way to zero out the credit card invoice!
    const clearingLanc: Lancamento = {
      id: `lanc-clear-${Date.now() + 1}`,
      tipo: 'despesa_cartao',
      valor: value,
      recebidoPagoEfetivado: true,
      estorno: true, // This zeroes out the dynamic invoice calculation!
      data: `${monthYear}-01`, // Date within target month-year
      descricao: `Pagamento de Fatura Recibo`,
      cartaoId: cartaoId,
      faturaPagamentoId: linkId
    };

    updateState((prev) => ({
      ...prev,
      lancamentos: [paymentLanc, clearingLanc, ...prev.lancamentos]
    }));

    if (chosenContaId) {
      const contaName = state.contas.find(c => c.id === chosenContaId)?.nome || 'Conta Selecionada';
      showToast(`Fatura do cartão ${card.nome} no valor de ${formatCurrency(value)} foi confirmada e debitada da conta: ${contaName}!`, 'sucesso');
    } else {
      showToast(`Fatura do cartão ${card.nome} no valor de ${formatCurrency(value)} foi confirmada! Como nenhuma conta foi debitada, apenas o limite da fatura do cartão foi atualizado.`, 'sucesso');
    }
  };

  // Add new Bank Account
  const handleAddConta = (newConta: Omit<Conta, 'id'>) => {
    const isFirstConta = state.contas.length === 0;
    const conta: Conta = {
      ...newConta,
      id: `conta-${Date.now()}`,
      isMain: isFirstConta ? true : newConta.isMain
    };
    updateState((prev) => {
      let nextContas = prev.contas;
      if (conta.isMain) {
        nextContas = nextContas.map(c => ({ ...c, isMain: false }));
      }
      return {
        ...prev,
        contas: [...nextContas, conta]
      };
    });
  };

  // Edit Bank Account
  const handleEditConta = (id: string, updatedFields: Partial<Conta>, newSaldoAtual?: number) => {
    const currentBalance = getAccountBalance(id);
    updateState((prev) => {
      let nextContas = [...prev.contas];
      
      if (updatedFields.isMain) {
        nextContas = nextContas.map(c => ({ ...c, isMain: false }));
      }
      
      nextContas = nextContas.map(c => c.id === id ? { ...c, ...updatedFields } : c);
      
      const nextLancamentos = [...prev.lancamentos];

      if (newSaldoAtual !== undefined) {
        const diff = newSaldoAtual - currentBalance;
        if (Math.abs(diff) > 0.001) {
          const todayStr = new Date().toISOString().split('T')[0];
          const catAjuste = prev.categorias.find(
            c => c.nome === 'Ajuste' && c.tipo === (diff > 0 ? 'receita' : 'despesa')
          );

          const newLanc: Lancamento = {
            id: `ajuste-${Date.now()}`,
            tipo: diff > 0 ? 'receita' : 'despesa',
            valor: Math.abs(diff),
            recebidoPagoEfetivado: true,
            data: todayStr,
            descricao: `Ajuste de saldo - ${updatedFields.nome || prev.contas.find(c => c.id === id)?.nome || ''}`,
            contaId: id,
            categoriaId: catAjuste?.id
          };
          nextLancamentos.push(newLanc);

          setTimeout(() => {
            window.showToast?.(
              `Saldo ajustado! Criado lançamento de ${diff > 0 ? 'receita' : 'despesa'} no valor de ${formatCurrency(Math.abs(diff))} para ajuste.`,
              'sucesso'
            );
          }, 100);
        }
      }

      return {
        ...prev,
        contas: nextContas,
        lancamentos: nextLancamentos
      };
    });
  };

  // Delete Bank Account
  const handleDeleteConta = (id: string) => {
    updateState((prev) => {
      let nextContas = prev.contas.filter(c => c.id !== id);
      
      // If we deleted the main account and there are other accounts, make the first one main
      const wasMain = prev.contas.find(c => c.id === id)?.isMain;
      if (wasMain && nextContas.length > 0) {
        nextContas[0] = { ...nextContas[0], isMain: true };
      }

      return {
        ...prev,
        contas: nextContas,
        // Set linked card's accounts to empty or delete if needed
        cartoes: prev.cartoes.map(card => card.contaVinculadaId === id ? { ...card, contaVinculadaId: '' } : card)
      };
    });
  };

  // Add new Credit Card
  const handleAddCartao = (newCard: Omit<Cartao, 'id'>) => {
    const card: Cartao = {
      ...newCard,
      id: `cartao-${Date.now()}`
    };
    updateState((prev) => ({
      ...prev,
      cartoes: [...prev.cartoes, card]
    }));
  };

  // Edit Credit Card
  const handleEditCartao = (id: string, updatedFields: Partial<Cartao>) => {
    updateState((prev) => ({
      ...prev,
      cartoes: prev.cartoes.map(c => c.id === id ? { ...c, ...updatedFields } : c)
    }));
  };

  // Delete Credit Card
  const handleDeleteCartao = (id: string) => {
    updateState((prev) => ({
      ...prev,
      cartoes: prev.cartoes.filter(c => c.id !== id)
    }));
  };

  // Categories update
  const handleUpdateCategorias = (newCats: Categoria[]) => {
    updateState({ categorias: newCats });
  };

  // Cofrinhos mutations
  const handleAddCofrinho = (newCof: Omit<Cofrinho, 'id'> & { valorInicial: number }) => {
    const cofrinhoId = `cof-${Date.now()}`;
    const cofrinho: Cofrinho = {
      id: cofrinhoId,
      nome: newCof.nome,
      saldoAtual: newCof.saldoAtual,
      meta: newCof.meta,
      cor: newCof.cor,
      valorInicial: newCof.valorInicial
    };

    // If there is a starting value, add to history as deposit
    const initialHistoryList = [...state.cofrinhoHistorico];
    if (newCof.valorInicial > 0) {
      initialHistoryList.push({
        id: `h-init-${Date.now()}`,
        cofrinhoId,
        tipo: 'deposito',
        valor: newCof.valorInicial,
        data: new Date().toISOString().split('T')[0],
        isInitial: true
      });
    }

    updateState({
      cofrinhos: [...state.cofrinhos, cofrinho],
      cofrinhoHistorico: initialHistoryList
    });
  };

  const handleUpdateCofrinho = (updatedCof: Cofrinho) => {
    updateState((prev) => ({
      ...prev,
      cofrinhos: prev.cofrinhos.map(c => c.id === updatedCof.id ? updatedCof : c)
    }));
  };

  const handleAddCofrinhoHistorico = (newH: Omit<CofrinhoHistorico, 'id'>) => {
    const historyItem: CofrinhoHistorico = {
      ...newH,
      id: `h-${Date.now()}`
    };
    updateState((prev) => ({
      ...prev,
      cofrinhoHistorico: [historyItem, ...prev.cofrinhoHistorico]
    }));
  };

  const handleDeleteCofrinho = (id: string) => {
    updateState((prev) => ({
      ...prev,
      cofrinhos: prev.cofrinhos.filter(c => c.id !== id),
      cofrinhoHistorico: prev.cofrinhoHistorico.filter(h => h.cofrinhoId !== id)
    }));
  };

  const handleDeleteCofrinhoHistorico = (historyId: string) => {
    const item = state.cofrinhoHistorico.find(h => h.id === historyId);
    if (!item) return;

    updateState((prev) => {
      const updatedHistory = prev.cofrinhoHistorico.filter(h => h.id !== historyId);

      let updatedLancamentos = prev.lancamentos;
      if (item.lancamentoId) {
        updatedLancamentos = prev.lancamentos.filter(l => l.id !== item.lancamentoId);
      } else if (item.tipo === 'deposito' || item.tipo === 'retirada') {
        const targetTipo = item.tipo === 'deposito' ? 'deposito_cofrinho' : 'retirada_cofrinho';
        const targetCof = prev.cofrinhos.find(c => c.id === item.cofrinhoId);
        const matchIdx = prev.lancamentos.findIndex(l =>
          l.tipo === targetTipo &&
          (l.cofrinhoId === item.cofrinhoId || (targetCof && l.descricao.includes(targetCof.nome))) &&
          l.data === item.data &&
          Math.abs(l.valor - item.valor) < 0.001
        );
        if (matchIdx !== -1) {
          updatedLancamentos = prev.lancamentos.filter((_, idx) => idx !== matchIdx);
        }
      }

      const updatedCofrinhos = prev.cofrinhos.map(c => {
        if (c.id !== item.cofrinhoId) return c;
        let newSaldo = c.saldoAtual;
        let newValorInicial = c.valorInicial;
        if (item.isInitial) {
          newValorInicial = 0;
          newSaldo = Math.max(0, newSaldo - item.valor);
        } else if (item.tipo === 'deposito') {
          newSaldo = Math.max(0, newSaldo - item.valor);
        } else if (item.tipo === 'retirada') {
          newSaldo = newSaldo + item.valor;
        } else if (item.tipo === 'rendimento_adicionar' || item.tipo === 'rendimento_atualizar') {
          newSaldo = Math.max(0, newSaldo - item.valor);
        }
        return {
          ...c,
          valorInicial: newValorInicial,
          saldoAtual: Number(newSaldo.toFixed(2))
        };
      });

      return {
        ...prev,
        cofrinhoHistorico: updatedHistory,
        lancamentos: updatedLancamentos,
        cofrinhos: updatedCofrinhos
      };
    });
  };

  return (
    <div className={`theme-${state.theme} min-h-screen bg-[var(--bg-app)] text-[var(--text-general)] flex`}>
      
      {/* Navigation Panels */}
      <Navigation
        currentView={currentView}
        onViewChange={setCurrentView}
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        theme={state.theme}
        onThemeToggle={handleThemeToggle}
      />

      {/* Main Screen Content */}
      <div className="flex-1 flex flex-col min-w-0">
        
        {/* Desktop Title & Drawer Toggle Header (Removed on Mobile per user request) */}

        {/* View Switch Stage Container */}
        <main className="flex-1 p-4 md:p-8 max-w-4xl w-full mx-auto pb-24 md:pb-8 relative">
          
          {currentView === 'dashboard' && (
            <DashboardView
              contas={state.contas}
              cartoes={state.cartoes}
              categorias={state.categorias}
              lancamentos={state.lancamentos}
              cofrinhos={state.cofrinhos}
              activeTab={dashboardTab}
              onTabChange={setDashboardTab}
              totalProvaveis={getTotalProvaveisValue()}
              getTotalProvaveisValue={getTotalProvaveisValue}
              mesesDefinidos={state.mesesDefinidos || []}
              onToggleDefinedMonth={handleToggleDefinedMonth}
              onOpenAddModal={() => setIsAddModalOpen(true)}
              onOpenSyncModal={() => setIsSyncModalOpen(true)}
              getAccountBalance={getAccountBalance}
              getTotalBalance={getTotalBalance}
              getCardInvoiceValue={getCardInvoiceValue}
              getTotalInvoicesValue={getTotalInvoicesValue}
              getTotalReservedValue={getTotalReservedValue}
              getPeriodStats={getPeriodStats}
              getForecastData={getForecastData}
              getSaldoMesAnterior={getSaldoMesAnterior}
              getSaldoAtual={getSaldoAtual}
              onConfirmInvoicePayment={handleConfirmInvoicePayment}
              onAddLancamento={handleAddLancamento}
              onOpenMenu={() => setIsSidebarOpen(true)}
              onEditLancamento={handleEditLancamento}
              onDeleteLancamento={handleDeleteLancamento}
              onFinalizeProvavel={handleFinalizeProvavelLancamento}
            />
          )}

          {currentView === 'extrato' && (
            <ExtratoView
              contas={state.contas}
              cartoes={state.cartoes}
              categorias={state.categorias}
              lancamentos={state.lancamentos}
              cofrinhos={state.cofrinhos}
              onOpenAddModal={() => setIsAddModalOpen(true)}
              onOpenSyncModal={() => setIsSyncModalOpen(true)}
              isDateInMonthYear={isDateInMonthYear}
              onDeleteLancamento={handleDeleteLancamento}
              onEditLancamento={handleEditLancamento}
              onAddLancamento={handleAddLancamento}
              onOpenMenu={() => setIsSidebarOpen(true)}
            />
          )}

          {currentView === 'categorias' && (
            <CategoriasView
              categorias={state.categorias}
              onUpdateCategorias={handleUpdateCategorias}
              onOpenMenu={() => setIsSidebarOpen(true)}
              onOpenSyncModal={() => setIsSyncModalOpen(true)}
            />
          )}

          {currentView === 'contas_cartoes' && (
            <ContasCartoesView
              contas={state.contas}
              cartoes={state.cartoes}
              getAccountBalance={getAccountBalance}
              onAddConta={handleAddConta}
              onAddCartao={handleAddCartao}
              onDeleteConta={handleDeleteConta}
              onDeleteCartao={handleDeleteCartao}
              onEditConta={handleEditConta}
              onEditCartao={handleEditCartao}
              onOpenMenu={() => setIsSidebarOpen(true)}
              onOpenSyncModal={() => setIsSyncModalOpen(true)}
              getCardInvoiceValue={getCardInvoiceValue}
              getCardUtilizedLimit={getCardUtilizedLimit}
              getCardAvailableLimit={getCardAvailableLimit}
              onAddLancamento={handleAddLancamento}
            />
          )}

          {currentView === 'reservas_cofrinhos' && (
            <ReservasCofrinhosView
              cofrinhos={state.cofrinhos}
              cofrinhoHistorico={state.cofrinhoHistorico}
              contas={state.contas}
              lancamentos={state.lancamentos}
              onAddCofrinho={handleAddCofrinho}
              onUpdateCofrinho={handleUpdateCofrinho}
              onAddCofrinhoHistorico={handleAddCofrinhoHistorico}
              onDeleteCofrinhoHistorico={handleDeleteCofrinhoHistorico}
              onDeleteCofrinho={handleDeleteCofrinho}
              onDeleteLancamento={handleDeleteLancamento}
              onOpenMenu={() => setIsSidebarOpen(true)}
              onOpenSyncModal={() => setIsSyncModalOpen(true)}
              getAccountBalance={getAccountBalance}
              onAddLancamento={handleAddLancamento}
            />
          )}

          {currentView === 'configuracoes' && (
            <ConfiguracoesView
              state={state}
              onClearLancamentos={clearLancamentos}
              onResetAllData={resetAllData}
              onEraseAllData={eraseAllData}
              onImportState={importStateFromJSON}
              onOpenMenu={() => setIsSidebarOpen(true)}
              theme={state.theme}
              onThemeToggle={handleThemeToggle}
            />
          )}

          {currentView === 'tutorial' && (
            <TutorialView />
          )}

        </main>

        {/* Global Bottom Navigation bar for mobile for incredibly quick switching */}
        <div className="md:hidden fixed bottom-0 left-0 right-0 bg-[var(--bg-primary)] border-t border-[var(--bg-tertiary)] p-2 flex items-center justify-around z-30">
          <button 
            onClick={() => setCurrentView('dashboard')}
            className={`flex flex-col items-center gap-0.5 text-[10px] font-bold ${currentView === 'dashboard' ? 'text-[var(--bg-secondary)]' : 'text-[var(--text-discreto)]'}`}
          >
            <Home size={18} />
            <span>Painel</span>
          </button>
          
          {/* Floating center action button circular */}
          <button 
            onClick={() => setIsAddModalOpen(true)}
            className={`w-12 h-12 -mt-6 text-white rounded-full flex items-center justify-center border-4 border-[var(--bg-app)] cursor-pointer transition-colors ${
              isProvaveisMode ? 'bg-[#6c00ff]' : 'bg-[var(--bg-secondary)]'
            }`}
            id="mobile-bottom-fab"
            title={isProvaveisMode ? 'Adicionar Despesa Indefinida' : 'Adicionar Lançamento'}
          >
            <Plus size={20} className="stroke-[3]" />
          </button>

          <button 
            onClick={() => setCurrentView('extrato')}
            className={`flex flex-col items-center gap-0.5 text-[10px] font-bold ${currentView === 'extrato' ? 'text-[var(--bg-secondary)]' : 'text-[var(--text-discreto)]'}`}
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" x2="8" y1="13" y2="13"/><line x1="16" x2="8" y1="17" y2="17"/><line x1="10" x2="8" y1="9" y2="9"/></svg>
            <span>Extrato</span>
          </button>
        </div>

      </div>

      {/* Floating launchers/popups trigger */}
      <LancamentoModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        contas={state.contas}
        cartoes={state.cartoes}
        categorias={state.categorias}
        onAddLancamento={handleAddLancamento}
        isTutorialActive={isTutorialOpen}
        onlyProvavel={isProvaveisMode}
      />

      <InteractiveTutorial
        isOpen={isTutorialOpen}
        onClose={() => setIsTutorialOpen(false)}
        currentView={currentView}
        onChangeView={(view) => setCurrentView(view)}
        onAddSimulatedLancamento={handleAddSimulatedLancamento}
        isAddModalOpen={isAddModalOpen}
        onToggleAddModal={(open) => setIsAddModalOpen(open)}
      />

      {/* Toast Notification Layer */}
      <div className="fixed bottom-20 md:bottom-6 left-4 right-4 md:left-auto md:right-6 z-[100] flex flex-col gap-2 md:gap-2.5 max-w-[calc(100%-2rem)] md:max-w-[360px] md:w-[360px] pointer-events-none mx-auto md:mx-0">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: 30, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.15 } }}
              transition={{ type: 'spring', stiffness: 350, damping: 25 }}
              className="pointer-events-auto flex items-start gap-3 p-3.5 rounded-xl border border-[var(--bg-tertiary)] bg-[var(--bg-primary)] shadow-xl backdrop-blur-md relative overflow-hidden"
              style={{
                borderLeftWidth: '4px',
                borderLeftColor: t.tipo === 'sucesso' ? '#10b981' : t.tipo === 'erro' ? '#f43f5e' : '#6366f1'
              }}
            >
              {t.tipo === 'sucesso' && <CheckCircle2 className="text-emerald-500 shrink-0 mt-0.5" size={16} />}
              {t.tipo === 'erro' && <AlertTriangle className="text-rose-500 shrink-0 mt-0.5" size={16} />}
              {t.tipo === 'info' && <Info className="text-indigo-500 shrink-0 mt-0.5" size={16} />}
              
              <div className="flex-1 pr-2">
                <p className="text-xs font-medium text-[var(--text-general)] leading-relaxed">{t.mensagem}</p>
              </div>

              <button
                type="button"
                onClick={() => setToasts(prev => prev.filter(item => item.id !== t.id))}
                className="text-[var(--text-discreto)] hover:text-[var(--text-general)] p-0.5 rounded-full hover:bg-[var(--bg-tertiary)] transition-all shrink-0 cursor-pointer"
              >
                <X size={14} />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      <SyncStatusModal
        isOpen={isSyncModalOpen}
        onClose={() => setIsSyncModalOpen(false)}
        lastUpload={lastSyncUpload}
        lastDownload={lastSyncDownload}
      />
    </div>
  );
}

export default function App() {
  const flucState = useFlucState();

  return (
    <SyncProvider state={flucState.state} updateState={flucState.updateState}>
      <AppContent fluc={flucState} />
    </SyncProvider>
  );
}
