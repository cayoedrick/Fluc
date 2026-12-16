import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Conta, Cartao, Categoria, Lancamento, Cofrinho } from '../types';
import { 
  Plus, 
  ChevronLeft, 
  ChevronRight, 
  Filter, 
  ChevronDown, 
  ChevronUp, 
  TrendingUp, 
  TrendingDown, 
  ArrowRightLeft, 
  CreditCard,
  X,
  Search,
  Wallet,
  Edit2,
  Trash2,
  Info,
  Share2,
  HelpCircle,
  PiggyBank,
  HandHelping,
  Wrench
} from 'lucide-react';
import { EditLancamentoModal } from './EditLancamentoModal';
import { FloatingInfoModal } from './FloatingInfoModal';
import { SyncStatusIcon } from './SyncStatusIcon';
import { SharedLancamentoDetailsModal } from './SharedLancamentoDetailsModal';
import { CategoryIcon } from './CategoryIcon';
import { 
  getLancamentoPrimaryDate, 
  getLancamentoSortDate, 
  formatDisplayDate 
} from '../utils/dateUtils';
import { isProvavelLancamento } from '../utils/provavel';

interface ExtratoViewProps {
  contas: Conta[];
  cartoes: Cartao[];
  categorias: Categoria[];
  lancamentos: Lancamento[];
  cofrinhos: Cofrinho[];
  onOpenAddModal: () => void;
  onOpenSyncModal?: () => void;
  isDateInMonthYear: (dateStr: string, monthYearStr: string) => boolean;
  onDeleteLancamento?: (id: string, mode: 'este' | 'futuros' | 'todos') => void;
  onEditLancamento?: (id: string, updatedFields: Partial<Lancamento>, mode: 'este' | 'futuros' | 'todos') => void;
  onAddLancamento?: (newLanc: Omit<Lancamento, 'id'>) => void;
  onOpenMenu?: () => void;
}

import { formatCurrency, parseCurrencyInput } from '../utils/currency';

export function ExtratoView({
  contas,
  cartoes,
  categorias,
  lancamentos,
  cofrinhos,
  onOpenAddModal,
  onOpenSyncModal,
  isDateInMonthYear,
  onDeleteLancamento,
  onEditLancamento,
  onAddLancamento,
  onOpenMenu
}: ExtratoViewProps) {
  
  // Date Month/Year selection
  const [currentDate, setCurrentDate] = useState(() => {
    const today = new Date();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    return `${today.getFullYear()}-${mm}`;
  });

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

  // Sorting states
  const [sortBy, setSortBy] = useState<'data' | 'valor' | 'nome'>('data');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  // Filter for payment mode: 'all' | 'parcelado' | 'a_vista'
  const [paymentTypeFilter, setPaymentTypeFilter] = useState<'all' | 'parcelado' | 'a_vista'>('all');

  // Filter for status: 'all' | 'pendente' | 'confirmado'
  const [statusFilter, setStatusFilter] = useState<'all' | 'pendente' | 'confirmado'>('all');

  // Edit State
  const [editingLancamento, setEditingLancamento] = useState<Lancamento | null>(null);
  const [isEditOpen, setIsEditOpen] = useState<boolean>(false);

  // Shared Details State
  const [sharedLancamento, setSharedLancamento] = useState<Lancamento | null>(null);
  const [isSharedDetailsOpen, setIsSharedDetailsOpen] = useState<boolean>(false);

  // Delete State
  const [deletingLancamento, setDeletingLancamento] = useState<Lancamento | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<boolean>(false);

  // Saídas details popup state
  const [showSaidasPopup, setShowSaidasPopup] = useState<boolean>(false);

  // Entradas details popup state
  const [showEntradasPopup, setShowEntradasPopup] = useState<boolean>(false);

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

  // Expand/collapse filters toggler
  const [showFilters, setShowFilters] = useState<boolean>(true);

  // Tab filter: 'contas' or 'cartoes'
  const [activeTab, setActiveTab] = useState<'contas' | 'cartoes'>('contas');

  // Sub filters: specific account ID or card ID (or 'all')
  const [selectedEntityId, setSelectedEntityId] = useState<string>('all');

  // Type filter: 'all' | 'receita' | 'despesa' | 'transferencia'
  const [selectedType, setSelectedType] = useState<'all' | 'receita' | 'despesa' | 'transferencia'>('all');

  // Category filter: 'all' or category ID
  const [selectedCategoriaId, setSelectedCategoriaId] = useState<string>('all');

  // Search filter query
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Toggle to search all months
  const [searchAllMonths, setSearchAllMonths] = useState<boolean>(false);
  const [showSearchAllMonthsInfo, setShowSearchAllMonthsInfo] = useState<boolean>(false);

  // Available categories based on selectedType
  const availableCategorias = React.useMemo(() => {
    if (selectedType === 'receita') {
      return categorias.filter(c => c.tipo === 'receita');
    }
    if (selectedType === 'despesa') {
      return categorias.filter(c => c.tipo === 'despesa');
    }
    return categorias;
  }, [categorias, selectedType]);

  // Active filters count
  const activeFiltersCount = React.useMemo(() => {
    let count = 0;
    if (selectedEntityId !== 'all') count++;
    if (selectedType !== 'all') count++;
    if (selectedCategoriaId !== 'all') count++;
    if (paymentTypeFilter !== 'all') count++;
    if (statusFilter !== 'all') count++;
    if (searchQuery.trim() !== '') count++;
    if (searchAllMonths) count++;
    return count;
  }, [selectedEntityId, selectedType, selectedCategoriaId, paymentTypeFilter, statusFilter, searchQuery, searchAllMonths]);

  const handleResetFilters = () => {
    setSelectedEntityId('all');
    setSelectedType('all');
    setSelectedCategoriaId('all');
    setPaymentTypeFilter('all');
    setStatusFilter('all');
    setSearchQuery('');
    setSearchAllMonths(false);
  };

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

  // Handle month adjustment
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

  const getMonthNamePortuguese = (monthYearStr: string) => {
    const [year, month] = monthYearStr.split('-').map(Number);
    const months = [
      'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
      'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
    ];
    return `${months[month - 1]} de ${year}`;
  };

  // Filter calculations & stats
  const filteredLancamentos = lancamentos.filter((l) => {
    // Lançamentos indefinidos aparecem apenas na aba Indefinidas da Dashboard
    if (isProvavelLancamento(l)) return false;

    // Hide parent shared reimbursement receitas from main list (only show participant reimbursement entries)
    if (l.tipo === 'receita' && l.isShared && !l.id.startsWith('reimb-')) return false;

    // Hide internal credit card payment receipts (e.g. 'Pagamento de Fatura Recibo') so they don't pollute list or totals
    if (l.tipo === 'despesa_cartao' && l.descricao === 'Pagamento de Fatura Recibo') return false;

    // 1. Month-Year check
    // If searchAllMonths is active, we bypass the month filter
    if (!searchAllMonths && !isDateInMonthYear(l.data, currentDate)) return false;

    // 2. Tab and Entity check
    if (activeTab === 'contas') {
      if (l.tipo === 'despesa_cartao') return false; 
      if (selectedEntityId !== 'all') {
        if (l.tipo === 'transferencia') {
          if (l.contaId !== selectedEntityId && l.paraContaId !== selectedEntityId) return false;
        } else {
          if (l.contaId !== selectedEntityId) return false;
        }
      }
    } else {
      if (l.tipo !== 'despesa_cartao') return false;
      if (selectedEntityId !== 'all') {
        if (l.cartaoId !== selectedEntityId) return false;
      }
    }

    // 3. Type check
    if (selectedType !== 'all') {
      if (selectedType === 'receita') {
        if (l.tipo !== 'receita' && l.tipo !== 'retirada_cofrinho') return false;
      } else if (selectedType === 'despesa') {
        if (l.tipo !== 'despesa' && l.tipo !== 'despesa_cartao' && l.tipo !== 'deposito_cofrinho') return false;
      } else if (selectedType === 'transferencia') {
        if (l.tipo !== 'transferencia') return false;
      }
    }

    // 3.5. Category check
    if (selectedCategoriaId !== 'all') {
      if (l.categoriaId !== selectedCategoriaId) return false;
    }

    // 4. Text and Value search check
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const qNoAccents = q.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      const qNormalizedVal = q.replace(',', '.');

      const desc = l.descricao.toLowerCase();
      const descNoAccents = desc.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      const catName = categorias.find(c => c.id === l.categoriaId)?.nome.toLowerCase() || '';
      const catNameNoAccents = catName.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      
      const valStr = l.valor.toString();
      const valFmtBr = formatCurrency(l.valor);
      const valFmtBrPlain = valFmtBr.replace(/\./g, ''); // remove thousands separator

      const match = desc.includes(q) || 
                    descNoAccents.includes(qNoAccents) ||
                    catName.includes(q) || 
                    catNameNoAccents.includes(qNoAccents) ||
                    valStr.includes(q) || 
                    valStr.includes(qNormalizedVal) ||
                    valFmtBr.includes(q) ||
                    valFmtBrPlain.includes(q.replace(/\./g, ''));

      if (!match) return false;
    }

    // 5. Payment mode filter (Parcelados / À vista)
    if (paymentTypeFilter === 'parcelado') {
      if (!l.parcelado) return false;
    } else if (paymentTypeFilter === 'a_vista') {
      if (l.parcelado) return false;
    }

    // 6. Status filter (Pendente / Confirmado)
    if (statusFilter === 'pendente') {
      if (l.recebidoPagoEfetivado) return false;
    } else if (statusFilter === 'confirmado') {
      if (!l.recebidoPagoEfetivado) return false;
    }

    return true;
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

  // Total entries and exits calculations based on filtered movements in Extrato
  const { 
    extratoRevenueLancamentos, 
    extratoRevenueRefunds, 
    extratoTotalEntradas, 
    extratoExpenseLancamentos, 
    extratoExpenseCartoes, 
    extratoTotalSaidas 
  } = React.useMemo(() => {
    let revLancamentos = 0;
    let revRefunds = 0;
    let expLancamentos = 0;
    let expCartoes = 0;

    filteredLancamentos.forEach((l) => {
      if (l.tipo === 'receita' || l.tipo === 'retirada_cofrinho') {
        revLancamentos += l.valor;
      } else if (l.tipo === 'despesa' || l.tipo === 'deposito_cofrinho') {
        expLancamentos += l.valor;
      } else if (l.tipo === 'despesa_cartao') {
        if (l.fixoRecorrente && !l.recebidoPagoEfetivado) {
          return;
        }
        if (l.estorno) {
          if (l.descricao !== 'Pagamento de Fatura Recibo') {
            revRefunds += l.valor;
          }
        } else {
          expCartoes += l.valor;
        }
      } else if (l.tipo === 'transferencia') {
        if (selectedEntityId !== 'all') {
          if (l.paraContaId === selectedEntityId) {
            revLancamentos += l.valor;
          } else if (l.contaId === selectedEntityId) {
            expLancamentos += l.valor;
          }
        }
      }
    });

    const totEntradas = revLancamentos + revRefunds;
    const totSaidas = expLancamentos + expCartoes;

    return {
      extratoRevenueLancamentos: revLancamentos,
      extratoRevenueRefunds: revRefunds,
      extratoTotalEntradas: totEntradas,
      extratoExpenseLancamentos: expLancamentos,
      extratoExpenseCartoes: expCartoes,
      extratoTotalSaidas: totSaidas,
    };
  }, [filteredLancamentos, selectedEntityId]);

  const totalEntradas = extratoTotalEntradas;
  const totalSaidas = extratoTotalSaidas;

  return (
    <div className="w-full flex-1 flex flex-col space-y-6">
      
      {/* 1. Header */}
      <div className="flex items-center justify-between pb-2">
        <div className="flex items-center gap-3">
          <button 
            onClick={onOpenMenu}
            className="md:hidden p-2 rounded-[12px] bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] text-[var(--text-general)]"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="4" x2="20" y1="12" y2="12"></line><line x1="4" x2="20" y1="6" y2="6"></line><line x1="4" x2="20" y1="18" y2="18"></line></svg>
          </button>
          <div>
            <h2 className="text-2xl font-extrabold text-[var(--text-general)] tracking-tight">Extrato</h2>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          <button
            ref={headerAddButtonRef}
            onClick={onOpenAddModal}
            className="w-10 h-10 rounded-full bg-[var(--bg-secondary)] text-white flex items-center justify-center hover:opacity-90 transition-all cursor-pointer"
            title="Adicionar Lançamento"
          >
            <Plus size={20} className="stroke-[2.5]" />
          </button>
          <SyncStatusIcon onClick={onOpenSyncModal} />
        </div>
      </div>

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
          {/* 2. Selection Tabs: Contas vs Cartões (Always Visible) */}
          <div className="flex bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] p-1 rounded-[18px] text-xs font-bold w-full max-w-md">
            <button
              onClick={() => {
                setActiveTab('contas');
                setSelectedEntityId('all');
              }}
              className={`flex-1 py-2.5 px-4 rounded-[14px] flex items-center justify-center gap-2 transition-all cursor-pointer ${
                activeTab === 'contas' ? 'bg-[var(--bg-secondary)] text-white' : 'text-[var(--text-discreto)] hover:text-[var(--text-general)]'
              }`}
            >
              <Wallet size={14} />
              <span>Contas</span>
            </button>
            <button
              onClick={() => {
                setActiveTab('cartoes');
                setSelectedEntityId('all');
              }}
              className={`flex-1 py-2.5 px-4 rounded-[14px] flex items-center justify-center gap-2 transition-all cursor-pointer ${
                activeTab === 'cartoes' ? 'bg-[var(--bg-secondary)] text-white' : 'text-[var(--text-discreto)] hover:text-[var(--text-general)]'
              }`}
            >
              <CreditCard size={14} />
              <span>Cartões</span>
            </button>
          </div>

          {/* 3. Top month/year bar & Collapse filter trigger */}
          <div className="flex items-center justify-between gap-4 bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] p-3 rounded-[20px]">
        <div className="flex items-center gap-2">
          <button
            onClick={() => handleMonthChange('prev')}
            className="p-1.5 hover:bg-[var(--bg-app)] text-[var(--text-general)] rounded-full transition-colors cursor-pointer"
          >
            <ChevronLeft size={18} className="stroke-[2.5]" />
          </button>
          <span className="text-sm font-extrabold text-[var(--text-general)] shrink-0">
            {getMonthNamePortuguese(currentDate)}
          </span>
          <button
            onClick={() => handleMonthChange('next')}
            className="p-1.5 hover:bg-[var(--bg-app)] text-[var(--text-general)] rounded-full transition-colors cursor-pointer"
          >
            <ChevronRight size={18} className="stroke-[2.5]" />
          </button>
        </div>

        <button
          onClick={() => setShowFilters(!showFilters)}
          className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-discreto)] hover:text-[var(--text-general)] bg-[var(--bg-app)] py-2 px-3 rounded-[12px] border border-[var(--bg-tertiary)] transition-colors cursor-pointer"
        >
          <Filter size={14} />
          <span>Filtros</span>
          {activeFiltersCount > 0 && (
            <span className="w-4 h-4 rounded-full bg-[var(--bg-secondary)] text-white text-[10px] flex items-center justify-center font-extrabold">
              {activeFiltersCount}
            </span>
          )}
          {showFilters ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>
      </div>

      {/* Expandable filters panel */}
      {showFilters && (
        <div className="bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] p-5 rounded-[24px] space-y-4">
          
          {/* Header of filters with quick reset if any active */}
          {activeFiltersCount > 0 && (
            <div className="flex items-center justify-between pb-2 border-b border-[var(--bg-tertiary)]">
              <span className="text-[11px] font-bold text-[var(--text-discreto)]">
                {activeFiltersCount} {activeFiltersCount === 1 ? 'filtro ativo' : 'filtros ativos'}
              </span>
              <button
                type="button"
                onClick={handleResetFilters}
                className="text-[11px] font-bold text-[#1c7ae4] hover:underline cursor-pointer flex items-center gap-1"
              >
                <X size={12} />
                Limpar todos os filtros
              </button>
            </div>
          )}

          {/* B. Specific Account / Credit Card Selector */}
          <div>
            <span className="text-[10px] font-bold text-[var(--text-discreto)] uppercase tracking-wider block mb-2">
              {activeTab === 'contas' ? 'Selecione a Conta' : 'Selecione o Cartão'}
            </span>
            <div className="flex gap-1.5 overflow-x-auto pb-1 text-[11px] font-bold">
              <button
                onClick={() => setSelectedEntityId('all')}
                className={`px-3 py-1.5 tag-flat transition-colors shrink-0 ${
                  selectedEntityId === 'all'
                    ? 'bg-[var(--bg-secondary)] text-white'
                    : 'bg-[var(--bg-app)] border border-[var(--bg-tertiary)] text-[var(--text-discreto)] hover:text-[var(--text-general)]'
                }`}
              >
                Todos
              </button>
              {activeTab === 'contas' ? (
                contas.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => setSelectedEntityId(c.id)}
                    className={`px-3 py-1.5 tag-flat border transition-colors shrink-0 flex items-center gap-1 ${
                      selectedEntityId === c.id
                        ? 'bg-[var(--bg-tertiary)] text-[var(--text-general)] border-[var(--text-discreto)]'
                        : 'bg-[var(--bg-app)] border-[var(--bg-tertiary)] text-[var(--text-discreto)] hover:text-[var(--text-general)]'
                    }`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: c.cor }} />
                    {c.nome}
                  </button>
                ))
              ) : (
                cartoes.map((card) => (
                  <button
                    key={card.id}
                    onClick={() => setSelectedEntityId(card.id)}
                    className={`px-3 py-1.5 tag-flat border transition-colors shrink-0 flex items-center gap-1 ${
                      selectedEntityId === card.id
                        ? 'bg-[var(--bg-tertiary)] text-[var(--text-general)] border-[var(--text-discreto)]'
                        : 'bg-[var(--bg-app)] border-[var(--bg-tertiary)] text-[var(--text-discreto)] hover:text-[var(--text-general)]'
                    }`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: card.cor }} />
                    {card.nome}
                  </button>
                ))
              )}
            </div>
          </div>

          {/* C. Entry Type Filter (Todos, Receitas, Despesas, Transferências) */}
          <div>
            <span className="text-[10px] font-bold text-[var(--text-discreto)] uppercase tracking-wider block mb-2">Tipo de Transação</span>
            <div className="flex gap-1.5 text-xs font-bold">
              {([
                { id: 'all', label: 'Todos' },
                { id: 'receita', label: 'Receitas' },
                { id: 'despesa', label: 'Despesas' },
                { id: 'transferencia', label: 'Transferências' }
              ] as const).map((t) => (
                <button
                  key={t.id}
                  onClick={() => {
                    setSelectedType(t.id);
                    // If current selected category doesn't match new type, reset category
                    if (t.id === 'receita' || t.id === 'despesa') {
                      const cat = categorias.find(c => c.id === selectedCategoriaId);
                      if (cat && cat.tipo !== t.id) {
                        setSelectedCategoriaId('all');
                      }
                    }
                  }}
                  className={`flex-1 py-2 text-center tag-flat transition-colors ${
                    selectedType === t.id
                      ? 'bg-[var(--bg-secondary)] text-white'
                      : 'bg-[var(--bg-app)] border border-[var(--bg-tertiary)] text-[var(--text-discreto)] hover:text-[var(--text-general)]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* C2. Categoria Filter */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-bold text-[var(--text-discreto)] uppercase tracking-wider">
                Categoria
              </span>
              {selectedCategoriaId !== 'all' && (
                <button
                  type="button"
                  onClick={() => setSelectedCategoriaId('all')}
                  className="text-[10px] font-bold text-[#1c7ae4] hover:underline cursor-pointer flex items-center gap-1"
                >
                  <X size={10} />
                  Limpar categoria
                </button>
              )}
            </div>
            <div className="flex gap-1.5 overflow-x-auto pb-1 text-xs font-semibold custom-scrollbar">
              <button
                type="button"
                onClick={() => setSelectedCategoriaId('all')}
                className={`px-3 py-1.5 tag-flat transition-colors shrink-0 cursor-pointer ${
                  selectedCategoriaId === 'all'
                    ? 'bg-[var(--bg-secondary)] text-white'
                    : 'bg-[var(--bg-app)] border border-[var(--bg-tertiary)] text-[var(--text-discreto)] hover:text-[var(--text-general)]'
                }`}
              >
                Todas
              </button>
              {availableCategorias.map((cat) => {
                const isSelected = selectedCategoriaId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategoriaId(isSelected ? 'all' : cat.id)}
                    className={`px-3 py-1.5 tag-flat border transition-colors shrink-0 flex items-center gap-1.5 cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--bg-secondary)] border-transparent text-white'
                        : 'bg-[var(--bg-app)] border-[var(--bg-tertiary)] text-[var(--text-discreto)] hover:text-[var(--text-general)]'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        cat.tipo === 'receita' ? 'bg-[#00cc52]' : 'bg-[#d03c4d]'
                      }`}
                    />
                    {cat.nome}
                  </button>
                );
              })}
            </div>
          </div>

          {/* D. Query text search input and Toggle Switch */}
          <div id="extrato-search-container" className="flex items-center gap-3">
            <div className="relative flex-1">
              <Search size={14} className="absolute left-3 top-2.5 text-[var(--text-discreto)]" />
              <input
                type="text"
                placeholder="Buscar descrição ou valor..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full py-2 pl-9 pr-4 bg-[var(--bg-app)] border border-[var(--bg-tertiary)] rounded-[14px] text-xs text-[var(--text-general)] focus:outline-hidden"
              />
              {searchQuery && (
                <button onClick={() => setSearchQuery('')} className="absolute right-3 top-2.5 text-[var(--text-discreto)] hover:text-[var(--text-general)]">
                  <X size={14} />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 bg-[var(--bg-app)] border border-[var(--bg-tertiary)] px-3 py-1.5 rounded-[14px] h-[36px]">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold text-[var(--text-discreto)] uppercase tracking-wider">Todos</span>
                <button
                  onClick={() => setSearchAllMonths(!searchAllMonths)}
                  className={`relative inline-flex h-4 w-7 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                    searchAllMonths ? 'bg-[var(--bg-secondary)]' : 'bg-[var(--bg-tertiary)]'
                  }`}
                  title="Buscar em todos os meses"
                >
                  <span
                    className={`pointer-events-none inline-block h-3 w-3 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                      searchAllMonths ? 'translate-x-3' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
              
              <div className="flex items-center justify-center">
                <button
                  id="info-trigger-button"
                  type="button"
                  onClick={() => setShowSearchAllMonthsInfo(true)}
                  className="p-1.5 rounded-xl hover:bg-[var(--bg-primary)] text-[var(--text-discreto)] hover:text-[var(--text-general)] transition-colors border border-transparent hover:border-[var(--bg-tertiary)] cursor-pointer"
                  title="Ajuda sobre a busca"
                >
                  <Info size={14} />
                </button>
              </div>
            </div>
          </div>

          {/* E. Sort, Status & Payment Type Filters */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            {/* Ordenar por */}
            <div>
              <span className="text-[10px] font-bold text-[var(--text-discreto)] uppercase tracking-wider block mb-2">Ordenar por</span>
              <div className="flex flex-wrap gap-1.5 text-xs font-bold">
                {([
                  { id: 'data', label: 'Data' },
                  { id: 'valor', label: 'Valor' },
                  { id: 'nome', label: 'Nome' }
                ] as const).map((opt) => {
                  const isActive = sortBy === opt.id;
                  return (
                    <button
                      key={opt.id}
                      id={`sort-btn-${opt.id}`}
                      onClick={() => {
                        if (isActive) {
                          setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
                        } else {
                          setSortBy(opt.id);
                          if (opt.id === 'nome') {
                            setSortOrder('asc');
                          } else {
                            setSortOrder('desc');
                          }
                        }
                      }}
                      className={`px-3 py-2 flex items-center gap-1.5 rounded-[12px] transition-colors border cursor-pointer ${
                        isActive
                          ? 'bg-[var(--bg-secondary)] border-transparent text-white'
                          : 'bg-[var(--bg-app)] border-[var(--bg-tertiary)] text-[var(--text-discreto)] hover:text-[var(--text-general)]'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {isActive && (
                        sortOrder === 'asc' 
                          ? <ChevronUp size={12} className="stroke-[2.5]" /> 
                          : <ChevronDown size={12} className="stroke-[2.5]" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Status (Pendente / Confirmado) */}
            <div>
              <span className="text-[10px] font-bold text-[var(--text-discreto)] uppercase tracking-wider block mb-2">Status</span>
              <div className="flex gap-1.5 text-xs font-bold">
                <button
                  type="button"
                  id="filter-btn-pendente"
                  onClick={() => setStatusFilter(statusFilter === 'pendente' ? 'all' : 'pendente')}
                  className={`px-3 py-2 flex items-center gap-1.5 rounded-[12px] transition-colors border cursor-pointer ${
                    statusFilter === 'pendente'
                      ? 'bg-[var(--bg-secondary)] border-transparent text-white'
                      : 'bg-[var(--bg-app)] border-[var(--bg-tertiary)] text-[var(--text-discreto)] hover:text-[var(--text-general)]'
                  }`}
                >
                  <span>Pendente</span>
                </button>
                <button
                  type="button"
                  id="filter-btn-confirmado"
                  onClick={() => setStatusFilter(statusFilter === 'confirmado' ? 'all' : 'confirmado')}
                  className={`px-3 py-2 flex items-center gap-1.5 rounded-[12px] transition-colors border cursor-pointer ${
                    statusFilter === 'confirmado'
                      ? 'bg-[var(--bg-secondary)] border-transparent text-white'
                      : 'bg-[var(--bg-app)] border-[var(--bg-tertiary)] text-[var(--text-discreto)] hover:text-[var(--text-general)]'
                  }`}
                >
                  <span>Confirmado</span>
                </button>
              </div>
            </div>

            {/* Filter options for Parcelados / À vista on the far right */}
            <div>
              <span className="text-[10px] font-bold text-[var(--text-discreto)] uppercase tracking-wider block mb-2">Tipo de Pagamento</span>
              <div className="flex gap-1.5 text-xs font-bold">
                <button
                  type="button"
                  id="filter-btn-parcelados"
                  onClick={() => setPaymentTypeFilter(paymentTypeFilter === 'parcelado' ? 'all' : 'parcelado')}
                  className={`px-3 py-2 flex items-center gap-1.5 rounded-[12px] transition-colors border cursor-pointer ${
                    paymentTypeFilter === 'parcelado'
                      ? 'bg-[var(--bg-secondary)] border-transparent text-white'
                      : 'bg-[var(--bg-app)] border-[var(--bg-tertiary)] text-[var(--text-discreto)] hover:text-[var(--text-general)]'
                  }`}
                >
                  <span>Parcelados</span>
                </button>
                <button
                  type="button"
                  id="filter-btn-a-vista"
                  onClick={() => setPaymentTypeFilter(paymentTypeFilter === 'a_vista' ? 'all' : 'a_vista')}
                  className={`px-3 py-2 flex items-center gap-1.5 rounded-[12px] transition-colors border cursor-pointer ${
                    paymentTypeFilter === 'a_vista'
                      ? 'bg-[var(--bg-secondary)] border-transparent text-white'
                      : 'bg-[var(--bg-app)] border-[var(--bg-tertiary)] text-[var(--text-discreto)] hover:text-[var(--text-general)]'
                  }`}
                >
                  <span>À vista</span>
                </button>
              </div>
            </div>
          </div>

        </div>
      )}

      {/* 3. Summary Widget: Total Entradas & Total Saídas */}
      <div className="grid grid-cols-2 gap-4">
        {/* Entradas */}
        <div 
          onClick={() => setShowEntradasPopup(true)}
          className="bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] rounded-[24px] p-4 flex items-center justify-between cursor-pointer hover:bg-[var(--bg-tertiary)]/20 transition-all"
        >
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-[10px] bg-[#00cc52]/10 text-[#00cc52]">
              <TrendingUp size={16} />
            </div>
            <div>
              <div className="flex items-center gap-1">
                <span className="text-[9px] font-bold text-[var(--text-discreto)] uppercase block">Total Entradas</span>
                <HelpCircle size={10} className="text-[var(--text-discreto)] shrink-0" />
              </div>
              <span className="text-sm font-extrabold text-[#00cc52]">
                R$ {formatCurrency(totalEntradas)}
              </span>
            </div>
          </div>
        </div>

        {/* Saídas */}
        <div 
          onClick={() => setShowSaidasPopup(true)}
          className="bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] rounded-[24px] p-4 flex items-center justify-between cursor-pointer hover:bg-[var(--bg-tertiary)]/20 transition-all"
        >
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-[10px] bg-[#d03c4d]/10 text-[#d03c4d]">
              <TrendingDown size={16} />
            </div>
            <div>
              <div className="flex items-center gap-1">
                <span className="text-[9px] font-bold text-[var(--text-discreto)] uppercase block">Total Saídas</span>
                <HelpCircle size={10} className="text-[var(--text-discreto)] shrink-0" />
              </div>
              <span className="text-sm font-extrabold text-[#d03c4d]">
                R$ {formatCurrency(totalSaidas)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 4. Transactions List */}
      <div id="extrato-transactions-list" className="space-y-2.5">
        <h3 className="text-[10px] font-bold text-[var(--text-discreto)] uppercase tracking-wider">
          Lista de Lançamentos ({filteredLancamentos.length})
        </h3>

        {filteredLancamentos.length === 0 ? (
          <div className="bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] rounded-[24px] p-10 text-center text-[var(--text-discreto)] flex flex-col items-center">
            <p className="text-sm font-medium">Nenhum lançamento corresponde aos filtros ativos.</p>
            <p className="text-xs mt-1">Experimente mudar o mês ou limpar os filtros de pesquisa.</p>
            {activeFiltersCount > 0 && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="mt-3 px-3 py-1.5 text-xs font-bold text-[#1c7ae4] bg-[#1c7ae4]/10 hover:bg-[#1c7ae4]/20 rounded-xl transition-colors cursor-pointer"
              >
                Limpar todos os filtros
              </button>
            )}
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

              let textClass = 'text-[var(--text-general)]';
              if (isReimb) textClass = 'text-[#ff006c]';
              else if (isAjuste) textClass = 'text-[#ed793a]';
              else if (isRec) textClass = 'text-[#00cc52]';
              else if (isRetiradaCof) textClass = 'text-[#1c7ae4]';
              else if (isDepositoCof) textClass = 'text-[#1c7ae4]';
              else if (l.tipo === 'despesa') textClass = 'text-[#d03c4d]';
              else if (isCard) {
                textClass = l.fixoRecorrente 
                  ? (l.recebidoPagoEfetivado ? 'text-[#d03c4d]' : 'text-[#1c7ae4]')
                  : 'text-[#ed793a]';
              }
              else if (isTransf) textClass = 'text-[#1c7ae4]';

              const originDestName = isTransf
                ? `${contas.find(c => c.id === l.contaId)?.nome || 'Conta'} ➔ ${contas.find(c => c.id === l.paraContaId)?.nome || 'Conta'}`
                : isCard
                  ? cartoes.find(cr => cr.id === l.cartaoId)?.nome || 'Cartão'
                  : contas.find(c => c.id === l.contaId)?.nome || 'Sem conta';

              return (
                <div 
                  key={`${l.id}-${idx}`}
                  className={`bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] rounded-[20px] p-4 flex justify-between gap-4 transition-all ${
                    isCard && l.fixoRecorrente && !l.recebidoPagoEfetivado ? 'opacity-75 border-dashed border-[#1c7ae4]/40 bg-[var(--bg-primary)]/80' : ''
                  }`}
                >
                  <div className="flex items-center gap-3">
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
                      <h4 className="text-sm font-bold text-[var(--text-general)]">{l.descricao}</h4>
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
                                    : contas.find(c => c.id === l.contaId)?.nome || 'Sem conta'}
                              </span>
                            </div>
                          )}
                        </div>
                        {!isPaid && !isCard && (
                          <span className="text-[#ed793a] bg-[#ed793a]/10 px-1 py-0.5 rounded-[4px] uppercase text-[8px]">Pendente</span>
                        )}
                        {isCard && l.fixoRecorrente && (
                          l.recebidoPagoEfetivado ? (
                            <span className="text-[#d03c4d] bg-[#d03c4d]/10 px-1.5 py-0.5 rounded-[4px] uppercase text-[8px] font-bold">Efetivado</span>
                          ) : (
                            <span className="text-[#1c7ae4] bg-[#1c7ae4]/10 px-1.5 py-0.5 rounded-[4px] uppercase text-[8px] font-bold">Aguardando Confirmação</span>
                          )
                        )}
                        {l.fixoRecorrente && (
                          <span className="bg-[var(--bg-tertiary)] px-1 py-0.5 rounded-[4px] uppercase text-[8px]">Fixo</span>
                        )}
                        {l.parcelado && (
                          <span className="bg-[var(--bg-tertiary)] px-1 py-0.5 rounded-[4px] uppercase text-[8px]">Parcelado</span>
                        )}
                      </div>
                      {(l.tipo === 'receita' || l.tipo === 'despesa' || isDepositoCof || isRetiradaCof) && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            if (onEditLancamento) {
                              onEditLancamento(l.id, { recebidoPagoEfetivado: !isPaid }, 'este');
                            }
                          }}
                          className={`mt-1.5 px-2 py-0.5 rounded-[6px] uppercase text-[8px] font-extrabold border transition-all flex items-center gap-1 cursor-pointer hover:scale-[1.03] active:scale-[0.97] select-none ${
                            isPaid 
                              ? (isRec || isRetiradaCof) 
                                ? 'bg-[#00cc52]/10 border-[#00cc52]/20 text-[#00cc52] hover:bg-[#00cc52]/20'
                                : 'bg-[#d03c4d]/10 border-[#d03c4d]/20 text-[#d03c4d] hover:bg-[#d03c4d]/20'
                              : 'bg-[#ed793a]/10 border-[#ed793a]/20 text-[#ed793a] hover:bg-[#ed793a]/20'
                          }`}
                          title={isPaid ? 'Marcar como Pendente' : 'Confirmar'}
                        >
                          <span className={`w-1 h-1 rounded-full ${isPaid ? ((isRec || isRetiradaCof) ? 'bg-[#00cc52]' : 'bg-[#d03c4d]') : 'bg-[#ed793a]'}`} />
                          {isPaid ? (isRec ? 'Recebido' : isRetiradaCof ? 'Efetivado' : isDepositoCof ? 'Efetivado' : 'Pago') : (isRec ? 'Confirmar Recebido' : isRetiradaCof ? 'Confirmar Retirada' : isDepositoCof ? 'Confirmar Depósito' : 'Confirmar Pago')}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col justify-between items-end gap-3">
                    <div className="text-right">
                      <p className="text-[10px] font-bold text-[var(--text-discreto)]">
                        {formatDisplayDate(getLancamentoPrimaryDate(l, lancamentos))}
                      </p>
                      <p className={`text-sm font-extrabold whitespace-nowrap ${textClass}`}>
                        {isRec || isRetiradaCof || (isCard && l.estorno) ? '+' : '-'} R$ {formatCurrency(l.valor)}
                      </p>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-1 shrink-0" id={`lanc-actions-${l.id}`}>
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
        const isGrouped = !!(deletingLancamento.grupoId || deletingLancamento.fixoRecorrente || deletingLancamento.parcelado);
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

      {/* Floating Info Modal */}
      <FloatingInfoModal
        isOpen={showSearchAllMonthsInfo}
        onClose={() => setShowSearchAllMonthsInfo(false)}
        title="Busca Abrangente"
        subtitle="Modo Histórico"
        icon={<Info size={20} />}
        description="Entenda como funciona o filtro de busca ampliada:"
        bullets={[
          {
            title: "Filtro de Mês Ativo (Desativado)",
            text: "Por padrão, o aplicativo exibe apenas as transações e buscas do mês atualmente selecionado."
          },
          {
            title: "Pesquisar em Todos os Meses (Ativado)",
            text: "A busca ignora o mês selecionado e varre todo o seu histórico de lançamentos cadastrado, ajudando você a encontrar qualquer registro do passado ou futuro."
          }
        ]}
      />

      {/* DETALHAMENTO DE SAÍDAS POPUP */}
      {showSaidasPopup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-sm bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] rounded-[24px] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[var(--text-general)]">Detalhamento de Saídas</h3>
                <p className="text-[10px] font-semibold text-[var(--text-discreto)] uppercase tracking-wider mt-0.5">
                  {searchAllMonths ? 'Todos os Períodos' : getMonthNamePortuguese(currentDate)}
                </p>
              </div>
              <button 
                onClick={() => setShowSaidasPopup(false)} 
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
                    R$ {formatCurrency(extratoExpenseLancamentos)}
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
                    R$ {formatCurrency(extratoExpenseCartoes)}
                  </span>
                </div>
                <p className="text-[10px] text-[var(--text-discreto)]">
                  Total das despesas de cartão de crédito no período selecionado.
                </p>
              </div>

              {/* Total Geral */}
              <div className="p-4 bg-[var(--bg-tertiary)]/30 border border-[var(--bg-tertiary)] rounded-[16px] flex justify-between items-center">
                <span className="text-xs font-extrabold text-[var(--text-general)]">Total de Saídas</span>
                <span className="text-sm font-extrabold text-[#d03c4d]">
                  R$ {formatCurrency(extratoTotalSaidas)}
                </span>
              </div>
            </div>

            <div className="pt-1">
              <button
                onClick={() => setShowSaidasPopup(false)}
                className="w-full py-2.5 bg-[var(--bg-tertiary)] hover:bg-[var(--bg-tertiary)]/80 text-[var(--text-general)] text-xs font-bold rounded-[12px] transition-all cursor-pointer"
              >
                Fechar Detalhes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DETALHAMENTO DE ENTRADAS POPUP */}
      {showEntradasPopup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-sm bg-[var(--bg-primary)] border border-[var(--bg-tertiary)] rounded-[24px] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[var(--text-general)]">Detalhamento de Entradas</h3>
                <p className="text-[10px] font-semibold text-[var(--text-discreto)] uppercase tracking-wider mt-0.5">
                  {searchAllMonths ? 'Todos os Períodos' : getMonthNamePortuguese(currentDate)}
                </p>
              </div>
              <button 
                onClick={() => setShowEntradasPopup(false)} 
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
                    R$ {formatCurrency(extratoRevenueLancamentos)}
                  </span>
                </div>
                <p className="text-[10px] text-[var(--text-discreto)]">
                  Soma de todas as receitas em contas, consolidadas ou pendentes.
                </p>
              </div>

              {/* Reembolsos de Cartões */}
              {extratoRevenueRefunds > 0 && (
                <div className="p-3.5 bg-[var(--bg-app)] border border-[var(--bg-tertiary)] rounded-[16px] space-y-1">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold text-[var(--text-general)]">Estornos / Reembolsos</span>
                    <span className="text-xs font-extrabold text-[#00cc52]">
                      R$ {formatCurrency(extratoRevenueRefunds)}
                    </span>
                  </div>
                  <p className="text-[10px] text-[var(--text-discreto)]">
                    Soma dos estornos de cartão de crédito no período selecionado.
                  </p>
                </div>
              )}

              {/* Total Geral */}
              <div className="p-4 bg-[var(--bg-tertiary)]/30 border border-[var(--bg-tertiary)] rounded-[16px] flex justify-between items-center">
                <span className="text-xs font-extrabold text-[var(--text-general)]">Total de Entradas</span>
                <span className="text-sm font-extrabold text-[#00cc52]">
                  R$ {formatCurrency(extratoTotalEntradas)}
                </span>
              </div>
            </div>

            <div className="pt-1">
              <button
                onClick={() => setShowEntradasPopup(false)}
                className="w-full py-2.5 bg-[var(--bg-tertiary)] hover:bg-[var(--bg-tertiary)]/80 text-[var(--text-general)] text-xs font-bold rounded-[12px] transition-all cursor-pointer"
              >
                Fechar Detalhes
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Floating Add Button when scrolling */}
      <AnimatePresence>
        {showFloatingButton && (
          <motion.button
            key="floating-add-button-extrato-elem"
            initial={{ opacity: 0, scale: 0.5, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.5, y: 20 }}
            transition={{ type: 'spring', stiffness: 300, damping: 25 }}
            onClick={onOpenAddModal}
            className="fixed bottom-20 md:bottom-8 right-6 md:right-8 z-40 w-14 h-14 rounded-full bg-[var(--bg-secondary)] text-white shadow-2xl shadow-[var(--bg-secondary)]/40 hover:scale-105 active:scale-95 transition-transform flex items-center justify-center cursor-pointer border-2 border-white/20"
            title="Adicionar Lançamento"
            aria-label="Adicionar Lançamento"
            id="floating-add-button-extrato"
          >
            <Plus size={28} className="stroke-[2.5]" />
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}
