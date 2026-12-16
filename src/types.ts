export interface Conta {
  id: string;
  nome: string;
  saldoInicial: number;
  cor: string;
  chavePix?: string;
  updatedAt?: number;
  isMain?: boolean;
}

export interface Cartao {
  id: string;
  nome: string;
  limiteTotal: number;
  limiteUtilizado: number;
  diaFechamento: number;
  diaVencimento: number;
  contaVinculadaId: string;
  cor: string;
  updatedAt?: number;
}

export interface Categoria {
  id: string;
  nome: string;
  tipo?: 'receita' | 'despesa' | 'geral';
  icone?: string;
  updatedAt?: number;
}

export interface ParticipanteDespesa {
  nome: string;
  valor: number;
  isPorcentagem: boolean;
  rawValor?: string;
}

export interface Lancamento {
  id: string;
  tipo: 'receita' | 'despesa' | 'despesa_cartao' | 'transferencia' | 'retirada_cofrinho' | 'deposito_cofrinho' | 'despesa_provavel' | 'receita_provavel';
  valor: number;
  recebidoPagoEfetivado: boolean; // Recebido (Receita), Pago (Despesa), Efetivado (Transferência)
  estorno?: boolean; // Estorno/Ajuste para Despesa de Cartão
  data: string; // YYYY-MM-DD (vazio para lançamentos indefinidos)
  dataCompra?: string; // YYYY-MM-DD (Data original da compra/lançamento do cartão)
  descricao: string;
  categoriaId?: string;
  contaId?: string; // Conta Bancária (Receita/Despesa), "da conta" (Transferência)
  paraContaId?: string; // "para conta" (Transferência)
  cartaoId?: string; // Cartão de Crédito (Despesa de Cartão)
  fixoRecorrente?: boolean;
  parcelado?: boolean;
  numParcelas?: number;
  isValorParcela?: boolean;
  fixar?: boolean; // Despesa Provável: repetir com valor original ao finalizar
  valorOriginal?: number; // Despesa Provável: valor antes das atualizações de valor
  mesesFinalizados?: string[]; // Despesa Provável (fixada): meses YYYY-MM em que já foi finalizada
  provavelOrigemId?: string; // Cadeia de origem da Despesa Indefinida
  provavelMesFinalizado?: string; // Mês YYYY-MM em que o lançamento indefinido foi finalizado
  grupoId?: string;
  isShared?: boolean;
  participantes?: ParticipanteDespesa[];
  originalSharedLancamentoId?: string; // ID of the expense that generated this reimbursement income
  isReimbursement?: boolean; // To identify generated incomes
  faturaPagamentoId?: string; // Links payment despesa with clearing despesa_cartao
  cofrinhoId?: string; // Associated cofrinho/reserva ID
  updatedAt?: number;
}

export interface Cofrinho {
  id: string;
  nome: string;
  saldoAtual: number;
  meta?: number;
  cor: string;
  valorInicial?: number;
  updatedAt?: number;
}

export interface CofrinhoHistorico {
  id: string;
  cofrinhoId: string;
  tipo: 'deposito' | 'retirada' | 'rendimento_adicionar' | 'rendimento_atualizar';
  valor: number;
  data: string;
  contaId?: string;
  motivo?: string;
  periodo?: string; // '15 dias', '30 dias', '60 dias', 'personalizado'
  isInitial?: boolean;
  lancamentoId?: string;
  updatedAt?: number;
}

export interface MetaFinanceira {
  id: string;
  nome: string;
  tipo: string;
  valorDesejado: number;
  valorAcumulado: number;
  dataInicio: string;
  dataDesejada: string;
  prioridade: 'baixa' | 'media' | 'alta';
  valorMensalDefinido: number;
  status: 'em_andamento' | 'pausada' | 'concluida';
  categoriasProtegidas: string[];
  updatedAt?: number;
}

export interface MetaContribuicao {
  id: string;
  metaId: string;
  valor: number;
  data: string;
  observacao?: string;
  updatedAt?: number;
}

export type ViewType = 'dashboard' | 'extrato' | 'categorias' | 'contas_cartoes' | 'reservas_cofrinhos' | 'configuracoes' | 'tutorial';

export interface FlucState {
  contas: Conta[];
  cartoes: Cartao[];
  categorias: Categoria[];
  lancamentos: Lancamento[];
  cofrinhos: Cofrinho[];
  cofrinhoHistorico: CofrinhoHistorico[];
  metas: MetaFinanceira[];
  metaContribuicoes: MetaContribuicao[];
  theme: 'dark' | 'clean';
  mesesDefinidos?: string[];
  deletedIds?: string[];
  lastSyncUpload?: number;
  lastSyncDownload?: number;
  lastModifiedAt?: number;
}

declare global {
  interface Window {
    showToast?: (mensagem: string, tipo?: 'sucesso' | 'erro' | 'info') => void;
  }
}
