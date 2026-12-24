<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/marca/svg/ceifeiro-logo-negativo.svg">
    <img src="public/marca/svg/ceifeiro-logo.svg" alt="Ceifeiro" width="260">
  </picture>
</p>

<p align="center">
  Sistema de gestão para igrejas: a matriz enxerga a rede, e cada filial cuida do que é seu.
</p>

<p align="center">
  <img alt="Next.js 15" src="https://img.shields.io/badge/Next.js-15-0f172a">
  <img alt="React 18" src="https://img.shields.io/badge/React-18-2D6A4F">
  <img alt="TypeScript 5" src="https://img.shields.io/badge/TypeScript-5-2D6A4F">
  <img alt="Tailwind CSS 4" src="https://img.shields.io/badge/Tailwind-4-2D6A4F">
</p>

Este repositório é o **site**. A API fica em [`ceifeiro-api`](https://github.com/Ecle-Tech-Team/ceifeiro-api).

## O que faz

| Área | O que dá para fazer |
| --- | --- |
| **Pessoas** | Membros, departamentos, ceifeiros, aniversariantes, carteirinha, cartas e importação por planilha |
| **Visitantes** | Cadastro, contatos feitos e passagem para membro |
| **Agenda** | Eventos, avisos, escalas dos cultos e visitas entre igrejas (Congregar) |
| **Financeiro** | Entradas e saídas, recibo, orçamento, relatório e informe anual de contribuições |
| **Estoque e pedidos** | Produtos com validade e pedidos da filial respondidos pela matriz |
| **Rede** | Cadastro de filiais e convite do pastor por link |
| **App do membro** | Agenda, avisos, hinário, favoritos, playlists e grupo de louvor com cifra |
| **Telão** | Agenda e avisos da semana na TV da igreja |

## Quem usa

| Perfil | Onde entra | O que vê |
| --- | --- | --- |
| Pastor Matriz | Painel no computador | A própria igreja, as filiais e a assinatura |
| Pastor | Painel no computador | A própria igreja, inclusive o financeiro |
| Ceifeiro e Ceifeiro Matriz | Telas de celular | Eventos, avisos, visitantes, pedidos e as próprias escalas |
| Membro | App (`/pages/entrarApp`) | Só os próprios dados, a agenda e os hinos |

## Como funciona

```mermaid
flowchart LR
  P[Painel do pastor] --> S
  C[Celular do ceifeiro] --> S
  M[App do membro] --> S
  T[Telão] --> S
  S[Site<br>Next.js] -->|cookie de sessão| A[ceifeiro-api<br>Express]
  A --> B[(MySQL)]
```

O site mostra e envia; **quem decide o que cada pessoa pode ver ou mudar é sempre a API**.

As telas respondem no toque: reabrem com o que já tinham e se atualizam por trás, e ações simples aparecem antes de o servidor responder. Os detalhes estão em [`docs/DADOS.md`](docs/DADOS.md).

## Rodar localmente

O jeito mais simples sobe site, API e banco com dados de teste, usando o Docker. Clone os dois lado a lado, **com estes nomes de pasta**:

```bash
git clone https://github.com/Ecle-Tech-Team/ceifeiro.git Obreiro-Digital
git clone https://github.com/Ecle-Tech-Team/ceifeiro-api.git obreiro-digital-api
```

Depois siga o [passo a passo na API](https://github.com/Ecle-Tech-Team/ceifeiro-api/blob/master/docs/LOCAL.md), que também traz os usuários de teste.

<details>
<summary>Só o site, com uma API que já esteja rodando</summary>

Crie um arquivo `.env.local` com o endereço da API:

```
NEXT_PUBLIC_API_URL=http://localhost:8080/api
```

```bash
npm install
npm run dev
```

O endereço `http://localhost:3000` precisa estar em `CORS_ORIGINS`, na API.

</details>

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Desenvolvimento, com recarga automática |
| `npm run build` | Compila para produção |
| `npm start` | Sobe a versão compilada |
| `npm test` | Testes da fila de envios (Node 22.18 ou mais novo) |

## Estrutura

```
app/
├─ api/          cliente da API, memória das telas e fila de envios
├─ components/   peças compartilhadas (menu, modais, formulários)
├─ pages/        uma pasta por tela; as de celular terminam em "Mobile"
├─ styles/       cores da marca e classes do design
└─ utils/        datas, dinheiro, telefone, CNPJ e sessão
```

Cores, logo e regras de uso estão em [`MARCA.md`](MARCA.md).

> O sistema se chamava **Obreiro Digital**; o nome antigo ainda aparece em pastas e configurações do Docker.
