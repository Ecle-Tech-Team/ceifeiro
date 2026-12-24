# Ceifeiro

Sistema de gerenciamento de igrejas: membros, obreiros, eventos, avisos, estoque, pedidos,
financeiro e visitantes, com uma matriz e suas filiais. Este repositório é o site (Next.js 15).
A API fica em [`obreiro-digital-api`](https://github.com/Ecle-Tech-Team/obreiro-digital-api).

- **Pastor:** telas com menu lateral em `app/pages/<tela>`.
- **Obreiro:** telas de celular em `app/pages/<tela>Mobile`, que também funcionam no computador.
- **Apresentação:** `app/pages/apresentacao`, slides da agenda e dos avisos para a TV da igreja.

## Rodar localmente

O jeito mais simples sobe o site, a API e o banco com dados de teste. O passo a passo está em
`docs/LOCAL.md`, no repositório da API.

Só o site, apontando para uma API que já esteja rodando:

```bash
echo NEXT_PUBLIC_API_URL=http://localhost:8088/api > .env.local
npm install
npm run dev
```

## Marca e estilos

- `MARCA.md`: logo, cores e regras de uso da marca Ceifeiro. Os arquivos ficam em `public/marca/`.
- `app/globals.css`: tokens do Tailwind (`bg-marca`, `text-marca`, `bg-marca-claro`, `bg-marca-escuro`, `bg-fundo`).
- `app/styles/od.css`: classes das telas redesenhadas, copiadas do canvas de design.
- `app/styles/marca.css`: as cores da marca (verde Floresta, branco e creme) como variáveis CSS.
