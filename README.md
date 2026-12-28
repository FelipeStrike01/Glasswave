<p align="center">
  <img src="src/brand/glasswave.svg" alt="" width="92">
</p>
<h1 align="center">Glasswave</h1>
<p align="center">
  Um Dock para Windows, com a música na borda da tela.
</p>
<p align="center">
  <a href="https://github.com/FelipeStrike01/Glasswave/releases/download/v1.6.0/Glasswave-Setup-1.6.0-x64.exe"><b>Baixar para Windows x64 · 1.6.0</b></a>
  &nbsp; · &nbsp; <a href="https://github.com/FelipeStrike01/Glasswave/releases">Todas as versões</a>
  &nbsp; · &nbsp; <a href="docs/windows.md">Guia</a>
  &nbsp; · &nbsp; <a href="#comunidade">Comunidade</a>
</p>

<p align="center">
  <img src="docs/images/dock.png" width="720" alt="Dock com ícones ampliados e o mini player aberto">
</p>

Passe o mouse no traço no topo da tela para ver a faixa atual. Role a roda do mouse para abrir os controles de volume, brilho e foco. Na parte de baixo, clique na capa para abrir o mini player sem sair da janela em uso.

<p align="center">
  <img src="docs/images/player.png" width="43%" alt="Player com a paleta da capa e saída de áudio">
  <img src="docs/images/central.png" width="43%" alt="Controles de volume, brilho e foco">
</p>

Passe o mouse sobre o ícone de um aplicativo aberto para ver a janela. Use as setas para percorrer janelas do mesmo app. Clique na prévia para trazê-la à frente ou no **×** para fechar. O menu de contexto também oferece **Fechar janela**.

## Primeiros passos

Execute o instalador e abra o Glasswave pelo Iniciar. Use **Ctrl + Alt + Shift + G** para abrir as preferências. Em **Dock**, escolha se quer manter a barra do Windows, reservar espaço para o Dock ou deixá-lo aparecer só na borda.

| Atalho | Ação |
| --- | --- |
| Alt + Espaço | Buscar um aplicativo |
| Ctrl + Alt + Shift + D | Alternar entre o Dock e a barra do Windows |
| Clique direito no player superior | Acessar o menu e sair do Glasswave |
| Ctrl + Alt + G | Escrever para o assistente |
| Ctrl + Alt + Espaço | Falar com o assistente |

O projeto tem como alvo Windows 10 e 11 x64. O Windows 11 ainda precisa de validação. Os instaladores disponíveis no GitHub não têm assinatura digital. Confira os arquivos na [página de versões](https://github.com/FelipeStrike01/Glasswave/releases).

[Atalhos e recuperação da barra](docs/windows.md) · [Ícones personalizados em dois temas](docs/icons/README.md) · [Voz e assistente](docs/assistente.md)

## Spotify e Discord

Disponível a partir da [versão 1.4.0](https://github.com/FelipeStrike01/Glasswave/releases/tag/v1.4.0). A instalação do kit é opcional. Se você instalou a extensão da beta, use **Reaplicar** e reabra o Spotify.

<p align="center"><img src="docs/images/spotify.png" width="830" alt="Preferências do Glasswave com o instalador do tema e os seis selos do Discord"></p>

1. Entre no Spotify para Windows. No Glasswave, abra **Preferências → Spotify e Discord → Instalar kit**.
2. Feche e reabra o Spotify. O tema **Carbon** usa a capa desfocada atrás dos painéis. A cor do perfil aparece nos controles e no selo do Discord.
3. Para compartilhar a faixa, abra o Discord para desktop, permita a exibição de atividades e ative **Rich Presence**. **Mostrar a playlist** é uma escolha separada e pode revelar o nome de listas privadas.

O Glasswave reutiliza o Spicetify instalado. Quando necessário, o PowerShell baixa a [CLI 2.46.7](https://github.com/spicetify/cli/releases/tag/v2.46.7) e confere o SHA-256. **Reaplicar** reinstala o kit após mudanças do Spotify. **Restaurar tema** remove a extensão e recupera as preferências anteriores. O Spicetify continua instalado.

A extensão acompanha os [eventos do player](https://spicetify.app/docs/development/api-wrapper/methods/player) e se conecta localmente em `127.0.0.1:47831`. Quando você ativa o compartilhamento, o Glasswave passa título, artista, capa e tempo da faixa ao [Discord por RPC](https://docs.discord.com/developers/topics/rpc#setactivity). O nome da playlist depende dos dados disponíveis. Se a extensão perder a conexão, a presença pode usar os dados da sessão ativa do Spotify para Windows, sem a capa e a playlist. Desative Rich Presence para encerrar o compartilhamento. Se houver duas atividades, desligue a exibição nativa do Spotify em **Conexões** no Discord.

A captura usa dados de demonstração. A apresentação final no perfil depende do cliente do Discord.

## Preferências

<p align="center"><img src="docs/images/preferencias.png" width="830" alt="Preferências do Dock com ajuste de tamanho, altura e distância da borda"></p>

O Dock pode acompanhar o papel de parede do Windows ou a prévia do Wallpaper Engine. Em **Música**, selecione uma sessão se vários apps estiverem abertos. Em **Gerenciar perfil**, salve seus ajustes em JSON. Importar um perfil preserva as permissões locais de compartilhamento.

## Comunidade

[Relate um problema ou proponha uma ideia](https://github.com/FelipeStrike01/Glasswave/issues). Inclua a versão do Windows, a escala da tela e o que aconteceu. Se for sobre o tema, informe também as versões do Spotify e do Spicetify. Oculte dados pessoais das capturas.

O convite para o Discord da comunidade será publicado aqui.
<!-- Inserir o convite oficial quando o servidor estiver disponível. -->

## Desenvolvimento

Use Windows x64, Node.js 24 ou 26, Git, CMake e as ferramentas de C++ do Visual Studio. A primeira compilação prepara o whisper.cpp e verifica o modelo de voz.

```powershell
npm ci
npm run brand
npm test
npm run test:ui
npm start
```

- `npm run portable` gera a pasta `dist/win-unpacked`.
- `npm run build` gera o instalador NSIS, o mapa de blocos e o manifesto em `dist/`.
- [Código do kit](src/integrations) · [Identidade visual](src/brand) · [Validação antes de distribuir](TESTING.md)

## Novidades da versão 1.6.0

Redesenho monocromático das Preferências, transições mais contínuas no Dock e no Iniciar, recuperação aprimorada dos overlays, widget de atalhos no desktop e biblioteca ampliada para 238 aplicativos. Consulte o [histórico completo](CHANGELOG.md) e as [limitações de validação](TESTING.md).

## Licença

O código do Glasswave está sob a [licença MIT](LICENSE). As dependências, marcas e símbolos de terceiros têm condições próprias. Os temas incluem desenhos do projeto e símbolos adaptados de [Simple Icons](https://github.com/simple-icons/simple-icons/tree/11.15.0). Consulte as [fontes por marca](src/icons/SOURCES.txt) e o [aviso de uso](src/icons/SIMPLE-ICONS-DISCLAIMER.md).
