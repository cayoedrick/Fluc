import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Conta, Cartao, Categoria, Lancamento, Cofrinho, ViewType } from '../types';
import { 
  Plus, 
  ChevronLeft, 
  ChevronRight, 
  ChevronUp,
  ChevronDown,
  TrendingUp, 
  TrendingDown, 
  ArrowRightLeft,
  X,
  CreditCard,
  Wallet,
  CheckCircle,
  HelpCircle,
  PiggyBank,
  Check,
  Edit2,
  Trash2,
  Share2,
  Info,
  Pencil,
  HandHelping,
  Wrench,
  Clock,
  PlusCircle,
  Pin
} from 'lucide-react';
import { EditLancamentoModal } from './EditLancamentoModal';
import { SyncStatusIcon } from './SyncStatusIcon';
import { SharedLancamentoDetailsModal } from './SharedLancamentoDetailsModal';
import { CategoryIcon } from './CategoryIcon';
import { 
  getLancamentoPrimaryDate, 
  getLancamentoSortDate, 
  formatDisplayDate 
} from '../utils/dateUtils';
import {
  isProvavelLancamento,
  getProvavelEffectiveValue,
  getProvavelReimbursementValue,
  getProvavelBalanceDelta
} from '../utils/provavel';

interface DashboardViewProps {
  contas: Conta[];
  cartoes: Cartao[];
  categorias: Categoria[];
  lancamentos: Lancamento[];
  cofrinhos: Cofrinho[];
  activeTab?: 'contas' | 'cartoes' | 'provaveis';
  onTabChange?: (tab: 'contas' | 'cartoes' | 'provaveis') => void;
  totalProvaveis?: number;
  getTotalProvaveisValue?: (monthYear?: string) => number;
  mesesDefinidos?: string[];
  onToggleDefinedMonth?: (monthYear: string) => void;
  onOpenAddModal: () => void;
  onOpenSyncModal?: () => void;
  getAccountBalance: (id: string) => number;
  getTotalBalance: () => number;
  getCardInvoiceValue: (id: string, monthYear: string) => number;
  getTotalInvoicesValue: (monthYear: string, activeCardFilterId?: string) => number;
  getTotalReservedValue: () => number;
  getPeriodStats: (monthYear: string, accountId?: string, cartaoId?: string) => { receitas: number, despesas: number };
  getForecastData: (monthYear: string, accountId?: string) => {
    saldoMesAnterior: number;
    receitasConsolidadas: number;
    receitasPendentes: number;
    despesasConsolidadas: number;
    despesasPendentes: number;
    activeInvoices: number;
    forecast: number;
  };
  getSaldoMesAnterior: (monthYear: string, accountId?: string) => number;
  getSaldoAtual: (monthYear: string, accountId?: string) => number;
  onConfirmInvoicePayment: (cartaoId: string, value: number, monthYear: string, overrideContaId?: string) => void;
  onAddLancamento?: (newLanc: Omit<Lancamento, 'id'>) => void;
  onOpenMenu: () => void;
  onEditLancamento?: (id: string, updatedFields: Partial<Lancamento>, mode: 'este' | 'futuros' | 'todos') => void;
  onDeleteLancamento?: (id: string, mode: 'este' | 'futuros' | 'todos') => void;
  onFinalizeProvavel?: (id: string, params: {
    valor: number;
    targetType: 'conta' | 'cartao';
    contaId?: string;
    cartaoId?: string;
    monthYear: string;
  }) => void;
}

import { formatCurrency, parseCurrencyInput, formatCurrencyInput } from '../utils/currency';

export function DashboardView({
  contas,
  cartoes,
  categorias,
  lancamentos,
  cofrinhos,
  activeTab: propActiveTab,
  onTabChange,
  totalProvaveis,
  getTotalProvaveisValue,
  mesesDefinidos = [],
  onToggleDefinedMonth,
  onOpenAddModal,
  onOpenSyncModal,
  getAccountBalance,
  getTotalBalance,
  getCardInvoiceValue,
  getTotalInvoicesValue,
  getTotalReservedValue,
  getPeriodStats,
  getForecastData,
  getSaldoMesAnterior,
  getSaldoAtual,
  onConfirmInvoicePayment,
  onAddLancamento,
  onOpenMenu,
  onEditLancamento,
  onDeleteLancamento,
  onFinalizeProvavel
}: DashboardViewProps) {
  // Tab selected: "contas", "cartoes" or "provaveis"
  const [localActiveTab, setLocalActiveTab] = useState<'contas' | 'cartoes' | 'provaveis'>('contas');
  const activeTab = propActiveTab ?? localActiveTab;
  const setActiveTab = (tab: 'contas' | 'cartoes' | 'provaveis') => {
    if (onTabChange) {
      onTabChange(tab);
    } else {
      setLocalActiveTab(tab);
    }
  };
  
  // Floating Add Button visibility when scrolled past header button
  const [showFloatingButton, setShowFloatingButton] = useState(false);
  const headerAddButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const target = headerAddButtonRef.current;
    if (!target) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        setShowFloatingButton(!entry.isIntersecting);
      },
      { threshold: 0 }
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, []);
  
  // Invoice adjustment state
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);
  const [invoiceAdjustCard, setInvoiceAdjustCard] = useState<Cartao | null>(null);
  const [newInvoiceValue, setNewInvoiceValue] = useState('');

  // Selection filters
  const [selectedContaId, setSelectedContaId] = useState<string>('all');
  const [selectedCartaoId, setSelectedCartaoId] = useState<string>('all');
  
  // Date State: Month and Year (default to current year-month e.g., "2026-06")
  const [currentDate, setCurrentDate] = useState(() => {
    const today = new Date();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    return `${today.getFullYear()}-${mm}`; // e.g. "2026-06"
  });

  // Sorting states
  const [sortBy, setSortBy] = useState<'data' | 'valor' | 'nome'>('data');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  // Popup overlay states
  const [activePopup, setActivePopup] = useState<'saldo' | 'previsao' | 'reservado' | 'fatura' | 'pagamento' | 'despesas_detalhes' | 'receitas_detalhes' | null>(null);

  // Card without bank account selection states
  const [payingCardWithoutAccount, setPayingCardWithoutAccount] = useState<Cartao | null>(null);
  const [payingCardValue, setPayingCardValue] = useState<number>(0);

  // Direction state for month sliding animation (1 = next, -1 = prev)
  const [direction, setDirection] = useState<number>(0);

  // Slide transition variants for month switching
  const slideVariants = {
    enter: (dir: number) => ({
      x: dir > 0 ? 150 : dir < 0 ? -150 : 0,
      opacity: 0,
    }),
    center: {
      x: 0,
      opacity: 1,
    },
    exit: (dir: number) => ({
      x: dir > 0 ? -150 : dir < 0 ? 150 : 0,
      opacity: 0,
    }),
  };

  // Helper: change month back & forth
  const handleMonthChange = (dir: 'prev' | 'next') => {
    setDirection(dir === 'next' ? 1 : -1);
    const [year, month] = currentDate.split('-').map(Number);
    let targetMonth = dir === 'prev' ? month - 1 : month + 1;
    let targetYear = year;
    
    if (targetMonth === 0) {
      targetMonth = 12;
      targetYear -= 1;
    } else if (targetMonth === 13) {
      targetMonth = 1;
      targetYear += 1;
    }

    setCurrentDate(`${targetYear}-${String(targetMonth).padStart(2, '0')}`);
  };

  // Edit State
  const [editingLancamento, setEditingLancamento] = useState<Lancamento | null>(null);
  const [isEditOpen, setIsEditOpen] = useState<boolean>(false);

  // Shared Details State
  const [sharedLancamento, setSharedLancamento] = useState<Lancamento | null>(null);
  const [isSharedDetailsOpen, setIsSharedDetailsOpen] = useState<boolean>(false);

  // Delete State
  const [deletingLancamento, setDeletingLancamento] = useState<Lancamento | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<boolean>(false);

  const handleStartEdit = (l: Lancamento) => {
    setEditingLancamento(l);
    setIsEditOpen(true);
  };

  const handleShowDetails = (l: Lancamento) => {
    setSharedLancamento(l);
    setIsSharedDetailsOpen(true);
  };

  const handleStartDelete = (l: Lancamento) => {
    setDeletingLancamento(l);
    setShowDeleteConfirm(true);
  };

  // Invoice Payment Confirmation State
  const [isConfirmPayOpen, setIsConfirmPayOpen] = useState(false);
  const [cardForPayment, setCardForPayment] = useState<Cartao | null>(null);
  const [valueForPayment, setValueForPayment] = useState(0);
  const [isTransferEnabled, setIsTransferEnabled] = useState(false);
  const [transferSourceId, setTransferSourceId] = useState('');
  const [transferTargetId, setTransferTargetId] = useState('');

  // Indefinidas states (filter, sort, update value modal, finalize modal)
  const [provavelFilter, setProvavelFilter] = useState<'all' | 'conta' | 'cartao' | 'receita' | 'despesa'>('all');
  const [provavelSortBy, setProvavelSortBy] = useState<'valor' | 'nome'>('valor');
  const [provavelSortOrder, setProvavelSortOrder] = useState<'asc' | 'desc'>('desc');

  const [updatingProvavelLanc, setUpdatingProvavelLanc] = useState<Lancamento | null>(null);
  const [updateProvavelMode, setUpdateProvavelMode] = useState<'add' | 'set'>('add');
  const [updateProvavelInput, setUpdateProvavelInput] = useState<string>('');

  const [finalizingProvavelLanc, setFinalizingProvavelLanc] = useState<Lancamento | null>(null);
  const [finalizeValor, setFinalizeValor] = useState<string>('');
  const [finalizeTargetType, setFinalizeTargetType] = useState<'conta' | 'cartao'>('conta');
  const [finalizeContaId, setFinalizeContaId] = useState<string>('');
  const [finalizeCartaoId, setFinalizeCartaoId] = useState<string>('');
  const [finalizeMonthYear, setFinalizeMonthYear] = useState<string>(() => {
    const today = new Date();
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  });

  const handleOpenUpdateProvavel = (l: Lancamento) => {
    setUpdatingProvavelLanc(l);
    setUpdateProvavelMode('add');
    setUpdateProvavelInput('');
  };

  const handleConfirmUpdateProvavel = () => {
    if (!updatingProvavelLanc || !onEditLancamento) return;
    const inputVal = parseCurrencyInput(updateProvavelInput);
    if (isNaN(inputVal) || inputVal <= 0) {
      window.showToast?.('Por favor, digite um valor válido.', 'erro');
      return;
    }

    const newTotal = updateProvavelMode === 'add'
      ? Number((updatingProvavelLanc.valor + inputVal).toFixed(2))
      : Number(inputVal.toFixed(2));

    const updatedFields: Partial<Lancamento> = { valor: newTotal };
    if (updatingProvavelLanc.valorOriginal === undefined) {
      updatedFields.valorOriginal = updatingProvavelLanc.valor;
    }

    onEditLancamento(updatingProvavelLanc.id, updatedFields, 'este');
    window.showToast?.(
      updateProvavelMode === 'add'
        ? `Valor somado! Novo total: R$ ${formatCurrency(newTotal)}`
        : `Valor atualizado para R$ ${formatCurrency(newTotal)}!`,
      'sucesso'
    );
    setUpdatingProvavelLanc(null);
    setUpdateProvavelInput('');
  };

  const handleOpenFinalizeProvavel = (l: Lancamento) => {
    setFinalizingProvavelLanc(l);
    setFinalizeValor(formatCurrency(l.valor));
    const isRecProv = l.tipo === 'receita_provavel';
    const hasCard = !isRecProv && Boolean(l.cartaoId);
    setFinalizeTargetType(isRecProv ? 'conta' : hasCard ? 'cartao' : (contas.length > 0 ? 'conta' : 'cartao'));
    const mainContaId = contas.find(c => c.isMain)?.id || contas[0]?.id || '';
    setFinalizeContaId(l.contaId || mainContaId);
    setFinalizeCartaoId(l.cartaoId || cartoes[0]?.id || '');
    setFinalizeMonthYear(currentDate);
  };

  const handleShiftFinalizeMonth = (dir: 'prev' | 'next') => {
    const [year, month] = finalizeMonthYear.split('-').map(Number);
    let targetMonth = dir === 'prev' ? month - 1 : month + 1;
    let targetYear = year;
    if (targetMonth === 0) {
      targetMonth = 12;
      targetYear -= 1;
    } else if (targetMonth === 13) {
      targetMonth = 1;
      targetYear += 1;
    }
    setFinalizeMonthYear(`${targetYear}-${String(targetMonth).padStart(2, '0')}`);
  };

  const handleConfirmFinalizeProvavel = () => {
    if (!finalizingProvavelLanc || !onFinalizeProvavel) return;
    const parsedValor = parseCurrencyInput(finalizeValor);
    if (isNaN(parsedValor) || parsedValor <= 0) {
      window.showToast?.('Por favor, informe um valor válido para efetivação.', 'erro');
      return;
    }
    if (finalizeTargetType === 'conta' && !finalizeContaId) {
      window.showToast?.('Por favor, selecione uma conta bancária.', 'erro');
      return;
    }
    if (finalizeTargetType === 'cartao' && !finalizeCartaoId) {
      window.showToast?.('Por favor, selecione um cartão de crédito.', 'erro');
      return;
    }

    onFinalizeProvavel(finalizingProvavelLanc.id, {
      valor: parsedValor,
      targetType: finalizeTargetType,
      contaId: finalizeTargetType === 'conta' ? finalizeContaId : undefined,
      cartaoId: finalizeTargetType === 'cartao' ? finalizeCartaoId : undefined,
      monthYear: finalizeMonthYear
    });

    window.showToast?.(
      finalizingProvavelLanc.fixar
        ? `"${finalizingProvavelLanc.descricao}" finalizada em ${getMonthNamePortuguese(finalizeMonthYear)} e relançada em Indefinidas!`
        : `"${finalizingProvavelLanc.descricao}" finalizada em ${getMonthNamePortuguese(finalizeMonthYear)}!`,
      'sucesso'
    );
    setFinalizingProvavelLanc(null);
  };

  const getMonthNamePortuguese = (monthYearStr: string) => {
    const [year, month] = monthYearStr.split('-').map(Number);
    const months = [
      'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
      'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
    ];
    return `${months[month - 1]} de ${year}`;
  };

  // Derived Values
  const periodStats = getPeriodStats(
    currentDate, 
    activeTab === 'contas' && selectedContaId !== 'all' ? selectedContaId : undefined,
    activeTab === 'cartoes' && selectedCartaoId !== 'all' ? selectedCartaoId : undefined
  );

  // Forecast data ignores account filters to always show total forecast for the card and forecast popup
  const forecastData = getForecastData(currentDate);

  // Total Probable / Indefinite Transactions (never filtered by month)
  const provavelLancamentos = React.useMemo(() => {
    return lancamentos.filter((l) => isProvavelLancamento(l));
  }, [lancamentos]);

  const hasReceitaProvavel = React.useMemo(() => {
    return provavelLancamentos.some((l) => l.tipo === 'receita_provavel');
  }, [provavelLancamentos]);

  const provaveisGrossExpensesAll = provavelLancamentos
    .filter((l) => l.tipo === 'despesa_provavel')
    .reduce((sum, l) => sum + l.valor, 0);
  const provaveisGrossReceitasAll = provavelLancamentos
    .filter((l) => l.tipo === 'receita_provavel')
    .reduce((sum, l) => sum + l.valor, 0);
  const provaveisSum = hasReceitaProvavel
    ? Number((provaveisGrossReceitasAll - provaveisGrossExpensesAll).toFixed(2))
    : provaveisGrossExpensesAll;

  const activeProvaveisForMonth = React.useMemo(() => {
    return provavelLancamentos.filter((l) => !l.mesesFinalizados?.includes(currentDate));
  }, [provavelLancamentos, currentDate]);

  const provaveisExpensesGrossForMonth = React.useMemo(() => {
    return activeProvaveisForMonth
      .filter((l) => l.tipo === 'despesa_provavel')
      .reduce((sum, l) => sum + l.valor, 0);
  }, [activeProvaveisForMonth]);

  const provaveisReceitasGrossForMonth = React.useMemo(() => {
    return activeProvaveisForMonth
      .filter((l) => l.tipo === 'receita_provavel')
      .reduce((sum, l) => sum + l.valor, 0);
  }, [activeProvaveisForMonth]);

  const provaveisReimbForMonth = React.useMemo(() => {
    return activeProvaveisForMonth.reduce((sum, l) => sum + getProvavelReimbursementValue(l), 0);
  }, [activeProvaveisForMonth]);

  const provaveisSumForMonth = getTotalProvaveisValue
    ? getTotalProvaveisValue(currentDate)
    : activeProvaveisForMonth.reduce((sum, l) => sum - getProvavelBalanceDelta(l), 0);
  const isCurrentMonthDefined = mesesDefinidos.includes(currentDate);

  const filteredProvaveis = React.useMemo(() => {
    const base = provavelLancamentos.filter((l) => {
      if (provavelFilter === 'conta') return Boolean(l.contaId) && !l.cartaoId;
      if (provavelFilter === 'cartao') return Boolean(l.cartaoId);
      if (provavelFilter === 'receita') return l.tipo === 'receita_provavel';
      if (provavelFilter === 'despesa') return l.tipo === 'despesa_provavel';
      return true;
    });
    return [...base].sort((a, b) => {
      const comp = provavelSortBy === 'valor'
        ? a.valor - b.valor
        : a.descricao.localeCompare(b.descricao, 'pt-BR');
      return provavelSortOrder === 'asc' ? comp : -comp;
    });
  }, [provavelLancamentos, provavelFilter, provavelSortBy, provavelSortOrder]);

  // Custom calculation: Sum of all expenses, regardless of consolidation status, plus card invoices
  const dashboardExpenseLancamentos = React.useMemo(() => {
    let sum = 0;
    lancamentos.forEach((l) => {
      if (l.tipo === 'despesa' && l.data.startsWith(currentDate)) {
        if (activeTab === 'contas') {
          if (selectedContaId === 'all' || l.contaId === selectedContaId) {
            sum += l.valor;
          }
        }
      }
    });
    return sum;
  }, [lancamentos, currentDate, activeTab, selectedContaId]);

  const dashboardExpenseCartoes = React.useMemo(() => {
    if (activeTab === 'cartoes') {
      if (selectedCartaoId === 'all') {
        return getTotalInvoicesValue(currentDate);
      } else {
        return getCardInvoiceValue(selectedCartaoId, currentDate);
      }
    } else {
      if (selectedContaId === 'all') {
        return getTotalInvoicesValue(currentDate);
      } else {
        let sum = 0;
        const linkedCards = cartoes.filter(c => c.contaVinculadaId === selectedContaId);
        linkedCards.forEach((card) => {
          sum += getCardInvoiceValue(card.id, currentDate);
        });
        return sum;
      }
    }
  }, [cartoes, currentDate, activeTab, selectedContaId, selectedCartaoId, getCardInvoiceValue, getTotalInvoicesValue]);

  const dashboardTotalExpenses = dashboardExpenseLancamentos + dashboardExpenseCartoes;

  const {
    net: dashboardExpenseProvaveis,
    gross: dashboardExpenseProvaveisGross,
    reimb: dashboardExpenseProvaveisReimb
  } = React.useMemo(() => {
    if (isCurrentMonthDefined) return { net: 0, gross: 0, reimb: 0 };
    const activeExpenseProvaveis = activeProvaveisForMonth.filter(
      (l) => l.tipo === 'despesa_provavel'
    );
    let matching = activeExpenseProvaveis;
    if (activeTab === 'cartoes') {
      matching = activeExpenseProvaveis.filter((l) =>
        selectedCartaoId === 'all' ? Boolean(l.cartaoId) : l.cartaoId === selectedCartaoId
      );
    } else if (activeTab === 'contas') {
      if (selectedContaId !== 'all') {
        const linkedCardIds = new Set(
          cartoes.filter((c) => c.contaVinculadaId === selectedContaId).map((c) => c.id)
        );
        matching = activeExpenseProvaveis.filter(
          (l) =>
            l.contaId === selectedContaId ||
            (l.cartaoId ? linkedCardIds.has(l.cartaoId) : false)
        );
      }
    } else {
      return { net: 0, gross: 0, reimb: 0 };
    }

    return matching.reduce(
      (acc, l) => ({
        net: Number((acc.net + getProvavelEffectiveValue(l)).toFixed(2)),
        gross: Number((acc.gross + l.valor).toFixed(2)),
        reimb: Number((acc.reimb + getProvavelReimbursementValue(l)).toFixed(2))
      }),
      { net: 0, gross: 0, reimb: 0 }
    );
  }, [
    isCurrentMonthDefined,
    activeProvaveisForMonth,
    activeTab,
    selectedContaId,
    selectedCartaoId,
    cartoes
  ]);

  // Custom calculation: Sum of all revenues (receitas) regardless of consolidation
  const dashboardTotalReceitas = React.useMemo(() => {
    let sum = 0;
    lancamentos.forEach((l) => {
      if (l.tipo !== 'receita') return;
      if (!l.data.startsWith(currentDate)) return;
      if (l.isShared && !l.id.startsWith('reimb-')) return;

      if (activeTab === 'contas') {
        if (selectedContaId === 'all' || l.contaId === selectedContaId) {
          sum += l.valor;
        }
      } else if (activeTab === 'cartoes') {
        if (selectedCartaoId === 'all') {
          sum += l.valor;
        }
      }
    });
    return sum;
  }, [lancamentos, currentDate, activeTab, selectedContaId, selectedCartaoId]);

  const {
    net: dashboardReceitaProvaveis,
    gross: dashboardReceitaProvaveisGross,
    reimb: dashboardReceitaProvaveisReimb
  } = React.useMemo(() => {
    if (isCurrentMonthDefined) return { net: 0, gross: 0, reimb: 0 };
    const activeReceitaProvaveis = activeProvaveisForMonth.filter(
      (l) => l.tipo === 'receita_provavel'
    );
    let matching = activeReceitaProvaveis;
    if (activeTab === 'contas') {
      if (selectedContaId !== 'all') {
        matching = activeReceitaProvaveis.filter((l) => l.contaId === selectedContaId);
      }
    } else if (activeTab === 'cartoes') {
      if (selectedCartaoId !== 'all') {
        return { net: 0, gross: 0, reimb: 0 };
      }
    } else {
      return { net: 0, gross: 0, reimb: 0 };
    }

    return matching.reduce(
      (acc, l) => ({
        net: Number((acc.net + getProvavelEffectiveValue(l)).toFixed(2)),
        gross: Number((acc.gross + l.valor).toFixed(2)),
        reimb: Number((acc.reimb + getProvavelReimbursementValue(l)).toFixed(2))
      }),
      { net: 0, gross: 0, reimb: 0 }
    );
  }, [
    isCurrentMonthDefined,
    activeProvaveisForMonth,
    activeTab,
    selectedContaId,
    selectedCartaoId
  ]);

  // Filtered launches inside the selected month-year
  const filteredLancamentos = lancamentos.filter((l) => {
    if (isProvavelLancamento(l)) return false;
    if (l.tipo === 'receita' && l.isShared && !l.id.startsWith('reimb-')) return false;

    const inMonth = l.data.startsWith(currentDate);
    if (!inMonth) return false;

    if (activeTab === 'contas') {
      // Account mode: either all accounts or specific
      if (selectedContaId !== 'all') {
        if (l.tipo === 'transferencia') {
          return l.contaId === selectedContaId || l.paraContaId === selectedContaId;
        }
        return l.contaId === selectedContaId;
      }
      return l.tipo !== 'despesa_cartao'; // exclude card expenses when looking at general cash accounts
    } else if (activeTab === 'cartoes') {
      // Cards mode: either all cards or specific
      if (selectedCartaoId !== 'all') {
        return l.tipo === 'despesa_cartao' && l.cartaoId === selectedCartaoId;
      }
      return l.tipo === 'despesa_cartao';
    }
    return false;
  });

  // Sorting logic with full chronological date comparison
  const sortedLancamentos = [...filteredLancamentos].sort((a, b) => {
    const aDateStr = getLancamentoSortDate(a);
    const bDateStr = getLancamentoSortDate(b);

    let comparison = 0;
    if (sortBy === 'data') {
      const aTime = new Date(aDateStr.includes('T') ? aDateStr : `${aDateStr}T00:00:00`).getTime();
      const bTime = new Date(bDateStr.includes('T') ? bDateStr : `${bDateStr}T00:00:00`).getTime();
      comparison = aTime - bTime;
      if (isNaN(comparison) || comparison === 0) {
        comparison = aDateStr.localeCompare(bDateStr);
      }
    } else if (sortBy === 'valor') {
      comparison = a.valor - b.valor;
    } else if (sortBy === 'nome') {
      comparison = a.descricao.localeCompare(b.descricao, 'pt-BR');
    }

    if (comparison === 0) {
      const aTime = new Date(aDateStr.includes('T') ? aDateStr : `${aDateStr}T00:00:00`).getTime();
      const bTime = new Date(bDateStr.includes('T') ? bDateStr : `${bDateStr}T00:00:00`).getTime();
      const timeDiff = bTime - aTime;
      if (!isNaN(timeDiff) && timeDiff !== 0) {
        return timeDiff;
      }
      return (b.id || '').localeCompare(a.id || '');
    }

    return sortOrder === 'asc' ? comparison : -comparison;
  });

  // Pay invoice handler inside dashboard (opens confirmation step)
  const handlePayInvoice = (cartaoId: string) => {
    const invoiceValue = getCardInvoiceValue(cartaoId, currentDate);
    if (invoiceValue <= 0) {
      window.showToast?.('Esta fatura já está zerada ou não possui lançamentos neste período.', 'erro');
      return;
    }

    const card = cartoes.find((c) => c.id === cartaoId);
    if (card) {
      setCardForPayment(card);
      setValueForPayment(invoiceValue);
      setTransferTargetId(card.contaVinculadaId || '');
      setTransferSourceId('');
      setIsTransferEnabled(false);
      setIsConfirmPayOpen(true);
    }
  };

  const handleConfirmInvoiceAdjust = () => {
    if (!invoiceAdjustCard || !onAddLancamento) return;

    const newValue = parseCurrencyInput(newInvoiceValue);
    if (isNaN(newValue) || newValue < 0) {
      window.showToast?.('Por favor, insira um valor de fatura válido.', 'erro');
      return;
    }

    const currentValue = getCardInvoiceValue ? getCardInvoiceValue(invoiceAdjustCard.id, currentDate) : 0;
    const diff = newValue - currentValue;

    if (Math.abs(diff) < 0.01) {
      window.showToast?.('Nenhuma alteração detectada no valor da fatura.', 'info');
      setIsInvoiceModalOpen(false);
      return;
    }

    // Determine the date of the adjusting transaction: last day of the selected month
    const [year, month] = currentDate.split('-').map(Number);
    const lastDay = new Date(year, month, 0).getDate();
    const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

    onAddLancamento({
      tipo: 'despesa_cartao',
      valor: Math.abs(diff),
      recebidoPagoEfetivado: true,
      estorno: diff < 0,
      data: dateStr,
      dataCompra: dateStr,
      descricao: `Ajuste de Fatura: ${invoiceAdjustCard.nome}`,
      cartaoId: invoiceAdjustCard.id,
    });
    
    setIsInvoiceModalOpen(false);
    window.showToast?.('Fatura ajustada com sucesso!', 'sucesso');
  };

  const handleExecuteInvoicePayment = () => {
    if (!cardForPayment) return;

    // 1. If transfer is enabled, create the transfer lancamento
    if (isTransferEnabled && transferSourceId && transferTargetId && onAddLancamento) {
      onAddLancamento({
        descricao: `Transferência para Pagamento Fatura ${cardForPayment.nome}`,
        valor: valueForPayment,
        data: new Date().toISOString().split('T')[0],
        tipo: 'transferencia',
        contaId: transferSourceId,
        paraContaId: transferTargetId,
        categoriaId: '',
        recebidoPagoEfetivado: true,
        fixoRecorrente: false,
        parcelado: false
      });
    }

    // 2. Execute the invoice payment itself
    // If we transferred to the target account, we should pay FROM that target account
    // handleConfirmInvoicePayment handles the debit in the linked account.
    onConfirmInvoicePayment(cardForPayment.id, valueForPayment, currentDate, transferTargetId || undefined);
    
    // Close modals
    setIsConfirmPayOpen(false);
    setCardForPayment(null);
    setActivePopup(null);
  };

  return (
    <div className="w-full flex-1 flex flex-col space-y-6">
      
      {/* 1. Header Row */}
      <div className="flex items-center justify-between pb-2">
        <div className="flex items-center gap-3">
          <button 
            onClick={onOpenMenu}
            className="md:hidden p-2 rounded-[12px] bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] text-[var(--text-general)]"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="4" x2="20" y1="12" y2="12"></line><line x1="4" x2="20" y1="6" y2="6"></line><line x1="4" x2="20" y1="18" y2="18"></line></svg>
          </button>
          <div>
            <h2 className="text-3xl font-extrabold text-[var(--text-general)] tracking-tight">Fluc</h2>
          </div>
        </div>

        {/* Action Controls: Toggle, Add */}
        <div className="flex items-center gap-2">
          {/* New Transaction Button */}
          <button
            ref={headerAddButtonRef}
            onClick={onOpenAddModal}
            className={`flex w-10 h-10 rounded-full text-white items-center justify-center hover:opacity-90 transition-all cursor-pointer ${
              activeTab === 'provaveis' ? 'bg-[#6c00ff]' : 'bg-[var(--bg-secondary)]'
            }`}
            title={activeTab === 'provaveis' ? 'Adicionar Lançamento Indefinido' : 'Adicionar Lançamento'}
            id="fab-add-launch"
          >
            <Plus size={20} className="stroke-[2.5]" />
          </button>
          {/* Sync Status */}
          <SyncStatusIcon onClick={onOpenSyncModal} />
        </div>
      </div>

      {/* 2. Top Tab Selector (Contas vs Cartões vs Prováveis) */}
      <div id="dashboard-accounts-cards-tabs" className="flex bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] p-1.5 rounded-[18px] text-xs sm:text-sm font-semibold w-full max-w-md">
        <button
          onClick={() => setActiveTab('contas')}
          className={`flex-1 py-2.5 px-3 rounded-[14px] flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            activeTab === 'contas'
              ? 'bg-[var(--bg-secondary)] text-white border border-[var(--bg-secondary)]'
              : 'text-[var(--text-discreto)] hover:text-[var(--text-general)]'
          }`}
        >
          <Wallet size={15} />
          <span>Contas</span>
        </button>
        <button
          onClick={() => setActiveTab('cartoes')}
          className={`flex-1 py-2.5 px-3 rounded-[14px] flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            activeTab === 'cartoes'
              ? 'bg-[var(--bg-secondary)] text-white border border-[var(--bg-secondary)]'
              : 'text-[var(--text-discreto)] hover:text-[var(--text-general)]'
          }`}
        >
          <CreditCard size={15} />
          <span>Cartões</span>
        </button>
        <button
          onClick={() => setActiveTab('provaveis')}
          className={`flex-1 py-2.5 px-3 rounded-[14px] flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            activeTab === 'provaveis'
              ? 'bg-[#6c00ff] text-white border border-[#6c00ff]'
              : 'text-[var(--text-discreto)] hover:text-[var(--text-general)]'
          }`}
        >
          <Clock size={15} />
          <span>Indefinidas</span>
        </button>
      </div>

      {activeTab === 'provaveis' ? (
        <div className="w-full flex-1 flex flex-col space-y-6">
          {/* Filter Pills for Prováveis */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs font-semibold">
              <button
                onClick={() => setProvavelFilter('all')}
                className={`px-3.5 py-2 tag-flat transition-colors shrink-0 cursor-pointer ${
                  provavelFilter === 'all'
                    ? 'bg-[#6c00ff] text-white'
                    : 'bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] text-[var(--text-discreto)] hover:text-[var(--text-general)]'
                }`}
              >
                Todos
              </button>
              <button
                onClick={() => setProvavelFilter('conta')}
                className={`px-3.5 py-2 tag-flat transition-colors shrink-0 flex items-center gap-1.5 cursor-pointer ${
                  provavelFilter === 'conta'
                    ? 'bg-[#6c00ff] text-white'
                    : 'bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] text-[var(--text-discreto)] hover:text-[var(--text-general)]'
                }`}
              >
                <Wallet size={13} />
                <span>Em Contas</span>
              </button>
              <button
                onClick={() => setProvavelFilter('cartao')}
                className={`px-3.5 py-2 tag-flat transition-colors shrink-0 flex items-center gap-1.5 cursor-pointer ${
                  provavelFilter === 'cartao'
                    ? 'bg-[#6c00ff] text-white'
                    : 'bg-[var(--bg-primary)] border-[var(--bg-tertiary)] text-[var(--text-discreto)] hover:text-[var(--text-general)]'
                }`}
              >
                <CreditCard size={13} />
                <span>Em Cartões</span>
              </button>
              <button
                onClick={() => setProvavelFilter('receita')}
                className={`px-3.5 py-2 tag-flat transition-colors shrink-0 flex items-center gap-1.5 cursor-pointer ${
                  provavelFilter === 'receita'
                    ? 'bg-[#00a2ff] text-white'
                    : 'bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] text-[var(--text-discreto)] hover:text-[var(--text-general)]'
                }`}
              >
                <TrendingUp size={13} />
                <span>Receitas</span>
              </button>
              <button
                onClick={() => setProvavelFilter('despesa')}
                className={`px-3.5 py-2 tag-flat transition-colors shrink-0 flex items-center gap-1.5 cursor-pointer ${
                  provavelFilter === 'despesa'
                    ? 'bg-[#d03c4d] text-white'
                    : 'bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] text-[var(--text-discreto)] hover:text-[var(--text-general)]'
                }`}
              >
                <TrendingDown size={13} />
                <span>Despesas</span>
              </button>
            </div>

            {/* MAIN PROVÁVEIS SUMMARY CARD */}
            <div className="card-flat p-6 flex flex-col justify-between min-h-[180px] relative overflow-hidden bg-gradient-to-br from-[var(--bg-primary)] to-[var(--bg-primary)]/80">
              <div className="absolute top-0 right-0 w-32 h-32 bg-[#6c00ff]/10 rounded-full blur-2xl -mr-8 -mt-8" />

              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-[var(--text-discreto)] uppercase tracking-widest">
                    {hasReceitaProvavel ? 'SALDO EM LANÇAMENTOS INDEFINIDOS' : 'TOTAL EM DESPESAS INDEFINIDAS'}
                  </span>
                </div>
                <h1 className="text-4xl font-extrabold text-[#6c00ff] mt-1 tracking-tight">
                  {hasReceitaProvavel && provaveisSum > 0 ? '+ ' : ''}R$ {formatCurrency(provaveisSum)}
                </h1>
                {hasReceitaProvavel && (
                  <p className="text-[11px] font-bold text-[var(--text-discreto)] mt-1">
                    <span className="text-[#00a2ff]">+ R$ {formatCurrency(provaveisGrossReceitasAll)}</span> receitas •{' '}
                    <span className="text-[#d03c4d]">- R$ {formatCurrency(provaveisGrossExpensesAll)}</span> despesas
                  </p>
                )}
                {(() => {
                  const netImpactForMonth = hasReceitaProvavel ? -provaveisSumForMonth : provaveisSumForMonth;
                  const differsFromSummary = Math.abs(netImpactForMonth - provaveisSum) >= 0.01;
                  if (!isCurrentMonthDefined && !differsFromSummary && Math.abs(provaveisReimbForMonth) < 0.01) {
                    return null;
                  }
                  const impactText = hasReceitaProvavel
                    ? `Influenciando este mês: ${netImpactForMonth >= 0 ? '+' : '-'} R$ ${formatCurrency(Math.abs(netImpactForMonth))}`
                    : `Influenciando este mês: R$ ${formatCurrency(provaveisSumForMonth)}`;
                  return (
                    <p className="text-[11px] font-bold text-[var(--text-discreto)] mt-1">
                      {isCurrentMonthDefined
                        ? 'Mês definido (sem influência na previsão)'
                        : Math.abs(provaveisReimbForMonth) >= 0.01
                          ? `Reembolsos: + R$ ${formatCurrency(provaveisReimbForMonth)} • ${impactText}`
                          : impactText}
                    </p>
                  );
                })()}
              </div>

              <div className="grid grid-cols-2 gap-4 border-t border-[var(--bg-tertiary)]/50 pt-4 mt-6">
                <div
                  onClick={() => setActivePopup('previsao')}
                  className="cursor-pointer hover:bg-[var(--bg-tertiary)]/30 p-2 -m-2 rounded-[16px] transition-colors"
                >
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] font-bold text-[var(--text-discreto)] uppercase tracking-wider">PREVISÃO DE SALDO</span>
                    <HelpCircle size={10} className="text-[var(--text-discreto)]" />
                  </div>
                  <div className="flex flex-wrap items-baseline gap-1.5 mt-0.5">
                    <p className={`text-sm font-bold ${forecastData.forecast > 0 ? 'text-[#00cc52]' : forecastData.forecast < 0 ? 'text-[#d03c4d]' : 'text-[var(--text-general)]'}`}>
                      R$ {formatCurrency(forecastData.forecast)}
                    </p>
                    {!isCurrentMonthDefined && Math.abs(provaveisSumForMonth) >= 0.01 && (
                      <span className="text-xs font-extrabold text-[#6c00ff]">
                        (R$ {formatCurrency(forecastData.forecast - provaveisSumForMonth)})
                      </span>
                    )}
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-[10px] font-bold text-[var(--text-discreto)] uppercase tracking-wider block">
                    LANÇAMENTOS
                  </span>
                  <p className="text-sm font-bold text-[var(--text-general)] mt-0.5">
                    {provavelLancamentos.length}{' '}
                    {hasReceitaProvavel
                      ? (provavelLancamentos.length === 1 ? 'lançamento indefinido' : 'lançamentos indefinidos')
                      : (provavelLancamentos.length === 1 ? 'despesa indefinida' : 'despesas indefinidas')}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* List of Probable Expenses / Income */}
          <div className="space-y-3">
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[var(--text-discreto)] uppercase tracking-wider">
                  Lançamentos Indefinidos
                </h3>
                <span className="text-xs font-semibold bg-[var(--bg-tertiary)] px-2.5 py-1 rounded-full text-[var(--text-discreto)]">
                  {filteredProvaveis.length} {filteredProvaveis.length === 1 ? 'item' : 'itens'}
                </span>
              </div>

              {filteredProvaveis.length > 0 && (
                <div className="flex flex-wrap gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                  {([
                    { id: 'valor', label: 'Valor' },
                    { id: 'nome', label: 'Nome' }
                  ] as const).map((opt) => {
                    const isActive = provavelSortBy === opt.id;
                    return (
                      <button
                        key={opt.id}
                        onClick={() => {
                          if (isActive) {
                            setProvavelSortOrder(provavelSortOrder === 'asc' ? 'desc' : 'asc');
                          } else {
                            setProvavelSortBy(opt.id);
                            setProvavelSortOrder(opt.id === 'nome' ? 'asc' : 'desc');
                          }
                        }}
                        className={`px-3 py-1.5 rounded-full text-[10px] font-bold flex items-center gap-1.5 transition-all border shrink-0 cursor-pointer ${
                          isActive
                            ? 'bg-[#6c00ff] border-transparent text-white'
                            : 'bg-[var(--bg-primary)] border-[var(--bg-tertiary)] text-[var(--text-discreto)] hover:text-[var(--text-general)]'
                        }`}
                      >
                        {opt.label}
                        {isActive && (
                          provavelSortOrder === 'asc' ? <ChevronUp size={10} /> : <ChevronDown size={10} />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {filteredProvaveis.length === 0 ? (
              <div className="bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] rounded-[24px] p-10 text-center text-[var(--text-discreto)]">
                <p className="text-sm font-medium">Nenhum lançamento indefinido cadastrado.</p>
                <p className="text-xs mt-1">Clique no botão "+" roxo para adicionar uma despesa ou receita indefinida.</p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredProvaveis.map((l, idx) => {
                  const cat = categorias.find((c) => c.id === l.categoriaId);
                  const isRecProv = l.tipo === 'receita_provavel';
                  const isCardTarget = !isRecProv && Boolean(l.cartaoId);
                  const targetCard = isCardTarget ? cartoes.find(cr => cr.id === l.cartaoId) : undefined;
                  const targetConta = !isCardTarget ? contas.find(c => c.id === l.contaId) : undefined;

                  return (
                    <div
                      key={`${l.id}-${idx}`}
                      className={`bg-[var(--bg-primary)] border ${isRecProv ? 'border-[#00a2ff]/30' : 'border-[#6c00ff]/30'} rounded-[20px] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-transform hover:scale-[1.005]`}
                    >
                      <div className="flex items-center gap-3">
                        <div className={`p-3 rounded-[14px] shrink-0 ${isRecProv ? 'bg-[#00a2ff]/20 text-[#00a2ff]' : 'bg-[#6c00ff]/20 text-[#6c00ff]'}`}>
                          <CategoryIcon name={cat?.nome} icon={cat?.icone} size={22} strokeWidth={2.3} />
                        </div>

                        <div className="min-w-0">
                          <h4 className="text-sm font-bold text-[var(--text-general)] truncate">
                            {l.descricao}
                          </h4>
                          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold text-[var(--text-discreto)] mt-0.5">
                            <span className="uppercase tracking-wider">{cat?.nome || 'Geral'}</span>
                            <span>•</span>
                            <div
                              className="px-1.5 py-0.5 rounded-[6px] flex items-center justify-center text-[9px] font-bold text-white shadow-xs"
                              style={{
                                backgroundColor: isCardTarget
                                  ? (targetCard?.cor || '#718096')
                                  : (targetConta?.cor || '#718096')
                              }}
                            >
                              <span className="truncate max-w-[90px]">
                                {isCardTarget
                                  ? (targetCard?.nome || 'Cartão')
                                  : (targetConta?.nome || 'Sem conta')}
                              </span>
                            </div>
                            {isRecProv && (
                              <span className="bg-[#00a2ff]/15 text-[#00a2ff] px-1.5 py-0.5 rounded-[4px] uppercase text-[8px] font-bold">
                                Receita
                              </span>
                            )}
                            {l.fixar && (
                              <span className={`${isRecProv ? 'bg-[#00a2ff]/15 text-[#00a2ff]' : 'bg-[#6c00ff]/15 text-[#6c00ff]'} px-1.5 py-0.5 rounded-[4px] uppercase text-[8px] font-bold inline-flex items-center gap-0.5`}>
                                <Pin size={8} /> Fixado
                              </span>
                            )}
                            {l.mesesFinalizados?.includes(currentDate) && (
                              <span className="bg-[#00cc52]/15 text-[#00cc52] px-1.5 py-0.5 rounded-[4px] uppercase text-[8px] font-bold inline-flex items-center gap-0.5">
                                <Check size={8} /> Finalizado neste mês
                              </span>
                            )}
                            {l.isShared && (
                              <span className="bg-[#ff006c]/15 text-[#ff006c] px-1.5 py-0.5 rounded-[4px] uppercase text-[8px] font-bold">Compartilhado</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:flex-col sm:items-end gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-[var(--bg-tertiary)]/50">
                        <div className="sm:text-right">
                          <p className={`text-sm font-extrabold whitespace-nowrap ${isRecProv ? 'text-[#00a2ff]' : 'text-[#6c00ff]'}`}>
                            {isRecProv ? '+' : '-'} R$ {formatCurrency(l.valor)}
                          </p>
                          {l.isShared && Math.abs(getProvavelReimbursementValue(l)) >= 0.01 && (
                            <p className="text-[10px] font-bold text-[#ff006c] whitespace-nowrap">
                              Reembolso: + R$ {formatCurrency(getProvavelReimbursementValue(l))} • {isRecProv ? 'Total' : 'Líq'}: R$ {formatCurrency(getProvavelEffectiveValue(l))}
                            </p>
                          )}
                          {l.fixar && l.valorOriginal !== undefined && Math.abs(l.valorOriginal - l.valor) >= 0.01 && (
                            <p className="text-[10px] font-semibold text-[var(--text-discreto)] whitespace-nowrap">
                              Original: R$ {formatCurrency(l.valorOriginal)}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenUpdateProvavel(l)}
                            className={`px-2.5 py-1.5 rounded-[10px] border text-[10px] font-extrabold flex items-center gap-1 transition-colors cursor-pointer ${
                              isRecProv
                                ? 'bg-[#00a2ff]/15 hover:bg-[#00a2ff]/25 text-[#00a2ff] border-[#00a2ff]/30'
                                : 'bg-[#6c00ff]/15 hover:bg-[#6c00ff]/25 text-[#6c00ff] border-[#6c00ff]/30'
                            }`}
                            title="Atualizar ou adicionar valor"
                          >
                            <PlusCircle size={12} />
                            <span>Atualizar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenFinalizeProvavel(l)}
                            className="px-2.5 py-1.5 bg-[#00cc52]/15 hover:bg-[#00cc52]/25 text-[#00cc52] rounded-[10px] border border-[#00cc52]/30 text-[10px] font-extrabold flex items-center gap-1 transition-colors cursor-pointer"
                            title="Finalizar e efetivar lançamento"
                          >
                            <CheckCircle size={12} />
                            <span>Finalizar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStartEdit(l)}
                            className="p-1.5 bg-[var(--bg-app)] hover:bg-[var(--bg-tertiary)] text-[var(--text-discreto)] hover:text-[var(--text-general)] rounded-[8px] border border-[var(--bg-tertiary)] transition-colors cursor-pointer"
                            title="Editar lançamento"
                          >
                            <Edit2 size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStartDelete(l)}
                            className="p-1.5 bg-[var(--bg-app)] hover:bg-red-500/15 text-[var(--text-discreto)] hover:text-red-500 rounded-[8px] border border-[var(--bg-tertiary)] hover:border-red-500/20 transition-colors cursor-pointer"
                            title="Apagar lançamento"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={currentDate}
          custom={direction}
          variants={slideVariants}
          initial="enter"
          animate="center"
          exit="exit"
          transition={{ type: 'tween', ease: 'easeInOut', duration: 0.25 }}
          drag="x"
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0.4}
          onDragEnd={(_, info) => {
            const threshold = 50;
            if (info.offset.x < -threshold) {
              handleMonthChange('next');
            } else if (info.offset.x > threshold) {
              handleMonthChange('prev');
            }
          }}
          className="w-full flex-1 flex flex-col space-y-6 touch-pan-y"
        >
          {/* 3. Account / Card Filter and Card Panel */}
          {activeTab === 'contas' ? (
        <div className="space-y-4">
          {/* Selector of Accounts */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs font-semibold">
            <button
              onClick={() => setSelectedContaId('all')}
              className={`px-3.5 py-2 tag-flat transition-colors shrink-0 ${
                selectedContaId === 'all'
                  ? 'bg-[var(--bg-secondary)] text-white'
                  : 'bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] text-[var(--text-discreto)] hover:text-[var(--text-general)]'
              }`}
            >
              Todas as Contas
            </button>
            {contas.map((c) => (
              <button
                key={c.id}
                onClick={() => setSelectedContaId(c.id)}
                className={`px-3.5 py-2 tag-flat border transition-colors shrink-0 flex items-center gap-1.5 ${
                  selectedContaId === c.id
                    ? 'bg-white text-[var(--bg-app)] font-bold border-white'
                    : 'bg-[var(--bg-primary)] border-[var(--bg-tertiary)] text-[var(--text-discreto)] hover:text-[var(--text-general)]'
                }`}
                style={selectedContaId === c.id ? undefined : { borderColor: c.cor + '40' }}
              >
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: c.cor }} />
                {c.nome}
              </button>
            ))}
          </div>

          {/* MAIN BANK CARD (DASHBOARD HIGHLIGHT) */}
          <div id="dashboard-balance-card" className="card-flat p-6 flex flex-col justify-between min-h-[180px] relative overflow-hidden bg-gradient-to-br from-[var(--bg-primary)] to-[var(--bg-primary)]/80">
            {/* Background pattern */}
            <div className="absolute top-0 right-0 w-32 h-32 bg-[var(--bg-secondary)]/10 rounded-full blur-2xl -mr-8 -mt-8" />
            
            {/* Top row: Saldo Total + Definir Mês */}
            <div className="flex items-start justify-between gap-3 relative z-10">
              <div 
                onClick={() => setActivePopup('saldo')}
                className="cursor-pointer hover:bg-[var(--bg-tertiary)]/30 p-2 -m-2 rounded-[16px] transition-colors flex-1 min-w-0"
              >
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-[var(--text-discreto)] uppercase tracking-widest">SALDO EM CONTAS</span>
                  <HelpCircle size={12} className="text-[var(--text-discreto)]" />
                </div>
                <h1 className="text-4xl font-extrabold text-[var(--text-general)] mt-1 tracking-tight">
                  R$ {formatCurrency(getSaldoAtual(currentDate))}
                </h1>
              </div>

              <label
                onClick={(e) => e.stopPropagation()}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-[12px] border transition-all cursor-pointer select-none shrink-0 ${
                  isCurrentMonthDefined
                    ? 'bg-[#6c00ff] border-[#6c00ff] text-white shadow-sm shadow-[#6c00ff]/25'
                    : 'bg-[#6c00ff]/15 hover:bg-[#6c00ff]/25 border-[#6c00ff]/35 text-[#6c00ff]'
                }`}
                title="Quando marcado, os lançamentos Indefinidos não influenciam a previsão deste mês"
              >
                <input
                  type="checkbox"
                  checked={isCurrentMonthDefined}
                  onChange={() => onToggleDefinedMonth?.(currentDate)}
                  className="sr-only"
                />
                <span
                  className={`w-4 h-4 rounded-[5px] flex items-center justify-center border-2 transition-colors ${
                    isCurrentMonthDefined
                      ? 'bg-white border-white text-[#6c00ff]'
                      : 'border-[#6c00ff] bg-transparent'
                  }`}
                >
                  {isCurrentMonthDefined && <Check size={11} className="stroke-[3]" />}
                </span>
                <span className="text-xs font-bold whitespace-nowrap">
                  Definir Mês
                </span>
              </label>
            </div>

            {/* Bottom row: Previsão de Saldo & Reservado */}
            <div className="grid grid-cols-2 gap-4 border-t border-[var(--bg-tertiary)]/50 pt-4 mt-6">
              {/* Previsão de Saldo */}
              <div 
                onClick={() => setActivePopup('previsao')}
                className="cursor-pointer hover:bg-[var(--bg-tertiary)]/30 p-2 -m-2 rounded-[16px] transition-colors"
              >
                <div className="flex items-center gap-1">
                  <span className="text-[10px] font-bold text-[var(--text-discreto)] uppercase tracking-wider">PREVISÃO DE SALDO</span>
                  <HelpCircle size={10} className="text-[var(--text-discreto)]" />
                </div>
                <div className="flex flex-wrap items-baseline gap-1.5 mt-0.5">
                  <p className={`text-sm font-bold ${forecastData.forecast > 0 ? 'text-[#00cc52]' : forecastData.forecast < 0 ? 'text-[#d03c4d]' : 'text-[var(--text-general)]'}`}>
                    R$ {formatCurrency(forecastData.forecast)}
                  </p>
                  {!isCurrentMonthDefined && Math.abs(provaveisSumForMonth) >= 0.01 && (
                    <span
                      className="text-xs font-extrabold text-[#6c00ff]"
                      title="Previsão considerando Despesas Indefinidas"
                    >
                      (R$ {formatCurrency(forecastData.forecast - provaveisSumForMonth)})
                    </span>
                  )}
                </div>
              </div>

              {/* Reservado */}
              <div 
                onClick={() => setActivePopup('reservado')}
                className="cursor-pointer hover:bg-[var(--bg-tertiary)]/30 p-2 -m-2 rounded-[16px] transition-colors text-right"
              >
                <div className="flex items-center justify-end gap-1">
                  <span className="text-[10px] font-bold text-[var(--text-discreto)] uppercase tracking-wider">RESERVADO</span>
                  <HelpCircle size={10} className="text-[var(--text-discreto)]" />
                </div>
                <p className="text-sm font-bold text-blue-500 mt-0.5">
                  R$ {formatCurrency(getTotalReservedValue())}
                </p>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Selector of Cards */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs font-semibold">
            <button
              onClick={() => setSelectedCartaoId('all')}
              className={`px-3.5 py-2 tag-flat transition-colors shrink-0 ${
                selectedCartaoId === 'all'
                  ? 'bg-[var(--bg-secondary)] text-white'
                  : 'bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] text-[var(--text-discreto)] hover:text-[var(--text-general)]'
              }`}
            >
              Todos os Cartões
            </button>
            {cartoes.map((card) => (
              <button
                key={card.id}
                onClick={() => setSelectedCartaoId(card.id)}
                className={`px-3.5 py-2 tag-flat border transition-colors shrink-0 flex items-center gap-1.5 ${
                  selectedCartaoId === card.id
                    ? 'bg-white text-[var(--bg-app)] font-bold border-white'
                    : 'bg-[var(--bg-primary)] border-[var(--bg-tertiary)] text-[var(--text-discreto)] hover:text-[var(--text-general)]'
                }`}
                style={selectedCartaoId === card.id ? undefined : { borderColor: card.cor + '40' }}
              >
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: card.cor }} />
                {card.nome}
              </button>
            ))}
          </div>

          {/* MAIN CREDIT CARD (DASHBOARD HIGHLIGHT) */}
          <div className="card-flat p-6 flex flex-col justify-between min-h-[180px] relative overflow-hidden bg-gradient-to-br from-[var(--bg-primary)] to-[var(--bg-primary)]/80">
            {/* Background pattern */}
            <div className="absolute top-0 right-0 w-32 h-32 bg-[var(--color-cartao)]/10 rounded-full blur-2xl -mr-8 -mt-8" />

            {/* Top row: Invoice value */}
            <div className="flex justify-between items-start">
              <div 
                onClick={() => setActivePopup('fatura')}
                className="cursor-pointer hover:bg-[var(--bg-tertiary)]/30 p-2 -m-2 rounded-[16px] transition-colors inline-block"
              >
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-[var(--text-discreto)] uppercase tracking-widest">VALOR DAS FATURAS ({getMonthNamePortuguese(currentDate)})</span>
                  <HelpCircle size={12} className="text-[var(--text-discreto)]" />
                </div>
                <h1 className="text-4xl font-extrabold text-[#ed793a] mt-1 tracking-tight">
                  R$ {formatCurrency(getTotalInvoicesValue(currentDate, selectedCartaoId === 'all' ? undefined : selectedCartaoId))}
                </h1>
              </div>

              {selectedCartaoId !== 'all' && (
                <button
                  onClick={() => {
                    const card = cartoes.find(c => c.id === selectedCartaoId) || null;
                    setInvoiceAdjustCard(card);
                    if (card) {
                      setNewInvoiceValue(formatCurrency(getCardInvoiceValue(card.id, currentDate)));
                    } else {
                      setNewInvoiceValue('');
                    }
                    setIsInvoiceModalOpen(true);
                  }}
                  className="relative z-10 bg-[var(--bg-tertiary)] hover:opacity-90 text-[var(--text-general)] font-bold text-xs py-2 px-3 rounded-[12px] flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <Pencil size={12} />
                  <span>Ajustar</span>
                </button>
              )}
            </div>

            {/* Bottom Row: Action Confirm Payment */}
            <div className="flex items-center justify-between border-t border-[var(--bg-tertiary)]/50 pt-4 mt-6">
              <div>
                <span className="text-[10px] font-bold text-[var(--text-discreto)] uppercase tracking-wider block">CONTA VINCULADA</span>
                <span className="text-xs font-semibold text-[var(--text-general)]">
                  {selectedCartaoId === 'all' 
                    ? 'Múltiplas' 
                    : contas.find(c => c.id === cartoes.find(cr => cr.id === selectedCartaoId)?.contaVinculadaId)?.nome || 'Nenhuma'}
                </span>
              </div>
              
              <button
                onClick={() => setActivePopup('pagamento')}
                className="bg-[var(--color-cartao)] hover:opacity-90 text-white font-bold text-xs py-2.5 px-4 rounded-[14px] flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <CheckCircle size={14} />
                <span>Confirmar Pagamento</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. Month Selector */}
      <div id="dashboard-month-selector" className="flex items-center justify-between bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] p-3 rounded-[20px]">
        <button
          onClick={() => handleMonthChange('prev')}
          className="p-2 hover:bg-[var(--bg-app)] text-[var(--text-general)] rounded-full transition-colors cursor-pointer"
        >
          <ChevronLeft size={20} className="stroke-[2.5]" />
        </button>
        <span className="text-base font-extrabold text-[var(--text-general)] tracking-tight">
          {getMonthNamePortuguese(currentDate)}
        </span>
        <button
          onClick={() => handleMonthChange('next')}
          className="p-2 hover:bg-[var(--bg-app)] text-[var(--text-general)] rounded-full transition-colors cursor-pointer"
        >
          <ChevronRight size={20} className="stroke-[2.5]" />
        </button>
      </div>

      {/* 5. Income & Expense mini-widgets */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        {/* Income Widget */}
        <div 
          onClick={() => setActivePopup('receitas_detalhes')}
          className="bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] rounded-[20px] sm:rounded-[24px] p-3 sm:p-5 flex items-center gap-2.5 sm:gap-4 min-w-0 cursor-pointer hover:bg-[var(--bg-tertiary)]/20 transition-all"
        >
          <div className="p-2 sm:p-3 rounded-[12px] sm:rounded-[16px] bg-[#00cc52]/10 text-[#00cc52] shrink-0 flex items-center justify-center">
            <TrendingUp className="w-4 h-4 sm:w-[22px] sm:h-[22px] stroke-[2.5]" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1">
              <span className="text-[9px] sm:text-[10px] font-bold text-[var(--text-discreto)] uppercase tracking-wider block truncate">RECEITAS</span>
              <HelpCircle size={10} className="text-[var(--text-discreto)] shrink-0" />
            </div>
            <div className="flex flex-wrap items-baseline gap-1.5">
              <p className="text-sm xs:text-base sm:text-lg font-extrabold text-[#00cc52] tracking-tight truncate" title={formatCurrency(dashboardTotalReceitas)}>
                R$ {formatCurrency(dashboardTotalReceitas)}
              </p>
              {!isCurrentMonthDefined && Math.abs(dashboardReceitaProvaveis) >= 0.01 && (
                <span
                  className="text-xs font-extrabold text-[#6c00ff] whitespace-nowrap"
                  title="Total de receitas considerando Receitas Indefinidas"
                >
                  (R$ {formatCurrency(dashboardTotalReceitas + dashboardReceitaProvaveis)})
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Expense Widget */}
        <div 
          onClick={() => setActivePopup('despesas_detalhes')}
          className="bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] rounded-[20px] sm:rounded-[24px] p-3 sm:p-5 flex items-center gap-2.5 sm:gap-4 min-w-0 cursor-pointer hover:bg-[var(--bg-tertiary)]/20 transition-all"
        >
          <div className="p-2 sm:p-3 rounded-[12px] sm:rounded-[16px] bg-[#d03c4d]/10 text-[#d03c4d] shrink-0 flex items-center justify-center">
            <TrendingDown className="w-4 h-4 sm:w-[22px] sm:h-[22px] stroke-[2.5]" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1">
              <span className="text-[9px] sm:text-[10px] font-bold text-[var(--text-discreto)] uppercase tracking-wider block truncate">DESPESAS</span>
              <HelpCircle size={10} className="text-[var(--text-discreto)] shrink-0" />
            </div>
            <div className="flex flex-wrap items-baseline gap-1.5">
              <p className="text-sm xs:text-base sm:text-lg font-extrabold text-[#d03c4d] tracking-tight truncate" title={formatCurrency(dashboardTotalExpenses)}>
                R$ {formatCurrency(dashboardTotalExpenses)}
              </p>
              {!isCurrentMonthDefined && Math.abs(dashboardExpenseProvaveis) >= 0.01 && (
                <span
                  className="text-xs font-extrabold text-[#6c00ff] whitespace-nowrap"
                  title="Total de despesas considerando Despesas Indefinidas"
                >
                  (R$ {formatCurrency(dashboardTotalExpenses + dashboardExpenseProvaveis)})
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 6. List of Registered Transactions */}
      <div className="space-y-3">
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[var(--text-discreto)] uppercase tracking-wider">
              Lançamentos do Período
            </h3>
            <span className="text-xs font-semibold bg-[var(--bg-tertiary)] px-2.5 py-1 rounded-full text-[var(--text-discreto)]">
              {filteredLancamentos.length} {filteredLancamentos.length === 1 ? 'item' : 'itens'}
            </span>
          </div>

          {/* Sorting Controls */}
          {filteredLancamentos.length > 0 && (
            <div className="flex flex-wrap gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              {([
                { id: 'data', label: 'Data' },
                { id: 'valor', label: 'Valor' },
                { id: 'nome', label: 'Nome' }
              ] as const).map((opt) => {
                const isActive = sortBy === opt.id;
                return (
                  <button
                    key={opt.id}
                    onClick={() => {
                      if (isActive) {
                        setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
                      } else {
                        setSortBy(opt.id);
                        setSortOrder(opt.id === 'nome' ? 'asc' : 'desc');
                      }
                    }}
                    className={`px-3 py-1.5 rounded-full text-[10px] font-bold flex items-center gap-1.5 transition-all border shrink-0 cursor-pointer ${
                      isActive 
                        ? 'bg-[var(--bg-secondary)] border-transparent text-white' 
                        : 'bg-[var(--bg-primary)] border-[var(--bg-tertiary)] text-[var(--text-discreto)] hover:text-[var(--text-general)]'
                    }`}
                  >
                    {opt.label}
                    {isActive && (
                      sortOrder === 'asc' ? <ChevronUp size={10} /> : <ChevronDown size={10} />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {filteredLancamentos.length === 0 ? (
          <div className="bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] rounded-[24px] p-10 text-center text-[var(--text-discreto)]">
            <p className="text-sm font-medium">Nenhum lançamento registrado neste mês.</p>
            <p className="text-xs mt-1">Clique no botão "+" no topo para adicionar.</p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {sortedLancamentos.map((l, idx) => {
              const cat = categorias.find((c) => c.id === l.categoriaId);
              const isReimb = Boolean(l.isReimbursement || l.id?.startsWith('reimb-') || l.descricao?.startsWith('Reembolso:'));
              const isAjuste = Boolean(l.descricao?.toLowerCase().includes('ajuste') || cat?.nome?.toLowerCase() === 'ajuste' || l.categoriaId === 'cat-ajuste');
              const isRec = l.tipo === 'receita';
              const isRetiradaCof = l.tipo === 'retirada_cofrinho';
              const isDepositoCof = l.tipo === 'deposito_cofrinho';
              const isCof = isRetiradaCof || isDepositoCof || !!l.cofrinhoId || l.descricao.startsWith('Reserva:');
              const isCard = l.tipo === 'despesa_cartao';
              const isTransf = l.tipo === 'transferencia';
              const isPaid = l.recebidoPagoEfetivado;

              let typeColor = 'text-[var(--text-general)]';
              if (isReimb) typeColor = 'text-[#ff006c]';
              else if (isAjuste) typeColor = 'text-[#ed793a]';
              else if (isRec) typeColor = 'text-[#00cc52]';
              else if (isRetiradaCof) typeColor = 'text-[#1c7ae4]';
              else if (isDepositoCof) typeColor = 'text-[#1c7ae4]';
              else if (l.tipo === 'despesa') typeColor = 'text-[#d03c4d]';
              else if (isCard) {
                typeColor = l.fixoRecorrente 
                  ? (l.recebidoPagoEfetivado ? 'text-[#d03c4d]' : 'text-[#1c7ae4]')
                  : 'text-[#ed793a]';
              }
              else if (isTransf) typeColor = 'text-[#1c7ae4]';

              // Get readable origin-destination accounts for transfer
              const accountName = isTransf
                ? `${contas.find(c => c.id === l.contaId)?.nome} ➔ ${contas.find(c => c.id === l.paraContaId)?.nome}`
                : isCard
                  ? cartoes.find(cr => cr.id === l.cartaoId)?.nome || 'Cartão'
                  : contas.find(c => c.id === l.contaId)?.nome || 'Conta';

              return (
                <div 
                  key={`${l.id}-${idx}`}
                  className={`bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] rounded-[20px] p-4 flex items-center justify-between gap-4 transition-transform hover:scale-[1.01] ${
                    isCard && l.fixoRecorrente && !l.recebidoPagoEfetivado ? 'opacity-75 border-dashed border-[#1c7ae4]/40 bg-[var(--bg-primary)]/80' : ''
                  }`}
                >
                  <div className="flex items-center gap-3">
                    {/* Icon container */}
                    <div className={`p-3 rounded-[14px] ${
                      isReimb ? 'bg-[#ff006c]/20 text-[#ff006c]' :
                      isAjuste ? 'bg-[#ed793a]/20 text-[#ed793a]' :
                      isRec ? 'bg-[#00cc52]/20 text-[#00cc52]' :
                      isCof ? 'bg-[#1c7ae4]/20 text-[#1c7ae4]' :
                      isCard ? (
                        l.fixoRecorrente
                          ? (l.recebidoPagoEfetivado ? 'bg-[#d03c4d]/20 text-[#d03c4d]' : 'bg-[#1c7ae4]/20 text-[#1c7ae4]')
                          : 'bg-[#ed793a]/20 text-[#ed793a]'
                      ) :
                      isTransf ? 'bg-[#1c7ae4]/20 text-[#1c7ae4]' :
                      'bg-[#d03c4d]/20 text-[#d03c4d]'
                    }`}>
                      {isReimb ? (
                        <HandHelping size={22} strokeWidth={2.3} />
                      ) : isAjuste ? (
                        <Wrench size={22} strokeWidth={2.3} />
                      ) : isCof ? (
                        <PiggyBank size={22} strokeWidth={2.3} />
                      ) : (
                        <CategoryIcon name={cat?.nome} icon={cat?.icone} size={22} strokeWidth={2.3} />
                      )}
                    </div>
                    
                    <div>
                      <h4 className="text-sm font-bold text-[var(--text-general)]">
                        {l.descricao}
                      </h4>
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold text-[var(--text-discreto)] mt-0.5">
                        <span className="uppercase tracking-wider">{cat?.nome || (isCof ? 'Reserva / Cofrinho' : isTransf ? 'Transferência' : 'Geral')}</span>
                        <span>•</span>
                        <div className="flex items-center gap-1">
                          {isTransf ? (
                            <>
                              <div 
                                className="px-1.5 py-0.5 rounded-[6px] flex items-center justify-center text-[9px] font-bold text-white shadow-xs"
                                style={{ backgroundColor: contas.find(c => c.id === l.contaId)?.cor || '#718096' }}
                              >
                                <span className="truncate max-w-[60px]">{contas.find(c => c.id === l.contaId)?.nome || 'Conta'}</span>
                              </div>
                              <span className="text-[10px] text-[var(--text-discreto)]">➔</span>
                              <div 
                                className="px-1.5 py-0.5 rounded-[6px] flex items-center justify-center text-[9px] font-bold text-white shadow-xs"
                                style={{ backgroundColor: contas.find(c => c.id === l.paraContaId)?.cor || '#718096' }}
                              >
                                <span className="truncate max-w-[60px]">{contas.find(c => c.id === l.paraContaId)?.nome || 'Conta'}</span>
                              </div>
                            </>
                          ) : (
                            <div 
                              className="px-1.5 py-0.5 rounded-[6px] flex items-center justify-center text-[9px] font-bold text-white shadow-xs"
                              style={{ 
                                backgroundColor: isCard 
                                  ? cartoes.find(cr => cr.id === l.cartaoId)?.cor || '#718096' 
                                  : isCof 
                                    ? (cofrinhos.find(c => c.id === l.cofrinhoId) || cofrinhos.find(c => l.descricao.includes(c.nome)))?.cor || '#718096'
                                    : contas.find(c => c.id === l.contaId)?.cor || '#718096'
                              }}
                            >
                              <span className="truncate max-w-[80px]">
                                {isCard 
                                  ? cartoes.find(cr => cr.id === l.cartaoId)?.nome || 'Cartão'
                                  : isCof 
                                    ? (cofrinhos.find(c => c.id === l.cofrinhoId) || cofrinhos.find(c => l.descricao.includes(c.nome)))?.nome || 'Reserva'
                                    : contas.find(c => c.id === l.contaId)?.nome || 'Conta'}
                              </span>
                            </div>
                          )}
                          {isCard && l.fixoRecorrente && (
                            l.recebidoPagoEfetivado ? (
                              <span className="text-[#d03c4d] bg-[#d03c4d]/10 px-1.5 py-0.5 rounded-[4px] uppercase text-[8px] font-bold">Efetivado</span>
                            ) : (
                              <span className="text-[#1c7ae4] bg-[#1c7ae4]/10 px-1.5 py-0.5 rounded-[4px] uppercase text-[8px] font-bold">Aguardando Confirmação</span>
                            )
                          )}
                          {l.fixoRecorrente && (
                            <span className="bg-[var(--bg-tertiary)] text-[var(--text-discreto)] px-1 py-0.5 rounded-[4px] uppercase text-[8px] font-bold">Fixo</span>
                          )}
                          {l.parcelado && (
                            <span className="bg-[var(--bg-tertiary)] text-[var(--text-discreto)] px-1 py-0.5 rounded-[4px] uppercase text-[8px] font-bold">Parcelado</span>
                          )}
                        </div>
                      </div>
                      {(l.tipo === 'receita' || l.tipo === 'despesa' || isDepositoCof || isRetiradaCof) ? (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            if (onEditLancamento) {
                              onEditLancamento(l.id, { recebidoPagoEfetivado: !isPaid }, 'este');
                            }
                          }}
                          className={`mt-1.5 px-2 py-0.5 rounded-[6px] uppercase text-[9px] font-extrabold border transition-all flex items-center gap-1 cursor-pointer hover:scale-[1.03] active:scale-[0.97] select-none ${
                            isPaid 
                              ? (isRec || isRetiradaCof) 
                                ? 'bg-[#00cc52]/10 border-[#00cc52]/20 text-[#00cc52] hover:bg-[#00cc52]/20'
                                : 'bg-[#d03c4d]/10 border-[#d03c4d]/20 text-[#d03c4d] hover:bg-[#d03c4d]/20'
                              : 'bg-[#ed793a]/10 border-[#ed793a]/20 text-[#ed793a] hover:bg-[#ed793a]/20'
                          }`}
                          title={isPaid ? 'Marcar como Pendente' : 'Confirmar'}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${isPaid ? ((isRec || isRetiradaCof) ? 'bg-[#00cc52]' : 'bg-[#d03c4d]') : 'bg-[#ed793a]'}`} />
                          {isPaid ? (isRec ? 'Recebido' : isRetiradaCof ? 'Efetivado' : isDepositoCof ? 'Efetivado' : 'Pago') : (isRec ? 'Confirmar Recebido' : isRetiradaCof ? 'Confirmar Retirada' : isDepositoCof ? 'Confirmar Depósito' : 'Confirmar Pago')}
                        </button>
                      ) : !isPaid && !isCard && (
                        <span className="mt-1.5 text-[#ed793a] bg-[#ed793a]/10 px-1.5 py-0.5 rounded-[4px] uppercase text-[9px] font-bold inline-block">Pendente</span>
                      )}
                    </div>
                  </div>

                  <div className="text-right flex flex-col items-end gap-1">
                    <p className={`text-sm font-extrabold whitespace-nowrap ${typeColor}`}>
                      {isRec || isRetiradaCof || (isCard && l.estorno) ? '+' : '-'} R$ {formatCurrency(l.valor)}
                    </p>
                    <span className="text-[10px] font-bold text-[var(--text-discreto)]">
                      {formatDisplayDate(getLancamentoPrimaryDate(l, lancamentos))}
                    </span>
                    
                    <div className="flex items-center gap-1 mt-1">
                      {(l.isShared || l.isReimbursement) && (
                        <button
                          onClick={() => handleShowDetails(l)}
                          className="p-1.5 bg-[#ff006c]/10 hover:bg-[#ff006c]/20 text-[#ff006c] rounded-[8px] border border-[#ff006c]/20 transition-colors cursor-pointer"
                          title="Detalhes do compartilhamento"
                        >
                          <Info size={12} />
                        </button>
                      )}
                      {isCard && l.fixoRecorrente && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (onEditLancamento) {
                              const nextStatus = !l.recebidoPagoEfetivado;
                              onEditLancamento(l.id, { recebidoPagoEfetivado: nextStatus }, 'este');
                              window.showToast?.(
                                nextStatus ? 'Lançamento de cartão efetivado na fatura!' : 'Lançamento de cartão desativado (aguardando confirmação).',
                                nextStatus ? 'sucesso' : 'info'
                              );
                            }
                          }}
                          className={`px-2.5 py-1 rounded-[8px] text-[10px] font-bold uppercase tracking-wider border transition-all flex items-center gap-1.5 cursor-pointer hover:scale-[1.03] active:scale-[0.97] select-none ${
                            l.recebidoPagoEfetivado
                              ? 'bg-[#d03c4d]/15 border-[#d03c4d]/30 text-[#d03c4d] hover:bg-[#d03c4d]/25'
                              : 'bg-[#1c7ae4]/15 border-[#1c7ae4]/30 text-[#1c7ae4] hover:bg-[#1c7ae4]/25'
                          }`}
                          title={l.recebidoPagoEfetivado ? 'Lançamento efetivado na fatura. Clique para desativar.' : 'Lançamento desativado. Clique para efetivar na fatura.'}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${l.recebidoPagoEfetivado ? 'bg-[#d03c4d]' : 'bg-[#1c7ae4]'}`} />
                          <span>Efetivado</span>
                        </button>
                      )}
                      {!l.isReimbursement && (
                        <>
                          <button
                            onClick={() => handleStartEdit(l)}
                            className="p-1.5 bg-[var(--bg-app)] hover:bg-[var(--bg-tertiary)] text-[var(--text-discreto)] hover:text-[var(--text-general)] rounded-[8px] border border-[var(--bg-tertiary)] transition-colors cursor-pointer"
                            title="Editar lançamento"
                          >
                            <Edit2 size={12} />
                          </button>
                          <button
                            onClick={() => handleStartDelete(l)}
                            className="p-1.5 bg-[var(--bg-app)] hover:bg-red-500/15 text-[var(--text-discreto)] hover:text-red-500 rounded-[8px] border border-[var(--bg-tertiary)] hover:border-red-500/20 transition-colors cursor-pointer"
                            title="Apagar lançamento"
                          >
                            <Trash2 size={12} />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
        </motion.div>
      </AnimatePresence>
      )}

      {/* POPUP FLOATING OVERLAYS (EXACTLY AS SPECIFIED IN USER REQUIREMENT) */}
      
      {/* 1. SALDO SEPARADO POR CONTA POPUP */}
      {activePopup === 'saldo' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-sm bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] rounded-[24px] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[var(--text-general)]">Saldos por Conta</h3>
              <button onClick={() => setActivePopup(null)} className="p-1 rounded-full hover:bg-[var(--bg-app)] text-[var(--text-discreto)]">
                <X size={18} />
              </button>
            </div>
            <div className="space-y-2.5">
              {contas.map((c) => (
                <div key={c.id} className="flex items-center justify-between p-3 bg-[var(--bg-app)] rounded-[16px] border border-[var(--bg-tertiary)]">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: c.cor }} />
                    <span className="text-xs font-bold text-[var(--text-general)]">{c.nome}</span>
                  </div>
                  <span className="text-xs font-extrabold text-[var(--text-general)]">
                    R$ {formatCurrency(getSaldoAtual(currentDate, c.id))}
                  </span>
                </div>
              ))}
            </div>

            {contas.length > 0 && (
              <div className="pt-2.5 border-t border-[var(--bg-tertiary)] flex items-center justify-between font-extrabold text-xs text-[var(--text-general)]">
                <span>TOTAL CONSOLIDADO</span>
                <span className="text-[var(--bg-secondary)]">R$ {formatCurrency(getSaldoAtual(currentDate))}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. RESERVADO SEPARADO POR COFRINHO POPUP */}
      {activePopup === 'reservado' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-sm bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] rounded-[24px] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[var(--text-general)]">Valores Reservados</h3>
              <button onClick={() => setActivePopup(null)} className="p-1 rounded-full hover:bg-[var(--bg-app)] text-[var(--text-discreto)]">
                <X size={18} />
              </button>
            </div>
            {cofrinhos.length === 0 ? (
              <p className="text-xs text-[var(--text-discreto)] text-center">Nenhuma reserva cadastrada.</p>
            ) : (
              <div className="space-y-2.5">
                {cofrinhos.map((c) => (
                  <div key={c.id} className="flex items-center justify-between p-3 bg-[var(--bg-app)] rounded-[16px] border border-[var(--bg-tertiary)]">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: c.cor }} />
                      <span className="text-xs font-bold text-[var(--text-general)]">{c.nome}</span>
                    </div>
                    <span className="text-xs font-extrabold text-blue-500">
                      R$ {formatCurrency(c.saldoAtual)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. PREVISÃO DE SALDO CÁLCULOS POPUP */}
      {activePopup === 'previsao' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-sm bg-[var(--bg-primary)] border border(--bg-tertiary) rounded-[24px] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[var(--text-general)]">Previsão Detalhada</h3>
              <button onClick={() => setActivePopup(null)} className="p-1 rounded-full hover:bg-[var(--bg-app)] text-[var(--text-discreto)]">
                <X size={18} />
              </button>
            </div>
            
            <div className="space-y-2 text-xs">
              <div className="flex justify-between p-2.5 bg-[var(--bg-app)] rounded-[12px]">
                <span className="text-[var(--text-discreto)] font-bold">SALDO DO MÊS ANTERIOR</span>
                <span className="text-[var(--text-general)] font-bold">R$ {formatCurrency(forecastData.saldoMesAnterior)}</span>
              </div>
              <div className="flex justify-between p-2.5 bg-[var(--bg-app)] rounded-[12px]">
                <span className="text-[#00cc52] font-bold">RECEITAS CONSOLIDADAS</span>
                <span className="text-[#00cc52] font-bold">+ R$ {formatCurrency(forecastData.receitasConsolidadas)}</span>
              </div>
              <div className="flex justify-between p-2.5 bg-[var(--bg-app)] rounded-[12px]">
                <span className="text-[#00cc52] font-bold">RECEITAS PENDENTES</span>
                <span className="text-[#00cc52] font-bold">+ R$ {formatCurrency(forecastData.receitasPendentes)}</span>
              </div>
              <div className="flex justify-between p-2.5 bg-[var(--bg-app)] rounded-[12px]">
                <span className="text-[#d03c4d] font-bold">DESPESAS CONSOLIDADAS</span>
                <span className="text-[#d03c4d] font-bold">- R$ {formatCurrency(forecastData.despesasConsolidadas)}</span>
              </div>
              <div className="flex justify-between p-2.5 bg-[var(--bg-app)] rounded-[12px]">
                <span className="text-[#d03c4d] font-bold">DESPESAS PENDENTES</span>
                <span className="text-[#d03c4d] font-bold">- R$ {formatCurrency(forecastData.despesasPendentes)}</span>
              </div>
              <div className="flex justify-between p-2.5 bg-[var(--bg-app)] rounded-[12px]">
                <span className="text-[#ed793a] font-bold">FATURAS EM ABERTO</span>
                <span className="text-[#ed793a] font-bold">- R$ {formatCurrency(forecastData.activeInvoices)}</span>
              </div>
              
              <div className="border-t border-[var(--bg-tertiary)] pt-3 flex justify-between font-extrabold text-sm text-[var(--text-general)]">
                <span>PREVISÃO FINAL</span>
                <span className={forecastData.forecast > 0 ? 'text-[#00cc52]' : forecastData.forecast < 0 ? 'text-[#d03c4d]' : 'text-[var(--text-general)]'}>R$ {formatCurrency(forecastData.forecast)}</span>
              </div>
              {!isCurrentMonthDefined && (Math.abs(provaveisExpensesGrossForMonth) >= 0.01 || Math.abs(provaveisReceitasGrossForMonth) >= 0.01 || Math.abs(provaveisSumForMonth) >= 0.01) && (
                <>
                  {Math.abs(provaveisReceitasGrossForMonth) >= 0.01 && (
                    <div className="flex justify-between p-2.5 bg-[#00a2ff]/10 rounded-[12px] mt-1">
                      <span className="text-[#00a2ff] font-bold">RECEITAS INDEFINIDAS</span>
                      <span className="text-[#00a2ff] font-bold">+ R$ {formatCurrency(provaveisReceitasGrossForMonth)}</span>
                    </div>
                  )}
                  {Math.abs(provaveisExpensesGrossForMonth) >= 0.01 && (
                    <div className="flex justify-between p-2.5 bg-[#6c00ff]/10 rounded-[12px] mt-1">
                      <span className="text-[#6c00ff] font-bold">DESPESAS INDEFINIDAS</span>
                      <span className="text-[#6c00ff] font-bold">- R$ {formatCurrency(provaveisExpensesGrossForMonth)}</span>
                    </div>
                  )}
                  {Math.abs(provaveisReimbForMonth) >= 0.01 && (
                    <div className="flex justify-between p-2.5 bg-[#ff006c]/10 rounded-[12px]">
                      <span className="text-[#ff006c] font-bold">REEMBOLSOS INDEFINIDOS</span>
                      <span className="text-[#ff006c] font-bold">+ R$ {formatCurrency(provaveisReimbForMonth)}</span>
                    </div>
                  )}
                  <div className="flex justify-between pt-2 border-t border-dashed border-[#6c00ff]/30 font-extrabold text-sm text-[#6c00ff]">
                    <span>PREVISÃO C/ INDEFINIDAS</span>
                    <span>R$ {formatCurrency(forecastData.forecast - provaveisSumForMonth)}</span>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 4. FATURA DETALHADA SEPARADA POR CARTÃO POPUP */}
      {activePopup === 'fatura' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-sm bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] rounded-[24px] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[var(--text-general)]">Faturas por Cartão</h3>
              <button onClick={() => setActivePopup(null)} className="p-1 rounded-full hover:bg-[var(--bg-app)] text-[var(--text-discreto)]">
                <X size={18} />
              </button>
            </div>
            <div className="space-y-2.5">
              {cartoes.map((card) => (
                <div key={card.id} className="flex items-center justify-between p-3 bg-[var(--bg-app)] rounded-[16px] border border-[var(--bg-tertiary)]">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: card.cor }} />
                    <span className="text-xs font-bold text-[var(--text-general)]">{card.nome}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-extrabold text-[#ed793a]">
                      R$ {formatCurrency(getCardInvoiceValue(card.id, currentDate))}
                    </span>
                    <button 
                      onClick={() => {
                        setInvoiceAdjustCard(card);
                        setNewInvoiceValue(formatCurrency(getCardInvoiceValue(card.id, currentDate)));
                        setIsInvoiceModalOpen(true);
                        setActivePopup(null);
                      }}
                      className="p-1 hover:bg-[var(--bg-tertiary)] rounded-full text-[var(--text-discreto)] hover:text-[var(--text-general)]"
                    >
                      <Pencil size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 5. CONFIRMAR PAGAMENTO DE FATURA POPUP */}
      {activePopup === 'pagamento' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-sm bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] rounded-[24px] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[var(--text-general)]">Pagar Fatura</h3>
              <button onClick={() => setActivePopup(null)} className="p-1 rounded-full hover:bg-[var(--bg-app)] text-[var(--text-discreto)]">
                <X size={18} />
              </button>
            </div>
            
            <p className="text-xs text-[var(--text-discreto)]">
              Selecione o cartão para confirmar o pagamento da fatura deste mês. Isso debitará o valor correspondente da conta vinculada ao cartão.
            </p>

            <div className="space-y-2.5">
              {cartoes.map((card) => {
                const value = getCardInvoiceValue(card.id, currentDate);
                const conta = contas.find(c => c.id === card.contaVinculadaId);
                return (
                  <div 
                    key={card.id} 
                    className="p-3 bg-[var(--bg-app)] rounded-[16px] border border-[var(--bg-tertiary)] space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: card.cor }} />
                        <span className="text-xs font-bold text-[var(--text-general)]">{card.nome}</span>
                      </div>
                      <span className="text-xs font-extrabold text-[#ed793a]">
                        R$ {formatCurrency(value)}
                      </span>
                    </div>

                    <div className="flex justify-between items-center text-[10px] text-[var(--text-discreto)] pt-1 border-t border-[var(--bg-tertiary)]">
                      <span>Conta Débito: {conta?.nome || 'Nenhuma'}</span>
                      {value > 0 ? (
                        <button
                          onClick={() => handlePayInvoice(card.id)}
                          className="bg-[#00cc52] hover:opacity-95 text-white font-bold text-[9px] px-2.5 py-1 rounded-[8px] flex items-center gap-0.5 cursor-pointer"
                        >
                          <Check size={10} /> Pagar
                        </button>
                      ) : (
                        <span className="text-[#00cc52] font-semibold">Paga / Zerada</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 6. MODAL DE SELEÇÃO DE CONTA PARA CARTÃO SEM CONTA VINCULADA */}
      {payingCardWithoutAccount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-sm bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] rounded-[24px] p-6 space-y-4 text-center">
            <div>
              <span className="w-12 h-12 rounded-full bg-orange-500/10 text-[#ed793a] flex items-center justify-center mx-auto mb-3">
                <Wallet size={22} className="stroke-[2.5]" />
              </span>
              <h3 className="text-sm font-bold text-[var(--text-general)]">Selecione a Conta para Débito</h3>
              <p className="text-xs text-[var(--text-discreto)] mt-1.5">
                O cartão <span className="font-semibold text-[var(--text-general)]">{payingCardWithoutAccount.nome}</span> não possui uma conta bancária vinculada. Escolha de qual conta deseja debitar o valor de <span className="font-extrabold text-[#ed793a]">R$ {formatCurrency(payingCardValue)}</span>:
              </p>
            </div>

            <div className="space-y-2 max-h-[200px] overflow-y-auto pr-1">
              {contas.map((c) => (
                <button
                  key={c.id}
                  onClick={() => {
                    onConfirmInvoicePayment(payingCardWithoutAccount.id, payingCardValue, currentDate, c.id);
                    setPayingCardWithoutAccount(null);
                    setActivePopup(null);
                  }}
                  className="w-full p-3 bg-[var(--bg-app)] hover:bg-[var(--bg-tertiary)] border border-[var(--bg-tertiary)] rounded-[16px] flex items-center justify-between transition-all cursor-pointer group"
                >
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: c.cor }} />
                    <span className="text-xs font-bold text-[var(--text-general)] group-hover:text-[var(--text-general)]">{c.nome}</span>
                  </div>
                  <span className="text-[10px] text-[var(--text-discreto)]">Selecionar</span>
                </button>
              ))}

              <button
                onClick={() => {
                  onConfirmInvoicePayment(payingCardWithoutAccount.id, payingCardValue, currentDate);
                  setPayingCardWithoutAccount(null);
                  setActivePopup(null);
                }}
                className="w-full p-3 bg-red-500/5 hover:bg-red-500/10 border border-red-500/15 rounded-[16px] flex items-center justify-between transition-all cursor-pointer group"
              >
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-400" />
                  <span className="text-xs font-semibold text-red-500">Apenas dar baixa</span>
                </div>
                <span className="text-[10px] text-red-400">(Sem debitar de conta)</span>
              </button>
            </div>

            <div className="pt-2 border-t border-[var(--bg-tertiary)]">
              <button
                onClick={() => {
                  setPayingCardWithoutAccount(null);
                }}
                className="text-xs font-bold text-[var(--text-discreto)] hover:text-[var(--text-general)] py-1 transition-all cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DETALHAMENTO DE DESPESAS POPUP */}
      {activePopup === 'despesas_detalhes' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-sm bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] rounded-[24px] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[var(--text-general)]">Detalhamento de Despesas</h3>
                <p className="text-[10px] font-semibold text-[var(--text-discreto)] uppercase tracking-wider mt-0.5">
                  {getMonthNamePortuguese(currentDate)}
                </p>
              </div>
              <button 
                onClick={() => setActivePopup(null)} 
                className="p-1.5 rounded-full hover:bg-[var(--bg-app)] text-[var(--text-discreto)] transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3">
              {/* Lançamentos de Contas */}
              <div className="p-3.5 bg-[var(--bg-app)] border border-[var(--bg-tertiary)] rounded-[16px] space-y-1">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-bold text-[var(--text-general)]">Lançamentos (Contas)</span>
                  <span className="text-xs font-extrabold text-[#d03c4d]">
                    R$ {formatCurrency(dashboardExpenseLancamentos)}
                  </span>
                </div>
                <p className="text-[10px] text-[var(--text-discreto)]">
                  Soma de todas as despesas em contas, consolidadas ou pendentes.
                </p>
              </div>

              {/* Faturas de Cartões */}
              <div className="p-3.5 bg-[var(--bg-app)] border border-[var(--bg-tertiary)] rounded-[16px] space-y-1">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-bold text-[var(--text-general)]">Faturas dos Cartões</span>
                  <span className="text-xs font-extrabold text-[#ed793a]">
                    R$ {formatCurrency(dashboardExpenseCartoes)}
                  </span>
                </div>
                <p className="text-[10px] text-[var(--text-discreto)]">
                  Total das faturas de cartão de crédito no período.
                </p>
              </div>

              {/* Despesas Indefinidas */}
              {!isCurrentMonthDefined && (Math.abs(dashboardExpenseProvaveisGross) >= 0.01 || Math.abs(dashboardExpenseProvaveis) >= 0.01) && (
                <div className="p-3.5 bg-[#6c00ff]/10 border border-[#6c00ff]/30 rounded-[16px] space-y-1">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold text-[#6c00ff]">Despesas Indefinidas</span>
                    <span className="text-xs font-extrabold text-[#6c00ff]">
                      R$ {formatCurrency(dashboardExpenseProvaveis)}
                    </span>
                  </div>
                  <p className="text-[10px] text-[var(--text-discreto)]">
                    {Math.abs(dashboardExpenseProvaveisReimb) >= 0.01
                      ? `Bruto: R$ ${formatCurrency(dashboardExpenseProvaveisGross)} • Reembolsos compartilhados: - R$ ${formatCurrency(dashboardExpenseProvaveisReimb)} (já descontados).`
                      : 'Soma das despesas indefinidas que ainda influenciam este período.'}
                  </p>
                </div>
              )}

              {/* Total Geral */}
              <div className="p-4 bg-[var(--bg-tertiary)]/30 border border-[var(--bg-tertiary)] rounded-[16px] flex justify-between items-center gap-2">
                <span className="text-xs font-extrabold text-[var(--text-general)]">Total de Saídas</span>
                <div className="flex flex-wrap items-baseline justify-end gap-1.5">
                  <span className="text-sm font-extrabold text-[#d03c4d]">
                    R$ {formatCurrency(dashboardTotalExpenses)}
                  </span>
                  {!isCurrentMonthDefined && Math.abs(dashboardExpenseProvaveis) >= 0.01 && (
                    <span
                      className="text-xs font-extrabold text-[#6c00ff]"
                      title="Total de despesas considerando Despesas Indefinidas"
                    >
                      (R$ {formatCurrency(dashboardTotalExpenses + dashboardExpenseProvaveis)})
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="pt-1">
              <button
                onClick={() => setActivePopup(null)}
                className="w-full py-2.5 bg-[var(--bg-tertiary)] hover:bg-[var(--bg-tertiary)]/80 text-[var(--text-general)] text-xs font-bold rounded-[12px] transition-all cursor-pointer"
              >
                Fechar Detalhes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DETALHAMENTO DE RECEITAS POPUP */}
      {activePopup === 'receitas_detalhes' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-sm bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] rounded-[24px] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[var(--text-general)]">Detalhamento de Receitas</h3>
                <p className="text-[10px] font-semibold text-[var(--text-discreto)] uppercase tracking-wider mt-0.5">
                  {getMonthNamePortuguese(currentDate)}
                </p>
              </div>
              <button 
                onClick={() => setActivePopup(null)} 
                className="p-1.5 rounded-full hover:bg-[var(--bg-app)] text-[var(--text-discreto)] transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3">
              {/* Lançamentos de Contas */}
              <div className="p-3.5 bg-[var(--bg-app)] border border-[var(--bg-tertiary)] rounded-[16px] space-y-1">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-bold text-[var(--text-general)]">Lançamentos (Receitas)</span>
                  <span className="text-xs font-extrabold text-[#00cc52]">
                    R$ {formatCurrency(dashboardTotalReceitas)}
                  </span>
                </div>
                <p className="text-[10px] text-[var(--text-discreto)]">
                  Soma de todas as receitas em contas, consolidadas ou pendentes.
                </p>
              </div>

              {/* Receitas Indefinidas */}
              {!isCurrentMonthDefined && Math.abs(dashboardReceitaProvaveis) >= 0.01 && (
                <div className="p-3.5 bg-[#00a2ff]/5 border border-[#00a2ff]/30 rounded-[16px] space-y-1">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold text-[#00a2ff]">Receitas Indefinidas</span>
                    <span className="text-xs font-extrabold text-[#00a2ff]">
                      R$ {formatCurrency(dashboardReceitaProvaveis)}
                    </span>
                  </div>
                  <p className="text-[10px] text-[var(--text-discreto)]">
                    {Math.abs(dashboardReceitaProvaveisReimb) >= 0.01
                      ? `Bruto: R$ ${formatCurrency(dashboardReceitaProvaveisGross)} • Reembolsos compartilhados: + R$ ${formatCurrency(dashboardReceitaProvaveisReimb)} (já somados).`
                      : 'Soma das receitas indefinidas que ainda influenciam este período.'}
                  </p>
                </div>
              )}

              {/* Total Geral */}
              <div className="p-4 bg-[var(--bg-tertiary)]/30 border border-[var(--bg-tertiary)] rounded-[16px] flex justify-between items-center gap-2">
                <span className="text-xs font-extrabold text-[var(--text-general)]">Total de Entradas</span>
                <div className="flex flex-wrap items-baseline justify-end gap-1.5">
                  <span className="text-sm font-extrabold text-[#00cc52]">
                    R$ {formatCurrency(dashboardTotalReceitas)}
                  </span>
                  {!isCurrentMonthDefined && Math.abs(dashboardReceitaProvaveis) >= 0.01 && (
                    <span
                      className="text-xs font-extrabold text-[#6c00ff]"
                      title="Total de receitas considerando Receitas Indefinidas"
                    >
                      (R$ {formatCurrency(dashboardTotalReceitas + dashboardReceitaProvaveis)})
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="pt-1">
              <button
                onClick={() => setActivePopup(null)}
                className="w-full py-2.5 bg-[var(--bg-tertiary)] hover:bg-[var(--bg-tertiary)]/80 text-[var(--text-general)] text-xs font-bold rounded-[12px] transition-all cursor-pointer"
              >
                Fechar Detalhes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Transaction Modal */}
      {isEditOpen && editingLancamento && (
        <EditLancamentoModal
          isOpen={isEditOpen}
          onClose={() => {
            setIsEditOpen(false);
            setEditingLancamento(null);
          }}
          lancamento={editingLancamento}
          lancamentos={lancamentos}
          contas={contas}
          cartoes={cartoes}
          categorias={categorias}
          onSave={(id, updatedFields, mode) => {
            if (onEditLancamento) {
              onEditLancamento(id, updatedFields, mode);
              window.showToast?.('Lançamento atualizado com sucesso!', 'sucesso');
            }
          }}
        />
      )}

      {isSharedDetailsOpen && sharedLancamento && (
        <SharedLancamentoDetailsModal 
          isOpen={isSharedDetailsOpen}
          onClose={() => setIsSharedDetailsOpen(false)}
          lancamento={sharedLancamento}
          allLancamentos={lancamentos}
          contas={contas}
          onDeleteLancamento={onDeleteLancamento}
          onEditLancamento={onEditLancamento}
          onAddLancamento={onAddLancamento}
        />
      )}

      {/* Delete Confirmation Overlay Modal */}
      {showDeleteConfirm && deletingLancamento && (() => {
        const isGrouped = !isProvavelLancamento(deletingLancamento) && !!(deletingLancamento.grupoId || deletingLancamento.fixoRecorrente || deletingLancamento.parcelado);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs" id="delete-confirm-modal">
            <div className="w-full max-w-sm bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] rounded-[24px] overflow-hidden flex flex-col p-6 space-y-5 text-center">
              <div>
                <span className="w-12 h-12 rounded-full bg-red-500/10 text-red-500 flex items-center justify-center mx-auto mb-3">
                  <Trash2 size={22} className="stroke-[2.5]" />
                </span>
                <h4 className="text-sm font-bold text-[var(--text-general)]">
                  {isGrouped ? "Como deseja apagar este lançamento?" : "Deseja realmente apagar este lançamento?"}
                </h4>
                <p className="text-xs text-[var(--text-general)] font-semibold mt-2 bg-[var(--bg-app)] py-1.5 px-3 rounded-[10px] border border-[var(--bg-tertiary)] inline-block">
                  {deletingLancamento.descricao}
                </p>
                <p className="text-[11px] text-[var(--text-discreto)] mt-2">
                  {isGrouped 
                    ? 'Escolha se deseja apagar somente esta ocorrência ("Este"), esta e as futuras ("Este e Futuros"), ou apagar todas as ocorrências passadas, presentes e futuras ("Todo o Lançamento").'
                    : 'Esta ação não poderá ser desfeita.'}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-2 pt-1">
                {isGrouped ? (
                  <>
                    <button
                      id="delete-btn-este"
                      onClick={() => {
                        if (onDeleteLancamento) {
                          onDeleteLancamento(deletingLancamento.id, 'este');
                          window.showToast?.('Lançamento apagado com sucesso!', 'sucesso');
                        }
                        setShowDeleteConfirm(false);
                        setDeletingLancamento(null);
                      }}
                      className="w-full py-2.5 bg-[var(--bg-app)] hover:bg-[var(--bg-tertiary)] border border-[var(--bg-tertiary)] text-[var(--text-general)] text-xs font-bold rounded-[12px] transition-all cursor-pointer"
                    >
                      Apagar apenas "Este"
                    </button>

                    <button
                      id="delete-btn-futuros"
                      onClick={() => {
                        if (onDeleteLancamento) {
                          onDeleteLancamento(deletingLancamento.id, 'futuros');
                          window.showToast?.('Este lançamento e todas as recorrências futuras foram apagados com sucesso!', 'sucesso');
                        }
                        setShowDeleteConfirm(false);
                        setDeletingLancamento(null);
                      }}
                      className="w-full py-2.5 bg-[var(--bg-app)] hover:bg-[var(--bg-tertiary)] border border-[var(--bg-tertiary)] text-[var(--text-general)] text-xs font-bold rounded-[12px] transition-all cursor-pointer"
                    >
                      Apagar "Este e Futuros"
                    </button>

                    <button
                      id="delete-btn-todos"
                      onClick={() => {
                        if (onDeleteLancamento) {
                          onDeleteLancamento(deletingLancamento.id, 'todos');
                          window.showToast?.('Todo o lançamento (passados, presente e futuros) foi apagado com sucesso!', 'sucesso');
                        }
                        setShowDeleteConfirm(false);
                        setDeletingLancamento(null);
                      }}
                      className="w-full py-2.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-[12px] transition-all cursor-pointer"
                    >
                      Apagar "Todo o Lançamento" (Passado/Presente/Futuro)
                    </button>
                  </>
                ) : (
                  <button
                    id="delete-btn-confirm"
                    onClick={() => {
                      if (onDeleteLancamento) {
                        onDeleteLancamento(deletingLancamento.id, 'este');
                        window.showToast?.('Lançamento apagado com sucesso!', 'sucesso');
                      }
                      setShowDeleteConfirm(false);
                      setDeletingLancamento(null);
                    }}
                    className="w-full py-2.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-[12px] transition-all cursor-pointer"
                  >
                    Confirmar Exclusão
                  </button>
                )}
              </div>

              <div className="pt-2 border-t border-[var(--bg-tertiary)]">
                <button
                  onClick={() => {
                    setShowDeleteConfirm(false);
                    setDeletingLancamento(null);
                  }}
                  className="text-xs font-bold text-[var(--text-discreto)] hover:text-[var(--text-general)] py-1 transition-all cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Invoice Payment Confirmation Modal */}
      {isConfirmPayOpen && cardForPayment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-sm bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] rounded-[24px] overflow-hidden flex flex-col p-6 space-y-5">
            <div className="text-center">
              <span className="w-12 h-12 rounded-full bg-[var(--color-cartao)]/10 text-[var(--color-cartao)] flex items-center justify-center mx-auto mb-3">
                <CheckCircle size={22} className="stroke-[2.5]" />
              </span>
              <h4 className="text-sm font-bold text-[var(--text-general)]">Confirmar Pagamento de Fatura</h4>
              <p className="text-[11px] text-[var(--text-discreto)] mt-1">
                Você está confirmando o pagamento da fatura do cartão <strong>{cardForPayment.nome}</strong> no valor de <strong>R$ {formatCurrency(valueForPayment)}</strong>.
              </p>
            </div>

            <div className="space-y-4">
              {/* Transfer Toggle */}
              <div className="flex items-center justify-between p-3 bg-[var(--bg-app)] border border-[var(--bg-tertiary)] rounded-[16px]">
                <div className="flex flex-col">
                  <span className="text-xs font-bold text-[var(--text-general)]">Transferir</span>
                  <span className="text-[9px] text-[var(--text-discreto)]">Criar transferência antes de pagar</span>
                </div>
                <button
                  onClick={() => setIsTransferEnabled(!isTransferEnabled)}
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                    isTransferEnabled ? 'bg-[var(--bg-secondary)]' : 'bg-[var(--bg-tertiary)]'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                      isTransferEnabled ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Transfer Details (if enabled) */}
              {isTransferEnabled && (
                <div className="space-y-3 p-3 bg-[var(--bg-app)] border border-[var(--bg-tertiary)] rounded-[16px] animate-in fade-in slide-in-from-top-1">
                  <div>
                    <label className="text-[10px] font-bold text-[var(--text-discreto)] uppercase tracking-wider block mb-1">Conta Origem (De onde sai o dinheiro)</label>
                    <select
                      value={transferSourceId}
                      onChange={(e) => setTransferSourceId(e.target.value)}
                      className="w-full p-2 bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] rounded-[10px] text-xs text-[var(--text-general)] focus:outline-hidden"
                    >
                      <option value="">Selecione a conta...</option>
                      {contas.map(c => (
                        <option key={c.id} value={c.id}>{c.nome} (Saldo: R$ {formatCurrency(getAccountBalance(c.id))})</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-[var(--text-discreto)] uppercase tracking-wider block mb-1">Conta Destino (Para onde vai o dinheiro)</label>
                    <select
                      value={transferTargetId}
                      onChange={(e) => setTransferTargetId(e.target.value)}
                      className="w-full p-2 bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] rounded-[10px] text-xs text-[var(--text-general)] focus:outline-hidden"
                    >
                      <option value="">Selecione a conta...</option>
                      {contas.map(c => (
                        <option key={c.id} value={c.id}>{c.nome}</option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                onClick={() => setIsConfirmPayOpen(false)}
                className="py-2.5 bg-[var(--bg-app)] hover:bg-[var(--bg-tertiary)] border border-[var(--bg-tertiary)] text-[var(--text-general)] text-xs font-bold rounded-[12px] transition-all cursor-pointer"
              >
                Cancelar
              </button>
              <button
                onClick={handleExecuteInvoicePayment}
                disabled={isTransferEnabled && (!transferSourceId || !transferTargetId)}
                className="py-2.5 bg-[var(--color-cartao)] hover:opacity-90 text-white text-xs font-bold rounded-[12px] transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}
      {/* INVOICE ADJUSTMENT MODAL */}
      {isInvoiceModalOpen && invoiceAdjustCard && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fadeIn">
          <div className="w-full max-w-md bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] rounded-[24px] overflow-hidden flex flex-col shadow-2xl">
            <div className="bg-[var(--bg-app)] border-b border-[var(--bg-tertiary)] p-4 text-center flex justify-between items-center px-6">
              <span className="w-6" />
              <h3 className="text-sm font-extrabold text-[var(--text-general)]">
                Ajustar Fatura do Cartão
              </h3>
              <button 
                onClick={() => setIsInvoiceModalOpen(false)}
                className="p-1 hover:bg-[var(--bg-tertiary)] rounded-full text-[var(--text-discreto)] hover:text-[var(--text-general)] transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="bg-[var(--bg-app)] border border-[var(--bg-tertiary)] p-4 rounded-[16px] text-center">
                <span className="text-[10px] font-bold text-[var(--text-discreto)] uppercase block">Cartão Selecionado</span>
                <span className="text-sm font-bold text-[var(--text-general)] block mt-0.5" style={{ color: invoiceAdjustCard.cor }}>
                  {invoiceAdjustCard.nome}
                </span>
                <span className="text-[10px] text-[var(--text-discreto)] mt-1.5 block">
                  Período do Ajuste: <strong>{getMonthNamePortuguese(currentDate)}</strong>
                </span>
              </div>

              <div>
                <span className="text-xs font-semibold text-[var(--text-discreto)] block mb-1">NOVO VALOR DA FATURA (R$)</span>
                <input
                  type="text"
                  placeholder="0,00"
                  value={newInvoiceValue}
                  onChange={(e) => setNewInvoiceValue(formatCurrencyInput(e.target.value))}
                  className="w-full py-2.5 px-4 bg-[var(--bg-app)] border border-[var(--bg-tertiary)] rounded-[16px] text-sm text-[var(--text-general)] font-bold focus:outline-hidden focus:border-[var(--bg-secondary)]"
                />
                <span className="text-[10px] text-[var(--text-discreto)] mt-2 block leading-relaxed">
                  Ao confirmar, o sistema calculará a diferença entre o valor atual da fatura e o novo valor inserido, gerando automaticamente um lançamento de ajuste do tipo <strong>despesa de cartão</strong> no período.
                </span>
              </div>
            </div>

            <div className="p-4 bg-[var(--bg-app)] border-t border-[var(--bg-tertiary)] flex gap-3">
              <button
                onClick={() => setIsInvoiceModalOpen(false)}
                className="flex-1 py-3 border border-[var(--bg-tertiary)] hover:bg-[var(--bg-primary)] rounded-[16px] text-sm text-[var(--text-general)] font-semibold transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={handleConfirmInvoiceAdjust}
                className="flex-1 py-3 bg-indigo-500 hover:bg-indigo-600 text-white rounded-[16px] text-sm font-semibold flex items-center justify-center gap-1 transition-all shadow-md"
              >
                <Check size={16} /> Confirmar Ajuste
              </button>
            </div>
          </div>
        </div>
      )}
      {/* UPDATE PROBABLE EXPENSE VALUE MODAL */}
      {updatingProvavelLanc && (() => {
        const isUpdatingReceita = updatingProvavelLanc.tipo === 'receita_provavel';
        const parsedInput = parseCurrencyInput(updateProvavelInput);
        const previewTotal = updateProvavelMode === 'add'
          ? updatingProvavelLanc.valor + (isNaN(parsedInput) ? 0 : parsedInput)
          : (isNaN(parsedInput) ? 0 : parsedInput);

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <div className="w-full max-w-sm bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] rounded-[24px] overflow-hidden flex flex-col shadow-2xl">
              <div className="bg-[var(--bg-app)] border-b border-[var(--bg-tertiary)] p-4 flex justify-between items-center px-5">
                <h3 className="text-sm font-extrabold text-[var(--text-general)]">
                  Atualizar Valor Indefinido
                </h3>
                <button
                  onClick={() => setUpdatingProvavelLanc(null)}
                  className="p-1 hover:bg-[var(--bg-tertiary)] rounded-full text-[var(--text-discreto)] hover:text-[var(--text-general)] transition-colors cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="p-5 space-y-4">
                <div className="bg-[var(--bg-app)] border border-[var(--bg-tertiary)] p-3.5 rounded-[16px] flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold text-[var(--text-discreto)] uppercase block">Lançamento</span>
                    <span className="text-xs font-bold text-[var(--text-general)]">{updatingProvavelLanc.descricao}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] font-bold text-[var(--text-discreto)] uppercase block">Valor Atual</span>
                    <span className={`text-xs font-extrabold ${isUpdatingReceita ? 'text-[#00a2ff]' : 'text-[#6c00ff]'}`}>R$ {formatCurrency(updatingProvavelLanc.valor)}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setUpdateProvavelMode('add');
                      setUpdateProvavelInput('');
                    }}
                    className={`py-2 px-3 rounded-[12px] text-xs font-bold border transition-all cursor-pointer ${
                      updateProvavelMode === 'add'
                        ? (isUpdatingReceita ? 'bg-[#00a2ff] border-[#00a2ff] text-white' : 'bg-[#6c00ff] border-[#6c00ff] text-white')
                        : 'bg-[var(--bg-app)] border-[var(--bg-tertiary)] text-[var(--text-discreto)] hover:text-[var(--text-general)]'
                    }`}
                  >
                    + Adicionar Valor
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUpdateProvavelMode('set');
                      setUpdateProvavelInput(formatCurrency(updatingProvavelLanc.valor));
                    }}
                    className={`py-2 px-3 rounded-[12px] text-xs font-bold border transition-all cursor-pointer ${
                      updateProvavelMode === 'set'
                        ? (isUpdatingReceita ? 'bg-[#00a2ff] border-[#00a2ff] text-white' : 'bg-[#6c00ff] border-[#6c00ff] text-white')
                        : 'bg-[var(--bg-app)] border-[var(--bg-tertiary)] text-[var(--text-discreto)] hover:text-[var(--text-general)]'
                    }`}
                  >
                    = Alterar Total
                  </button>
                </div>

                <div>
                  <span className="text-[10px] font-bold text-[var(--text-discreto)] uppercase tracking-wider block mb-1">
                    {updateProvavelMode === 'add' ? 'VALOR A ADICIONAR (R$)' : 'NOVO VALOR TOTAL (R$)'}
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="0,00"
                    value={updateProvavelInput}
                    onChange={(e) => setUpdateProvavelInput(formatCurrencyInput(e.target.value))}
                    className={`w-full text-2xl font-bold bg-transparent text-[var(--text-general)] focus:outline-hidden border-b border-dashed ${isUpdatingReceita ? 'border-[#00a2ff]' : 'border-[#6c00ff]'} pb-1`}
                    autoFocus
                  />
                </div>

                <div className={`p-3 rounded-[14px] flex items-center justify-between border ${
                  isUpdatingReceita ? 'bg-[#00a2ff]/10 border-[#00a2ff]/25' : 'bg-[#6c00ff]/10 border-[#6c00ff]/25'
                }`}>
                  <span className={`text-xs font-bold ${isUpdatingReceita ? 'text-[#00a2ff]' : 'text-[#6c00ff]'}`}>Novo Total Previsto</span>
                  <span className={`text-sm font-extrabold ${isUpdatingReceita ? 'text-[#00a2ff]' : 'text-[#6c00ff]'}`}>R$ {formatCurrency(previewTotal)}</span>
                </div>
              </div>

              <div className="p-4 bg-[var(--bg-app)] border-t border-[var(--bg-tertiary)] flex gap-3">
                <button
                  type="button"
                  onClick={() => setUpdatingProvavelLanc(null)}
                  className="flex-1 py-2.5 border border-[var(--bg-tertiary)] hover:bg-[var(--bg-primary)] rounded-[14px] text-xs text-[var(--text-general)] font-bold transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmUpdateProvavel}
                  className={`flex-1 py-2.5 ${isUpdatingReceita ? 'bg-[#00a2ff]' : 'bg-[#6c00ff]'} hover:opacity-90 text-white rounded-[14px] text-xs font-bold flex items-center justify-center gap-1 transition-all cursor-pointer`}
                >
                  <Check size={14} /> Salvar Valor
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* FINALIZE PROBABLE EXPENSE / INCOME MODAL */}
      {finalizingProvavelLanc && (() => {
        const isFinalizingReceita = finalizingProvavelLanc.tipo === 'receita_provavel';
        return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-md bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] rounded-[24px] overflow-hidden flex flex-col shadow-2xl">
            <div className="bg-[var(--bg-app)] border-b border-[var(--bg-tertiary)] p-4 flex justify-between items-center px-5">
              <h3 className="text-sm font-extrabold text-[var(--text-general)]">
                {isFinalizingReceita ? 'Finalizar Receita Indefinida' : 'Finalizar Despesa Indefinida'}
              </h3>
              <button
                onClick={() => setFinalizingProvavelLanc(null)}
                className="p-1 hover:bg-[var(--bg-tertiary)] rounded-full text-[var(--text-discreto)] hover:text-[var(--text-general)] transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto max-h-[75vh]">
              <div className="bg-[var(--bg-app)] border border-[var(--bg-tertiary)] p-3.5 rounded-[16px]">
                <span className="text-[10px] font-bold text-[var(--text-discreto)] uppercase block">Confirmação de Efetivação</span>
                <p className="text-sm font-extrabold text-[var(--text-general)] mt-0.5">{finalizingProvavelLanc.descricao}</p>
                <p className="text-[11px] text-[var(--text-discreto)] mt-1">
                  {isFinalizingReceita
                    ? 'Confirme o valor final, a conta bancária e o mês em que a receita será efetivada.'
                    : 'Confirme o valor final, a conta bancária ou cartão de crédito e o mês em que o lançamento será efetivado.'}
                </p>
                {finalizingProvavelLanc.fixar && (
                  <p className={`text-[11px] font-bold mt-2 flex items-center gap-1.5 px-2.5 py-1.5 rounded-[10px] ${
                    isFinalizingReceita ? 'text-[#00a2ff] bg-[#00a2ff]/10' : 'text-[#6c00ff] bg-[#6c00ff]/10'
                  }`}>
                    <Pin size={12} className="shrink-0" />
                    <span>
                      Fixado: será relançado em Indefinidas com R$ {formatCurrency(finalizingProvavelLanc.valorOriginal ?? finalizingProvavelLanc.valor)}.
                    </span>
                  </p>
                )}
              </div>

              {/* Final Value */}
              <div>
                <span className="text-[10px] font-bold text-[var(--text-discreto)] uppercase tracking-wider block mb-1">VALOR FINAL (R$)</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={finalizeValor}
                  onChange={(e) => setFinalizeValor(formatCurrencyInput(e.target.value))}
                  placeholder="0,00"
                  className={`w-full text-2xl font-bold bg-transparent text-[var(--text-general)] focus:outline-hidden border-b border-dashed pb-1 ${
                    isFinalizingReceita ? 'border-[#00a2ff]' : 'border-[#00cc52]'
                  }`}
                />
              </div>

              {/* Account vs Card */}
              {isFinalizingReceita ? (
                <div className="space-y-2">
                  <span className="text-[10px] font-bold text-[var(--text-discreto)] uppercase tracking-wider block">
                    CONTA BANCÁRIA DE DESTINO
                  </span>
                  <select
                    value={finalizeContaId}
                    onChange={(e) => setFinalizeContaId(e.target.value)}
                    className="w-full py-2.5 px-4 bg-[var(--bg-app)] border border-[var(--bg-tertiary)] rounded-[14px] text-xs font-semibold text-[var(--text-general)] focus:outline-hidden"
                  >
                    {contas.length === 0 ? (
                      <option value="">Nenhuma conta cadastrada</option>
                    ) : (
                      contas.map((c) => (
                        <option key={c.id} value={c.id}>{c.nome}</option>
                      ))
                    )}
                  </select>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <span className="text-[10px] font-bold text-[var(--text-discreto)] uppercase tracking-wider block">
                    CONTA BANCÁRIA OU CARTÃO DE CRÉDITO
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setFinalizeTargetType('conta')}
                      className={`py-2 px-3 rounded-[12px] text-xs font-bold flex items-center justify-center gap-1.5 border transition-all cursor-pointer ${
                        finalizeTargetType === 'conta'
                          ? 'bg-[var(--bg-secondary)] border-[var(--bg-secondary)] text-white'
                          : 'bg-[var(--bg-app)] border-[var(--bg-tertiary)] text-[var(--text-discreto)] hover:text-[var(--text-general)]'
                      }`}
                    >
                      <Wallet size={14} />
                      <span>Conta Bancária</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setFinalizeTargetType('cartao')}
                      className={`py-2 px-3 rounded-[12px] text-xs font-bold flex items-center justify-center gap-1.5 border transition-all cursor-pointer ${
                        finalizeTargetType === 'cartao'
                          ? 'bg-[#ed793a] border-[#ed793a] text-white'
                          : 'bg-[var(--bg-app)] border-[var(--bg-tertiary)] text-[var(--text-discreto)] hover:text-[var(--text-general)]'
                      }`}
                    >
                      <CreditCard size={14} />
                      <span>Cartão de Crédito</span>
                    </button>
                  </div>

                  {finalizeTargetType === 'conta' ? (
                    <select
                      value={finalizeContaId}
                      onChange={(e) => setFinalizeContaId(e.target.value)}
                      className="w-full py-2.5 px-4 bg-[var(--bg-app)] border border-[var(--bg-tertiary)] rounded-[14px] text-xs font-semibold text-[var(--text-general)] focus:outline-hidden"
                    >
                      {contas.length === 0 ? (
                        <option value="">Nenhuma conta cadastrada</option>
                      ) : (
                        contas.map((c) => (
                          <option key={c.id} value={c.id}>{c.nome}</option>
                        ))
                      )}
                    </select>
                  ) : (
                    <select
                      value={finalizeCartaoId}
                      onChange={(e) => setFinalizeCartaoId(e.target.value)}
                      className="w-full py-2.5 px-4 bg-[var(--bg-app)] border border-[var(--bg-tertiary)] rounded-[14px] text-xs font-semibold text-[var(--text-general)] focus:outline-hidden"
                    >
                      {cartoes.length === 0 ? (
                        <option value="">Nenhum cartão cadastrado</option>
                      ) : (
                        cartoes.map((card) => (
                          <option key={card.id} value={card.id}>{card.nome}</option>
                        ))
                      )}
                    </select>
                  )}
                </div>
              )}

              {/* Target Month/Year */}
              <div>
                <span className="text-[10px] font-bold text-[var(--text-discreto)] uppercase tracking-wider block mb-1.5">
                  MÊS DE EFETIVAÇÃO
                </span>
                <div className="flex items-center justify-between bg-[var(--bg-app)] border border-[var(--bg-tertiary)] p-2.5 rounded-[14px]">
                  <button
                    type="button"
                    onClick={() => handleShiftFinalizeMonth('prev')}
                    className="p-1.5 hover:bg-[var(--bg-primary)] text-[var(--text-general)] rounded-full transition-colors cursor-pointer"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <span className="text-xs font-extrabold text-[var(--text-general)]">
                    {getMonthNamePortuguese(finalizeMonthYear)}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleShiftFinalizeMonth('next')}
                    className="p-1.5 hover:bg-[var(--bg-primary)] text-[var(--text-general)] rounded-full transition-colors cursor-pointer"
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            </div>

            <div className="p-4 bg-[var(--bg-app)] border-t border-[var(--bg-tertiary)] flex gap-3">
              <button
                type="button"
                onClick={() => setFinalizingProvavelLanc(null)}
                className="flex-1 py-2.5 border border-[var(--bg-tertiary)] hover:bg-[var(--bg-primary)] rounded-[14px] text-xs text-[var(--text-general)] font-bold transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmFinalizeProvavel}
                className={`flex-1 py-2.5 ${isFinalizingReceita ? 'bg-[#00a2ff]' : 'bg-[#00cc52]'} hover:opacity-90 text-white rounded-[14px] text-xs font-bold flex items-center justify-center gap-1 transition-all cursor-pointer`}
              >
                <CheckCircle size={14} /> Confirmar Finalização
              </button>
            </div>
          </div>
        </div>
        );
      })()}

      {/* Floating Add Button when scrolling */}
      <AnimatePresence>
        {showFloatingButton && (
          <motion.button
            key="floating-add-button-dashboard-elem"
            initial={{ opacity: 0, scale: 0.5, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.5, y: 20 }}
            transition={{ type: 'spring', stiffness: 300, damping: 25 }}
            onClick={onOpenAddModal}
            className={`fixed bottom-20 md:bottom-8 right-6 md:right-8 z-40 w-14 h-14 rounded-full text-white shadow-2xl hover:scale-105 active:scale-95 transition-all flex items-center justify-center cursor-pointer border-2 border-white/20 ${
              activeTab === 'provaveis'
                ? 'bg-[#6c00ff] shadow-[#6c00ff]/40'
                : 'bg-[var(--bg-secondary)] shadow-[var(--bg-secondary)]/40'
            }`}
            title={activeTab === 'provaveis' ? 'Adicionar Lançamento Indefinido' : 'Adicionar Lançamento'}
            aria-label={activeTab === 'provaveis' ? 'Adicionar Lançamento Indefinido' : 'Adicionar Lançamento'}
            id="floating-add-button-dashboard"
          >
            <Plus size={28} className="stroke-[2.5]" />
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}
