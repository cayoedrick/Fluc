import React, { useState, useEffect, useRef, Dispatch, SetStateAction } from 'react';
import { FlucState, Conta, Cartao, Categoria, Lancamento, Cofrinho, CofrinhoHistorico } from '../types';
import { getDefaultState } from '../data/defaults';
import { isLancamentoParcelado, getLancamentoPrimaryDate } from '../utils/dateUtils';
import { getProvavelEffectiveValue } from '../utils/provavel';

export function useFlucState() {
  const [isOnline, setIsOnline] = useState<boolean>(() => typeof navigator !== 'undefined' ? navigator.onLine : true);

  const [state, setState] = useState<FlucState>(() => {
    const saved = localStorage.getItem('fluc_financial_state');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed.contas && parsed.cartoes && parsed.categorias && parsed.lancamentos && parsed.cofrinhos) {
          const rawLancamentos: Lancamento[] = parsed.lancamentos || [];
          const normalizedLancamentos = rawLancamentos.map(l => {
            if (isLancamentoParcelado(l) && !l.dataCompra) {
              return {
                ...l,
                dataCompra: getLancamentoPrimaryDate(l, rawLancamentos)
              };
            }
            return l;
          });

          const rawCategorias: Categoria[] = parsed.categorias || [];
          const seenNames = new Set<string>();
          const uniqueCategorias = rawCategorias.filter(c => {
            const nameLower = c.nome.toLowerCase().trim();
            if (seenNames.has(nameLower)) return false;
            seenNames.add(nameLower);
            return true;
          });

          return {
            ...getDefaultState(),
            ...parsed,
            categorias: uniqueCategorias.length > 0 ? uniqueCategorias : getDefaultState().categorias,
            lancamentos: normalizedLancamentos,
            cofrinhoHistorico: parsed.cofrinhoHistorico || [],
            metas: parsed.metas || [],
            metaContribuicoes: parsed.metaContribuicoes || [],
            deletedIds: parsed.deletedIds || [],
            mesesDefinidos: parsed.mesesDefinidos || [],
            theme: (parsed.theme || 'clean') as 'clean' | 'dark'
          };
        }
      } catch (e) {
        console.error('Error parsing saved Fluc state, using defaults', e);
      }
    }
    return getDefaultState();
  });

  // Online / Offline monitor
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
    };
    const handleOffline = () => {
      setIsOnline(false);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);


  // Persistence: Save to localStorage on change
  useEffect(() => {
    localStorage.setItem('fluc_financial_state', JSON.stringify(state));
  }, [state]);


  const syncSharedExpenses = (lancamentos: Lancamento[], contas: Conta[] = state.contas): Lancamento[] => {
    // 1. Remove all generated reimbursement entries
    const baseLancamentos = lancamentos.filter(l => !l.id.startsWith('reimb-'));
    
    // Deduplicate baseLancamentos by ID to prevent duplicate key errors
    const seenIds = new Set<string>();
    const uniqueBaseLancamentos: Lancamento[] = [];
    baseLancamentos.forEach(l => {
      if (!seenIds.has(l.id)) {
        seenIds.add(l.id);
        uniqueBaseLancamentos.push(l);
      }
    });

    // 2. Identify shared expenses/reimbursements and calculate totals per participant per month
    // Map key: participantName + '|' + YYYY-MM
    const sharesMap = new Map<string, { total: number, count: number, descriptions: string[], date: string }>();
    
    uniqueBaseLancamentos.forEach(l => {
      if (l.tipo === 'despesa_provavel') return;
      if (l.isShared && l.participantes && l.participantes.length > 0 && l.data) {
        const monthYear = l.data.substring(0, 7); // YYYY-MM
        
        l.participantes.forEach(p => {
          const participantName = p.nome.trim();
          if (!participantName) return;
          const key = `${participantName}|${monthYear}`;
          const current = sharesMap.get(key) || { total: 0, count: 0, descriptions: [], date: l.data };
          
          let shareValue = p.valor;
          if (p.isPorcentagem) {
            shareValue = Number((l.valor * (p.valor / 100)).toFixed(2));
          }
          
          // Both shared expenses and shared reimbursements add to the participant's reimbursement total
          current.count += 1;
          current.total = Number((current.total + shareValue).toFixed(2));
          
          if (!current.descriptions.includes(l.descricao)) {
            current.descriptions.push(l.descricao);
          }
          sharesMap.set(key, current);
        });
      }
    });
    
    // 3. Create reimbursement/payout entries
    const reimbursements: Lancamento[] = [];
    const now = Date.now();
    
    const mainConta = contas.find(c => c.isMain) || contas[0];
    const defaultContaId = mainConta ? mainConta.id : undefined;

    sharesMap.forEach((data, key) => {
      if (Math.abs(data.total) < 0.01) return; // Net zero balance
      
      const [participantName, monthYear] = key.split('|');
      const logicalId = `reimb-${participantName}-${monthYear}`;
      
      let finalId = logicalId;
      let counter = 1;
      while (seenIds.has(finalId)) {
        finalId = `${logicalId}-${counter}`;
        counter++;
      }
      seenIds.add(finalId);

      // Try to find if this reimbursement already exists to preserve its paid status and account
      const existing = lancamentos.find(l => l.id === logicalId || l.id.startsWith(logicalId));
      const isPaid = existing ? existing.recebidoPagoEfetivado : false;
      const existingContaId = existing ? existing.contaId : undefined;
      
      const isReceitaGenerated = data.total > 0;
      const prefix = isReceitaGenerated ? 'Reembolso' : 'Repasse';
      
      let description = '';
      if (data.count > 1 || data.descriptions.length > 1) {
        description = `${prefix}: ${participantName} - Variados`;
      } else if (data.descriptions.length === 1) {
        description = `${prefix}: ${participantName} - ${data.descriptions[0]}`;
      } else {
        description = `${prefix}: ${participantName}`;
      }
        
      reimbursements.push({
        id: finalId,
        tipo: isReceitaGenerated ? 'receita' : 'despesa',
        valor: Math.abs(data.total),
        recebidoPagoEfetivado: isPaid,
        data: `${monthYear}-01`, // Set to 1st of the month for grouping
        descricao: description,
        isReimbursement: true,
        contaId: existingContaId || defaultContaId,
        updatedAt: now
      });
    });
    
    return [...uniqueBaseLancamentos, ...reimbursements];
  };

  // Helper to enrich state items with updatedAt timestamps when modified or created
  const enrichStateWithTimestamps = (prev: FlucState, next: FlucState): FlucState => {
    const collections: (keyof FlucState)[] = ['contas', 'cartoes', 'categorias', 'lancamentos', 'cofrinhos', 'cofrinhoHistorico', 'metas', 'metaContribuicoes'];
    const now = Date.now();
    const updatedCollections: Record<string, any> = {};
    let changed = false;
    
    // Tombstone management
    let newDeletedIds = Array.from(new Set([
      ...(prev.deletedIds || []),
      ...(next.deletedIds || [])
    ]));
    
    // If an item is explicitly present in the next state (e.g. via restore), remove it from tombstones
    const allNextIds = new Set([
      ...(next.contas || []).map(i => i.id),
      ...(next.cartoes || []).map(i => i.id),
      ...(next.categorias || []).map(i => i.id),
      ...(next.lancamentos || []).map(i => i.id),
      ...(next.cofrinhos || []).map(i => i.id),
      ...(next.cofrinhoHistorico || []).map(i => i.id),
      ...(next.metas || []).map(i => i.id),
      ...(next.metaContribuicoes || []).map(i => i.id)
    ]);
    newDeletedIds = newDeletedIds.filter(id => !allNextIds.has(id)).slice(-2000);

    let deletedChanged = newDeletedIds.length !== (prev.deletedIds || []).length;

    for (const colKey of collections) {
      const prevList = (prev[colKey] || []) as any[];
      const nextList = (next[colKey] || []) as any[];

      if (prevList === nextList) {
        continue;
      }

      // Detect deletions
      const nextIds = new Set(nextList.map(item => item.id));
      prevList.forEach(item => {
        if (!nextIds.has(item.id) && !newDeletedIds.includes(item.id)) {
          if (typeof item.id === 'string' && item.id.startsWith('reimb-')) {
            return;
          }
          newDeletedIds.push(item.id);
          deletedChanged = true;
          changed = true;
        }
      });

      const prevMap = new Map<string, any>(prevList.map(item => [item.id, item]));
      const enrichedList = nextList.map(item => {
        const prevItem = prevMap.get(item.id);
        if (!prevItem) {
          changed = true;
          return { ...item, updatedAt: item.updatedAt || now };
        }

        const fieldsChanged = Object.keys(item).some(key => {
          if (key === 'updatedAt') return false;
          return (item as any)[key] !== (prevItem as any)[key];
        });

        if (fieldsChanged) {
          if (item.updatedAt && prevItem.updatedAt && item.updatedAt > prevItem.updatedAt) {
            return item;
          }
          changed = true;
          return { ...item, updatedAt: now };
        }

        return item;
      });

      updatedCollections[colKey] = enrichedList as any;
    }

    if (next.theme !== prev.theme) {
      changed = true;
    }

    if (JSON.stringify(next.mesesDefinidos || []) !== JSON.stringify(prev.mesesDefinidos || [])) {
      changed = true;
    }

    if (changed || deletedChanged) {
      return {
        ...next,
        ...updatedCollections,
        deletedIds: newDeletedIds,
        lastModifiedAt: now
      };
    }
    return next;
  };

  // Helper to update specific piece of state with automatic timestamps
  const updateState = (updater: Partial<FlucState> | ((prev: FlucState) => FlucState)) => {
    setState((prev) => {
      let next = typeof updater === 'function' ? updater(prev) : { ...prev, ...updater };
      
      // Auto-sync shared expenses if lancamentos were modified
      if (next.lancamentos !== prev.lancamentos) {
        next = {
          ...next,
          lancamentos: syncSharedExpenses(next.lancamentos, next.contas)
        };
      }
      
      return enrichStateWithTimestamps(prev, next);
    });
  };

  // Safe wrapper for React's setState action: ensures any direct setState call
  // (e.g. in MetasView or AnaliseView) also passes through enrichStateWithTimestamps
  const safeSetState: React.Dispatch<React.SetStateAction<FlucState>> = (action) => {
    setState((prev) => {
      let next = typeof action === 'function' ? action(prev) : action;
      if (next.lancamentos !== prev.lancamentos) {
        next = {
          ...next,
          lancamentos: syncSharedExpenses(next.lancamentos, next.contas)
        };
      }
      return enrichStateWithTimestamps(prev, next);
    });
  };

  // Helper: check if a transaction date is in a given month and year (YYYY-MM)
  const isDateInMonthYear = (dateStr: string, monthYearStr: string) => {
    // dateStr: YYYY-MM-DD, monthYearStr: YYYY-MM
    if (!dateStr) return false;
    return dateStr.startsWith(monthYearStr);
  };

  // DYNAMIC COFRINHO BALANCES: re-calculate cofrinho balances based on paid transactions & yields
  const cofrinhosWithBalances = state.cofrinhos.map(c => {
    let baseValue = c.valorInicial;
    if (baseValue === undefined) {
      // Deduce it: subtract currently matched transactions and yields from c.saldoAtual
      let transactionSum = 0;
      state.lancamentos.forEach(l => {
        if (l.cofrinhoId === c.id || (!l.cofrinhoId && (l.tipo === 'deposito_cofrinho' || l.tipo === 'retirada_cofrinho') && l.descricao.includes(c.nome))) {
          if (l.tipo === 'deposito_cofrinho') {
            transactionSum += l.valor;
          } else if (l.tipo === 'retirada_cofrinho') {
            transactionSum -= l.valor;
          }
        }
      });
      let yieldSum = 0;
      state.cofrinhoHistorico.forEach(h => {
        if (h.cofrinhoId === c.id) {
          if (h.tipo === 'rendimento_adicionar' || h.tipo === 'rendimento_atualizar') {
            yieldSum += h.valor;
          }
        }
      });
      baseValue = c.saldoAtual - transactionSum - yieldSum;
    }

    // Dynamic Balance: baseValue + paid deposits - paid withdrawals + yields
    let balance = baseValue;
    state.lancamentos.forEach(l => {
      if (l.recebidoPagoEfetivado) {
        if (l.cofrinhoId === c.id || (!l.cofrinhoId && (l.tipo === 'deposito_cofrinho' || l.tipo === 'retirada_cofrinho') && l.descricao.includes(c.nome))) {
          if (l.tipo === 'deposito_cofrinho') {
            balance += l.valor;
          } else if (l.tipo === 'retirada_cofrinho') {
            balance -= l.valor;
          }
        }
      }
    });

    state.cofrinhoHistorico.forEach(h => {
      if (h.cofrinhoId === c.id) {
        if (h.tipo === 'rendimento_adicionar' || h.tipo === 'rendimento_atualizar') {
          balance += h.valor;
        }
      }
    });

    return {
      ...c,
      saldoAtual: Number(balance.toFixed(2))
    };
  });

  const derivedState: FlucState = {
    ...state,
    cofrinhos: cofrinhosWithBalances
  };


  // ACCOUNT CALCULATIONS:
  // Account current balance is computed dynamically based on:
  // initial balance + received incomes - paid expenses - transfers out + transfers in - cofrinho deposits + cofrinho withdrawals
  const getAccountBalance = (contaId: string, upToDate?: string): number => {
    const conta = state.contas.find((c) => c.id === contaId);
    if (!conta) return 0;

    let balance = conta.saldoInicial;

    state.lancamentos.forEach((l) => {
      if (l.tipo === 'despesa_provavel') return;
      if (upToDate && l.data > upToDate) return;

      if ((l.tipo === 'receita' || l.tipo === 'retirada_cofrinho') && l.contaId === contaId && l.recebidoPagoEfetivado) {
        balance += l.valor;
      } else if ((l.tipo === 'despesa' || l.tipo === 'deposito_cofrinho') && l.contaId === contaId && l.recebidoPagoEfetivado) {
        balance -= l.valor;
      } else if (l.tipo === 'transferencia' && l.recebidoPagoEfetivado) {
        if (l.contaId === contaId) {
          balance -= l.valor; // "da conta"
        }
        if (l.paraContaId === contaId) {
          balance += l.valor; // "para conta"
        }
      }
    });

    return balance;
  };

  // TOTAL BALANCE: sum of all account current balances
  const getTotalBalance = (): number => {
    return state.contas.reduce((sum, c) => sum + getAccountBalance(c.id), 0);
  };

  // CARD INVOICE VALUES (for credit card invoice in selected month-year):
  // "os lançamentos nesta categoria (despesa_cartao) devem ser contabilizados a partir do mês seguinte à data do lançamento."
  // For a given card and target month-year (e.g. "2026-06"):
  // Sum card expenses listed in the same month-year as the invoice period.
  const getCardInvoiceValue = (cartaoId: string, monthYearStr: string): number => {
    const cartao = state.cartoes.find((c) => c.id === cartaoId);
    if (!cartao) return 0;

    let sum = 0;
    state.lancamentos.forEach((l) => {
      if (l.tipo === 'despesa_cartao' && l.cartaoId === cartaoId) {
        // Fixed card expenses only count towards invoice when user activates them (efetivado)
        if (l.fixoRecorrente && !l.recebidoPagoEfetivado) {
          return;
        }
        // Match the same month and year period (e.g. "2026-06")
        if (isDateInMonthYear(l.data, monthYearStr)) {
          if (l.estorno) {
            // Only subtract from invoice if the payment/refund is effective (paid)
            if (l.recebidoPagoEfetivado) {
              sum -= l.valor; // Refund/adjustment subtracts from invoice
            }
          } else {
            sum += l.valor; // Standard charge adds to invoice
          }
        }
      }
    });

    return Math.max(0, sum);
  };

  // DYNAMIC CREDIT CARD LIMIT CALCULATIONS:
  // Calculate current utilized limit for a card based on active card purchases minus refunds/cleared payments
  const getCardUtilizedLimit = (cartaoId: string): number => {
    const card = state.cartoes.find((c) => c.id === cartaoId);
    if (!card) return 0;

    let sum = 0;
    let hasTransactions = false;

    state.lancamentos.forEach((l) => {
      if (l.tipo === 'despesa_cartao' && l.cartaoId === cartaoId) {
        // Fixed card expenses only utilize limit when efectivado
        if (l.fixoRecorrente && !l.recebidoPagoEfetivado) {
          return;
        }
        hasTransactions = true;
        if (l.estorno) {
          if (l.recebidoPagoEfetivado) {
            sum -= l.valor;
          }
        } else {
          sum += l.valor;
        }
      }
    });

    if (!hasTransactions && card.limiteUtilizado !== undefined) {
      return card.limiteUtilizado;
    }

    return Math.max(0, Number(sum.toFixed(2)));
  };

  const getCardAvailableLimit = (cartaoId: string): number => {
    const card = state.cartoes.find((c) => c.id === cartaoId);
    if (!card) return 0;
    const utilized = getCardUtilizedLimit(cartaoId);
    return Math.max(0, Number((card.limiteTotal - utilized).toFixed(2)));
  };

  // Total invoice value for ALL cards in a given month-year
  const getTotalInvoicesValue = (monthYearStr: string, activeCardFilterId?: string): number => {
    if (activeCardFilterId) {
      return getCardInvoiceValue(activeCardFilterId, monthYearStr);
    }
    return state.cartoes.reduce((sum, card) => sum + getCardInvoiceValue(card.id, monthYearStr), 0);
  };

  // SUM OF RESERVED VALUE
  const getTotalReservedValue = (): number => {
    return cofrinhosWithBalances.reduce((sum, c) => sum + c.saldoAtual, 0);
  };

  // SUM OF PROBABLE EXPENSES (Despesas Prováveis - líquido após reembolsos)
  const getTotalProvaveisValue = (monthYearStr?: string): number => {
    return state.lancamentos
      .filter((l) => {
        if (l.tipo !== 'despesa_provavel') return false;
        if (monthYearStr && l.mesesFinalizados?.includes(monthYearStr)) return false;
        return true;
      })
      .reduce((sum, l) => sum + getProvavelEffectiveValue(l), 0);
  };

  // Month-Year calculations for Receipts and Expenses (specific to selected month-year)
  const getPeriodStats = (monthYearStr: string, accountId?: string, cartaoId?: string) => {
    let receitas = 0;
    let despesas = 0;

    state.lancamentos.forEach((l) => {
      if (l.tipo === 'despesa_provavel') return;
      if (!isDateInMonthYear(l.data, monthYearStr)) return;
      if (l.tipo === 'receita' && l.isShared && !l.id.startsWith('reimb-')) return;

      if (accountId) {
        // filter by bank account
        if ((l.tipo === 'receita' || l.tipo === 'retirada_cofrinho') && l.contaId === accountId && l.recebidoPagoEfetivado) {
          receitas += l.valor;
        } else if ((l.tipo === 'despesa' || l.tipo === 'deposito_cofrinho') && l.contaId === accountId && l.recebidoPagoEfetivado) {
          despesas += l.valor;
        }
      } else if (cartaoId) {
        // credit card specific stats inside the calendar month
        if (l.tipo === 'despesa_cartao' && l.cartaoId === cartaoId) {
          if (l.fixoRecorrente && !l.recebidoPagoEfetivado) return;
          if (l.estorno) {
            despesas -= l.valor;
          } else {
            despesas += l.valor;
          }
        }
      } else {
        // total stats across all accounts and cards for that month (simple sum)
        if ((l.tipo === 'receita' || l.tipo === 'retirada_cofrinho') && l.recebidoPagoEfetivado) {
          receitas += l.valor;
        } else if ((l.tipo === 'despesa' || l.tipo === 'deposito_cofrinho') && l.recebidoPagoEfetivado) {
          despesas += l.valor;
        } else if (l.tipo === 'despesa_cartao') {
          // Add credit card expenses into total despesas as well for visual clarity
          if (l.fixoRecorrente && !l.recebidoPagoEfetivado) return;
          if (l.estorno) {
            despesas -= l.valor;
          } else {
            despesas += l.valor;
          }
        }
      }
    });

    return { receitas, despesas };
  };

  // FORECAST CALCULATIONS (Previsão de Saldo):
  // "Ao clicar em Previsão de Saldo, abre um menu flutuante mostrando os valores considerados nos cálculos, separados por receitas, despesas e faturas."
  // Let's compute:
  // - Total Current Balance of Accounts
  // - Pending (uncompleted) Incomes in current month-year
  // - Pending (uncompleted) Expenses in current month-year
  // - Credit card invoices due in current month-year
  // Forecast = Current Balance + Pending Incomes - Pending Expenses - Credit card invoices
  const getSaldoMesAnterior = (monthYearStr: string, accountId?: string): number => {
    if (!accountId) {
      return state.contas.reduce((sum, c) => sum + getSaldoMesAnterior(monthYearStr, c.id), 0);
    }

    const currentMonthStart = `${monthYearStr}-01`;
    let balance = 0;

    const conta = state.contas.find((c) => c.id === accountId);
    if (conta) balance = conta.saldoInicial;

    state.lancamentos.forEach((l) => {
      if (l.tipo === 'despesa_provavel') return;
      if (l.data < currentMonthStart && l.recebidoPagoEfetivado) {
        if ((l.tipo === 'receita' || l.tipo === 'retirada_cofrinho') && l.contaId === accountId) {
          balance += l.valor;
        } else if ((l.tipo === 'despesa' || l.tipo === 'deposito_cofrinho') && l.contaId === accountId) {
          balance -= l.valor;
        } else if (l.tipo === 'transferencia') {
          if (l.contaId === accountId) balance -= l.valor;
          if (l.paraContaId === accountId) balance += l.valor;
        }
      }
    });

    return balance;
  };

  const getSaldoAtual = (monthYearStr: string, accountId?: string): number => {
    if (!accountId) {
      return state.contas.reduce((sum, c) => sum + getSaldoAtual(monthYearStr, c.id), 0);
    }

    let balance = getSaldoMesAnterior(monthYearStr, accountId);

    state.lancamentos.forEach((l) => {
      if (l.tipo === 'despesa_provavel') return;
      if (l.data.startsWith(monthYearStr) && l.recebidoPagoEfetivado) {
        if ((l.tipo === 'receita' || l.tipo === 'retirada_cofrinho') && l.contaId === accountId) {
          balance += l.valor;
        } else if ((l.tipo === 'despesa' || l.tipo === 'deposito_cofrinho') && l.contaId === accountId) {
          balance -= l.valor;
        } else if (l.tipo === 'transferencia') {
          if (l.contaId === accountId) balance -= l.valor;
          if (l.paraContaId === accountId) balance += l.valor;
        }
      }
    });

    return balance;
  };

  const getForecastData = (monthYearStr: string, accountId?: string) => {
    const saldoMesAnterior = getSaldoMesAnterior(monthYearStr, accountId);
    const saldoAtual = getSaldoAtual(monthYearStr, accountId);
    
    let receitasConsolidadas = 0;
    let receitasPendentes = 0;
    let despesasConsolidadas = 0;
    let despesasPendentes = 0;

    state.lancamentos.forEach((l) => {
      if (l.tipo === 'despesa_provavel') return;
      if (!isDateInMonthYear(l.data, monthYearStr)) return;

      if (l.tipo === 'receita' || l.tipo === 'retirada_cofrinho') {
        if (!accountId || l.contaId === accountId) {
          if (l.recebidoPagoEfetivado) {
            receitasConsolidadas += l.valor;
          } else {
            receitasPendentes += l.valor;
          }
        }
      } else if (l.tipo === 'despesa' || l.tipo === 'deposito_cofrinho') {
        if (!accountId || l.contaId === accountId) {
          if (l.recebidoPagoEfetivado) {
            despesasConsolidadas += l.valor;
          } else {
            despesasPendentes += l.valor;
          }
        }
      } else if (l.tipo === 'transferencia') {
        if (accountId) {
          if (l.contaId === accountId) { // Outflow
            if (l.recebidoPagoEfetivado) {
              despesasConsolidadas += l.valor;
            } else {
              despesasPendentes += l.valor;
            }
          }
          if (l.paraContaId === accountId) { // Inflow
            if (l.recebidoPagoEfetivado) {
              receitasConsolidadas += l.valor;
            } else {
              receitasPendentes += l.valor;
            }
          }
        }
      }
    });

    let activeInvoices = 0;
    if (!accountId) {
      activeInvoices = getTotalInvoicesValue(monthYearStr);
    } else {
      const linkedCards = state.cartoes.filter(c => c.contaVinculadaId === accountId);
      linkedCards.forEach((card) => {
        activeInvoices += getCardInvoiceValue(card.id, monthYearStr);
      });
    }

    const forecast = saldoMesAnterior + receitasConsolidadas + receitasPendentes - despesasConsolidadas - despesasPendentes - activeInvoices;

    return {
      saldoMesAnterior,
      receitasConsolidadas,
      receitasPendentes,
      despesasConsolidadas,
      despesasPendentes,
      activeInvoices,
      forecast
    };
  };

  // BACKUP & RESTORE / DATA MUTATIONS
  const clearLancamentos = () => {
    updateState((prev) => {
      const allLancIds = prev.lancamentos.map(l => l.id);
      return {
        ...prev,
        lancamentos: [],
        deletedIds: Array.from(new Set([...(prev.deletedIds || []), ...allLancIds])),
        lastModifiedAt: Date.now()
      };
    });
  };

  const resetAllData = () => {
    updateState(getDefaultState());
  };

  const eraseAllData = () => {
    const defaultState = getDefaultState();
    updateState((prev) => {
      const allIds = [
        ...prev.contas.map(i => i.id),
        ...prev.cartoes.map(i => i.id),
        ...prev.lancamentos.map(i => i.id),
        ...prev.cofrinhos.map(i => i.id),
        ...prev.cofrinhoHistorico.map(i => i.id)
      ];
      return {
        ...prev,
        contas: [],
        cartoes: [],
        categorias: defaultState.categorias,
        lancamentos: [],
        cofrinhos: [],
        cofrinhoHistorico: [],
        metas: [],
        metaContribuicoes: [],
        mesesDefinidos: [],
        deletedIds: Array.from(new Set([...(prev.deletedIds || []), ...allIds])),
        lastModifiedAt: Date.now()
      };
    });
  };

  const importStateFromJSON = (jsonStr: string): boolean => {
    try {
      const parsed = JSON.parse(jsonStr);
      // Validate structure roughly
      if (
        Array.isArray(parsed.contas) &&
        Array.isArray(parsed.cartoes) &&
        Array.isArray(parsed.categorias) &&
        Array.isArray(parsed.lancamentos) &&
        Array.isArray(parsed.cofrinhos)
      ) {
        const now = Date.now();
        const rawLancamentos: Lancamento[] = parsed.lancamentos || [];
        const normalizedLancamentos = rawLancamentos.map(l => {
          if (isLancamentoParcelado(l) && !l.dataCompra) {
            return {
              ...l,
              dataCompra: getLancamentoPrimaryDate(l, rawLancamentos)
            };
          }
          return l;
        });

        // Freshen timestamps so imported data takes precedence over cloud data
        const freshen = (arr: any[]) => arr.map(item => ({ ...item, updatedAt: now }));

        updateState({
          contas: freshen(parsed.contas),
          cartoes: freshen(parsed.cartoes),
          categorias: freshen(parsed.categorias),
          lancamentos: freshen(normalizedLancamentos),
          cofrinhos: freshen(parsed.cofrinhos),
          cofrinhoHistorico: freshen(parsed.cofrinhoHistorico || []),
          mesesDefinidos: parsed.mesesDefinidos || [],
          deletedIds: parsed.deletedIds || [],
          theme: parsed.theme || 'clean',
          lastModifiedAt: now
        });
        
        return true;
      }
    } catch (e) {
      console.error('Failed to import JSON data', e);
    }
    return false;
  };

  return {
    state: derivedState,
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
    setState: safeSetState,
  };
}
