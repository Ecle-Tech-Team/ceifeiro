# Marca Ceifeiro

Logo: o nome "ceifeiro" em Nunito ExtraBold (800), com os pingos dos dois "i" trocados por grãos de trigo (Mateus 9:37–38). O logo tem uma cor só: verde Floresta em fundo claro, ou branco sobre o verde. Ícone: o "i" com o grão, em branco, num quadrado verde de cantos arredondados.

## Arquivos (`public/marca/`)

| Arquivo | Uso |
| --- | --- |
| `svg/ceifeiro-logo.svg` | Logo principal, em fundo claro |
| `svg/ceifeiro-logo-negativo.svg` | Logo em fundo verde ou escuro |
| `svg/ceifeiro-logo-preto.svg` | Uma cor só (carimbo, impressão em preto) |
| `svg/ceifeiro-icone.svg` | Ícone do app (quadrado verde arredondado) |
| `svg/ceifeiro-simbolo.svg` | Só o "i" com o grão, sem fundo |
| `svg/ceifeiro-perfil-redes.svg` | Foto de perfil (Instagram, WhatsApp): quadrado cheio, símbolo menor porque as redes cortam em círculo |
| `png/…` | As mesmas peças em PNG: ícone 512, 192 e 180 (Apple), favicon 16/32/48, perfil 1080, logo 1200 |

Os nomes estão em contornos: os SVGs não dependem da fonte instalada. No Next.js, `app/icon1.png` (32 px, aba do navegador), `app/icon.png` (512 px) e `app/apple-icon.png` viram as tags de ícone do site automaticamente, com um código de versão no endereço: quando a imagem muda, o navegador baixa a nova em vez de usar a do cache. O `public/favicon.ico` fica só para quem pede `/favicon.ico` direto.

## Cores (`app/styles/marca.css`)

| Cor | Hex | Uso |
| --- | --- | --- |
| Verde Floresta | `#2D6A4F` | Logo inteiro (nome e grãos), fundo do ícone, botões e links |
| Branco | `#FFFFFF` | Logo negativo, desenho do ícone |
| Creme | `#FBF7EE` | Fundo das telas; não entra no logo |

O verde Floresta tem 6,4:1 de contraste com o branco e 6,0:1 com o creme: pode ser usado em texto e botões. Hover e pressionado usam o verde escuro `#22503C`. Não há dourado: a marca é verde, branco e creme.

## Regras de uso

- Espaço livre em volta do logo: pelo menos a altura de um grão.
- Tamanho mínimo: logo com 96 px de largura; abaixo disso, use o ícone.
- Não esticar, girar, pintar os grãos de outra cor, colocar sombra ou contorno.
- Não colocar o logo verde sobre fundo azul ou fotos: use o negativo sobre fundo verde ou escuro.
- Não acrescentar foice, cruz ou outros símbolos ao lado do nome.

## Gerar de novo

`scripts/marca/gerar_marca.py` gera todos os arquivos a partir da fonte Nunito 800 (`@fontsource/nunito`). Precisa de Python com `fonttools`, `rsvg-convert` e ImageMagick:

```bash
python3 scripts/marca/gerar_marca.py node_modules/@fontsource/nunito/files/nunito-latin-800-normal.woff public/marca
```
