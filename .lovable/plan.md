# Plano — ERP para Supermercados (Primeira Entrega)

Conforme pedido no item 27, antes de construir apresento arquitetura, modelo de dados, regras de segurança e o plano por etapas. Esta primeira entrega cobre os 12 itens solicitados, com tudo funcionando de verdade (banco real, login real, regras aplicadas no servidor). Integrações externas (NFC-e, TEF, Pix, DF-e) ficam para a Etapa 4 e aparecem no sistema claramente marcadas como "ainda não disponível".

## O que será entregue agora

1. **Login** — e-mail e senha, cada funcionário com sua conta.
2. **Cadastro da empresa** — no primeiro acesso, quem cria a conta registra a empresa e vira o Proprietário.
3. **Lojas** — cadastrar várias lojas por empresa; dados separados por loja.
4. **Funcionários** — nome, código interno, cargo, loja, ativo/inativo, histórico de atividades. O proprietário convida o funcionário e define o perfil.
5. **Permissões** — 8 perfis (Proprietário, Gerente geral, Operador de caixa, Estoquista, Conferente, Comprador, Financeiro, Contador). Só o Proprietário aprova operações sensíveis. Funcionários não veem custo, margem nem financeiro.
6. **Dashboard gerencial** — estoque total, produtos abaixo do mínimo, autorizações pendentes, movimentações recentes, vendas do dia (a partir do PDV), gráficos.
7. **Produtos** — código interno, código de barras, descrição, marca, categoria, fornecedor, unidades, fator de conversão, custo, preço, estoque mínimo, venda por peso. Tabela pesquisável com filtros.
8. **Fornecedores** — CNPJ, contato, prazo, produtos vinculados.
9. **Estoque com movimentações** — entradas, saídas, perdas e ajustes, sempre com histórico imutável. Ajustes só entram após aprovação do proprietário.
10. **Inventário rotativo pelo celular** — tela otimizada para celular, leitura de código de barras pela câmera, contagem cega (o estoquista não vê a quantidade esperada). Divergências vão para aprovação.
11. **Central de autorizações** — funcionário solicita (desconto, cancelamento, ajuste, baixa etc.), proprietário aprova ou recusa pelo computador ou celular, com atualização em tempo real. Cada aprovação vale para uma única operação e é registrada (quem pediu, o quê, motivo, valor, data/hora, quem aprovou, resultado).
12. **PDV (estrutura inicial)** — abertura de caixa com fundo de troco, leitor de código de barras, busca rápida, venda por peso/unidade, botões grandes, cálculo de troco, sangria, suprimento, suspender venda, pedir desconto/cancelamento, fechamento com conferência cega e relatório de divergência. Pagamento em dinheiro registrado; Pix e cartão ficam registrados como "lançamento manual — sem integração" (nunca simulados como aprovados). Sem emissão fiscal nesta etapa.

Os demais módulos do menu (Financeiro, Cartões e Pix, Auditoria de taxas, Precificação, BI, IA etc.) aparecem no menu com aviso "Em desenvolvimento — Etapa X", sem botões falsos.

## Visual

Menu lateral recolhível, visual limpo e profissional em tons de verde-escuro e neutros (sem roxo), números grandes e legíveis, PDV com botões grandes, versão mobile completa. Instalável no celular como app (ícone na tela inicial).

## Etapas seguintes

- **Etapa 2** — vendas completas, compras, recebimento de mercadorias, controle de perdas.
- **Etapa 3** — financeiro, precificação, curva ABC, metas, DRE, relatórios.
- **Etapa 4** — NF-e/NFC-e, consulta de notas contra o CNPJ, TEF, Pix, conciliação e auditoria de taxas (exige contratar um provedor fiscal/pagamentos homologado — vou pedir sua escolha e as chaves nesse momento).
- **Etapa 5** — assistente de IA, alertas inteligentes, fidelização, sugestões de compra, multilojas avançado.

## Detalhes técnicos

**Base**: Lovable Cloud (Postgres + Auth + Realtime), TanStack Start, funções de servidor para operações sensíveis.

**Modelo de dados (principais tabelas)**
```text
companies ─┬─ stores ─┬─ cash_registers ─ cash_sessions ─┬─ sales ─ sale_items
           │          │                                  └─ cash_movements (sangria/suprimento)
           │          └─ stock_levels (produto x loja)
           ├─ employees (user_id, store_id, código, cargo, ativo)
           ├─ user_roles (user_id, company_id, role)   ← papéis em tabela separada
           ├─ suppliers
           ├─ categories
           ├─ products ─ product_costs (custo restrito ao proprietário)
           ├─ stock_movements (append-only)
           ├─ inventory_counts ─ inventory_count_items
           ├─ authorization_requests (tipo, payload, valor, motivo, status, solicitante, aprovador)
           └─ audit_log (append-only)
```

**Segurança**
- RLS em todas as tabelas, sempre filtrando por `company_id` via função `security definer` (`is_member(company)`, `has_role(user, company, role)`).
- Custos e margens em tabela separada, legível só pelo proprietário.
- `stock_movements`, `audit_log`, `authorization_requests` e fechamentos de caixa: sem UPDATE/DELETE para funcionários; triggers bloqueiam alteração de registros fechados.
- Operações sensíveis (ajuste de estoque, desconto, cancelamento, alteração de preço) executadas por funções no banco que exigem uma autorização aprovada e não consumida; a autorização é marcada como usada na mesma transação (uso único, à prova de duplicidade).
- Trigger de auditoria grava quem/quando/o quê em toda alteração relevante.
- Chaves de idempotência em vendas e movimentações para evitar duplicidade.

**Testes**: testes automatizados das regras críticas (permissões por perfil, uso único de autorização, cálculo de troco, divergência de fechamento).

**Dados de demonstração**: botão opcional "Carregar produtos de exemplo", com os itens marcados como DEMO.
