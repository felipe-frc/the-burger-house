const actions: Record<string, string> = {
  OrderStatusChanged: 'Status do pedido atualizado', ProductUpdated: 'Produto atualizado', ProductCreated: 'Produto cadastrado',
  StockMovementRecorded: 'Movimentação registrada', StockItemCreated: 'Insumo cadastrado', TeamMemberChanged: 'Equipe atualizada',
  AgendaEventChanged: 'Compromisso atualizado', OperationLimitsChanged: 'Metas da operação atualizadas',
  PaymentApproved: 'Pagamento aprovado', PaymentRefunded: 'Estorno registrado', LoginSucceeded: 'Sessão iniciada',
  Logout: 'Sessão encerrada',
};
const entities: Record<string, string> = {
  Order: 'Pedidos', Product: 'Cardápio', StockItem: 'Estoque', TeamMember: 'Equipe', Agenda: 'Agenda',
  Store: 'Configurações', Payment: 'Pagamentos', AdminUser: 'Acesso', AdminSession: 'Acesso',
};
export const auditActionLabel = (action: string) => actions[action] ?? 'Alteração registrada';
export const auditEntityLabel = (entity: string) => entities[entity] ?? 'Outros';
