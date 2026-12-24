# Guia do Glasswave para Windows

[Voltar ao projeto](../README.md) · [Spotify e Discord](../README.md#spotify-e-discord) · [Assistente](assistente.md)

## Música e controles

Passe o mouse no traço no topo da tela para abrir a capa. Role para baixo para ajustar volume, brilho e foco. Para abrir os controles diretamente, clique no traço.

<p align="center">
  <img src="images/player.png" width="44%" alt="Player com capa quadrada, indicador de fones, progresso e botões de reprodução">
  <img src="images/central.png" width="44%" alt="Central de Controle com volume, brilho, atalhos e sessão de foco">
</p>

O Glasswave acompanha a sessão de mídia ativa do Windows. Se dois apps estiverem tocando, selecione o que quer controlar em **Preferências → Música → Fonte de mídia**. O vidro do player muda de cor com a capa. O Dock também pode acompanhar o papel de parede.

## Atualizações

**Quem usa a v1.0.0 precisa instalar a v1.2.0 uma vez.** Desde a v1.1.0, o Glasswave consulta a versão estável no GitHub ao iniciar e a cada seis horas. Para conferir manualmente, abra **Preferências → Atualizações → Verificar agora**.

Quando houver uma versão nova, clique em **Baixar atualização**. Depois da conferência do SHA-512, escolha **Instalar e reiniciar**. Salve o trabalho antes de confirmar. O instalador do Windows será aberto. Quem estiver executando a pasta portátil também receberá o instalador e deverá usar o atalho da nova instalação.

## Temas do Dock

Escolha **Dark**, **White** ou **Originais** em **Preferências → Ícones**. A galeria tem busca e nove páginas com 25 apps cada. O tema vale para o Dock e o Iniciar. Aplicativos sem correspondência usam o ícone do Windows quando disponível.

<p align="center">
<img src="icons/dark-1.png" width="49%" alt="Ícones Dark">
<img src="icons/white-1.png" width="49%" alt="Ícones White">
</p>

[Ver as 18 páginas](icons/README.md) · [Baixar os 450 SVG](https://github.com/FelipeStrike01/Glasswave/releases/download/v1.2.0/Glasswave-Icons-1.2.0.zip)

Em **Aparência → Cor do vidro**, escolha **Papel de parede**. Com a integração do Wallpaper Engine ligada, a cor vem da prévia do projeto selecionado no monitor principal. A verificação ocorre a cada 15 segundos. A paleta acompanha a troca de cena, sem amostrar cada quadro da animação. Se a cena estiver indisponível ou sem prévia, o Glasswave tenta usar o fundo do Windows.

## Escolher a barra

Em **Preferências → Dock**, escolha onde as janelas maximizadas devem terminar.

| Para usar | Ajuste | Área das janelas |
| --- | --- | --- |
| Barra original | Ative **Manter a barra do Windows** | O Dock sai e o Windows volta a reservar o espaço da barra. O player superior continua ativo. |
| Dock sempre visível | Desative a barra nativa e escolha **Fixo, reservar espaço** | As janelas param acima do Dock. A reserva acompanha a altura, a distância da borda e a escala da tela. |
| Dock automático | Escolha **Ocultar se cobrir uma janela** ou **Só na borda** | As janelas podem chegar até a borda inferior. Encoste o mouse nela para revelar o Dock. |

<p align="center"><img src="images/preferencias.png" width="860" alt="Preferências do Dock com a opção para manter a barra do Windows e o modo fixo"></p>

_As capturas mostram a interface do Glasswave com música, ícones e fundo de demonstração._

## Iniciar e pesquisa

O **símbolo do Windows** à esquerda abre o Iniciar do Glasswave. Digite o nome de um aplicativo e pressione Enter para abrir o primeiro resultado ou clique em **Todos os apps**. Com o Dock ativo, pressione **Windows** para abrir o mesmo painel, integrado à borda e à paleta da barra. **Ctrl + Esc** continua abrindo o Iniciar do Windows.

Use **Win + S** ou **Alt + Espaço** para abrir o Spotlight. Digite um nome ou ID de aplicativo, escolha um resultado com ↑ ou ↓ e pressione Enter. Esc fecha a pesquisa. Os resultados vêm dos aplicativos locais registrados no Windows.

Em **Preferências → Sistema**, desligue **Tecla Windows** para devolver Win e Win + S ao sistema. Isso também acontece ao restaurar a barra original ou sair do Glasswave. O atalho Alt + Espaço é independente e pode ser desligado em **Spotlight** se você já usa outro iniciador.

<p align="center"><img src="images/spotlight.png" width="620" alt="Pesquisa por nome ou ID com navegação por teclado"></p>

No Iniciar do Glasswave, abra **Bandeja** para ver as janelas minimizadas. Clique no título de uma janela minimizada para restaurá-la. Na seção **Em segundo plano**, os itens da bandeja usam a ação padrão informada pelo Windows. Quando o sistema não expõe esses itens ao Glasswave, use **Abrir bandeja do Windows**. Se o painel nativo não abrir diretamente, a barra original aparece por nove segundos. Feche os painéis com Esc ou clique fora deles.

<p align="center">
<img src="images/iniciar.png" width="54%" alt="Iniciar com busca, aplicativos do Dock e atalhos">
<img src="images/bandeja.png" width="40%" alt="Painel de aplicativos com janelas minimizadas e bandeja">
</p>

## Mixer e widgets

Clique no ícone de ondas do Dock para controlar a saída padrão e silenciar ou ajustar cada aplicativo. O mixer agrupa sessões pelo nome do processo. Só aparecem programas com uma sessão de áudio disponível na saída atual.

Na Ilha, alterne entre **Música**, **Controles** e **Hoje** com a roda ou pelas abas. Em **Hoje**, o botão de ajustes abre **Widgets**. Busque um aplicativo pelo nome ou ID, clique em **+** e escolha se quer iniciar, abrir ou focar a janela, ou destacar o canal no mixer. Você pode renomear e ordenar até seis widgets.

<p align="center">
<img src="images/mixer.png" width="42%" alt="Controle de volume por aplicativo">
<img src="images/hoje.png" width="42%" alt="Ilha com seis widgets, busca, mixer e foco">
</p>

## Atalhos

A instalação do tema Carbon fica em **Preferências → Spotify e Discord**.

| Ação | Como fazer |
| --- | --- |
| Iniciar do Glasswave | Windows com o Dock ativo |
| Pesquisa de aplicativos | Win + S com o Dock ativo ou Alt + Espaço |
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

## Assistente e pílula da versão 1.3

Esta prévia adiciona as páginas **Ilha e avisos**, **Widgets** e **Assistente**. O Iniciar passa a compartilhar a largura do Dock e incorpora os painéis Áudio e Bandeja. O [guia da prévia](assistente.md) descreve a instalação, os atalhos e os limites de cada conector.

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
