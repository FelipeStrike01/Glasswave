<div align="center">

<img src="build/icon.png" width="78" alt="">

# Glasswave

**Um Dock na base da tela. Sua música e os controles do Windows no topo.**

[![Baixar para Windows x64](https://img.shields.io/badge/Baixar_para_Windows_x64-v1.0.0-7562D9?style=for-the-badge)](https://github.com/FelipeStrike01/Glasswave/releases/download/v1.0.0/Glasswave-Setup-1.0.0-x64.exe)
[![Compilação no Windows](https://github.com/FelipeStrike01/Glasswave/actions/workflows/windows.yml/badge.svg)](https://github.com/FelipeStrike01/Glasswave/actions/workflows/windows.yml)

[Instalação](#instalação) · [Escolher a barra](#escolher-a-barra) · [Atalhos](#atalhos) · [Compilar](#desenvolvimento) · [Releases](https://github.com/FelipeStrike01/Glasswave/releases)

<img src="docs/images/dock.png" width="677" alt="Dock do Glasswave com ampliação dos ícones e mini player aberto à direita">

</div>

## Música e controles

Passe o mouse no traço no topo da tela para abrir a capa. Role para baixo para ajustar volume, brilho e foco. Para abrir os controles diretamente, clique no traço.

<p align="center">
  <img src="docs/images/player.png" width="44%" alt="Player com capa quadrada, indicador de fones, progresso e botões de reprodução">
  <img src="docs/images/central.png" width="44%" alt="Central de Controle com volume, brilho, atalhos e sessão de foco">
</p>

O Glasswave acompanha a sessão de mídia ativa do Windows. Se dois apps estiverem tocando, selecione o que quer controlar em **Preferências → Música → Fonte de mídia**. O vidro do player muda de cor com a capa. O Dock também pode acompanhar o papel de parede.

## Instalação

1. [Baixe o instalador x64 da versão 1.0.0](https://github.com/FelipeStrike01/Glasswave/releases/download/v1.0.0/Glasswave-Setup-1.0.0-x64.exe).
2. Execute `Glasswave-Setup-1.0.0-x64.exe`, escolha a pasta e abra o Glasswave pelo menu Iniciar.
3. Pressione <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>Shift</kbd> + <kbd>G</kbd> para personalizar o app.

O instalador ainda não tem assinatura digital. O Windows pode exibir um aviso de fornecedor desconhecido. A [página da versão](https://github.com/FelipeStrike01/Glasswave/releases/tag/v1.0.0) traz o SHA-256 para conferir o download.

## Escolher a barra

Em **Preferências → Dock**, escolha onde as janelas maximizadas devem terminar.

| Para usar | Ajuste | Área das janelas |
| --- | --- | --- |
| Barra original | Ative **Manter a barra do Windows** | O Dock sai e o Windows volta a reservar o espaço da barra. O player superior continua ativo. |
| Dock sempre visível | Desative a barra nativa e escolha **Fixo, reservar espaço** | As janelas param acima do Dock. A reserva acompanha a altura, a distância da borda e a escala da tela. |
| Dock automático | Escolha **Ocultar se cobrir uma janela** ou **Só na borda** | As janelas podem chegar até a borda inferior. Encoste o mouse nela para revelar o Dock. |

<p align="center"><img src="docs/images/preferencias.png" width="860" alt="Preferências do Dock com a opção para manter a barra do Windows e o modo fixo"></p>

_As capturas mostram a interface do Glasswave com música, ícones e fundo de demonstração._

## Atalhos

| Ação | Como fazer |
| --- | --- |
| Preferências | Ctrl + Alt + Shift + G ou clique direito no Dock |
| Player principal | Passe o mouse no travessão superior |
| Central de Controle | Clique no travessão ou role o player para baixo |
| Mostrar o Dock | Encoste na borda inferior do monitor principal |
| Mini player | Clique na capa do Dock. Clique novamente ou use × para fechar |
| Ajustar volume | Gire a roda sobre a capa |
| Pausar e retomar | Clique na capa com o botão do meio |
| Escolher a fonte | Preferências → Música → Fonte de mídia |
| Restaurar a barra do Windows | Ctrl + Alt + Shift + D ou menu de contexto do Dock |
| Sair | Clique com o botão direito no player superior e escolha Sair do Glasswave |

Quando um atalho está em uso por outro programa, use o menu de contexto.

## Personalização

- **Dock** — três perfis rápidos, ocultação inteligente, exibição somente pela borda ou sempre visível, altura, afastamento da borda, espaçamento, ampliação, nomes de apps, indicadores de execução, atalhos fixados, sensibilidade e tempo para recolher.
- **Aparência** — paleta do papel de parede, cor da capa, grafite ou cor personalizada, opacidade, curvatura, velocidade, movimento reduzido, abertura do player por hover e tempo de fechamento.
- **Música** — fonte automática ou manual, capa opcional no Dock, identificação da saída padrão, sentido da rolagem, intervalo dos saltos, volume pela roda, passo de volume, clique central, tempo total ou restante e transição das capas.
- **Tela e foco** — filtro quente com intensidade e horário, limite de escurecimento por software, duração das sessões, notificações e pausa de mídia programada. O timer de pausa atua sobre a sessão controlada quando termina.
- **Sistema** — inicialização com o Windows na versão empacotada, abertura das preferências ao iniciar, cópia da faixa com Ctrl + Alt + Shift + C e controles opcionais com Ctrl + Alt + Shift e as teclas ←, → e Espaço.
- A busca encontra ajustes pelo nome ou descrição. Importe e exporte perfis JSON ou restaure os padrões. A importação preserva a opção de inicialização do computador.

## Compatibilidade e limites

Alvo de distribuição em Windows 10 e 11 x64. Validado localmente no Windows 10 22H2, build 19045. A execução no Windows 11 ainda precisa de validação. Use Windows PowerShell 5.1 e .NET Framework 4.8. Não é necessária a instalação de Node.js para usar os pacotes prontos.

O Dock e os filtros atuam no monitor principal. Enquanto o Dock está ativo, um auxiliar oculta a barra nativa e ajusta a área de trabalho de acordo com o modo selecionado. A área anterior é restaurada na saída ou perda de contato. Ao trocar de monitor ou escala, desative e reative o Dock se o Windows recalcular a área. Jogos em tela cheia exclusiva e janelas elevadas podem ignorar sobreposições.

Para restaurar manualmente em caso de falha, feche o Glasswave e aguarde o auxiliar. Se a barra continuar oculta, reinicie o Windows Explorer no Gerenciador de Tarefas ou encerre a sessão do Windows.

A integração usa as [sessões de mídia do Windows](https://learn.microsoft.com/en-us/uwp/api/windows.media.control.globalsystemmediatransportcontrolssessionmanager). A lista depende dos apps que publicam sessões, inclusive navegadores. Cada app decide se permite avançar, voltar, buscar ou pausar. Sessões do mesmo programa são numeradas pela ordem atual. O ícone de áudio representa a saída padrão informada pelo driver. Se o monitor não responder ao DDC/CI, o programa escurece a imagem por software. O filtro quente é próprio do Glasswave.

## Desenvolvimento

Use Node.js 24 ou 26 x64, npm e Git no Windows. A primeira compilação baixa dependências e ferramentas de empacotamento.

```powershell
npm ci
npm test
npm start
npm run portable
npm run build
```

O instalador NSIS e a pasta `win-unpacked` são gerados em `dist/`. A compilação padrão não possui certificado de assinatura. Não distribua certificados ou dados pessoais no repositório.

| Caminho | Função |
| --- | --- |
| `src/main.js` | Ciclo de vida, IPC e integração das janelas |
| `src/dock/` | Visibilidade, ampliação, mini player e barra |
| `src/player/` | Player superior e Central de Controle |
| `src/settings/` | Preferências, validação e atalhos |
| `src/shared/` | Movimento, cores, vidro e ícones de saída |
| `src/windows/` | Sessões de mídia, filtros e rádios |
| `native/` | Auxiliares de janelas, Core Audio e monitor |
| `scripts/` | Compilação local dos auxiliares C# |
| `tests/` | Testes de geometria, movimento, perfis e mídia |

A integração contínua em `.github/workflows/windows.yml` testa e empacota em um runner Windows. Ela gera um artefato para download e não publica releases. Consulte [o roteiro de validação](TESTING.md) antes de distribuir uma versão.

## Dados e distribuição

O aplicativo usa a miniatura do papel de parede mantida pelo Windows e não captura a tela para calcular a paleta. A arte, a lista de janelas e os metadados de mídia são processados localmente. Preferências ficam em `preferences.json` na pasta de dados do Electron. O perfil exportado pode incluir o identificador do app de mídia selecionado.

O projeto ainda não possui uma licença de redistribuição. As dependências mantêm suas respectivas licenças.
