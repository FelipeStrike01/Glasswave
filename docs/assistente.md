# Glasswave 1.3 · Beta 3

Feche a versão anterior pelo menu de contexto do player antes de abrir a prévia. Para usar a pasta portátil, abra `Glasswave.exe` e mantenha a pasta de recursos ao lado do executável. Ctrl + Alt + Shift + G abre as preferências.

## Busca no Spotify

- Peça “Abrir o Spotify e tocar Tempo Perdido” ou “Pesquise Tempo Perdido da Legião Urbana no Spotify”.
- Também é possível pedir “Tocar Tempo Perdido da Legião Urbana” e responder “Spotify” à pergunta sobre a plataforma, sem fechar a pílula.
- Confira o pedido antes de autorizar. O assistente abre ou restaura o Spotify para Windows, clica na busca e substitui o texto anterior. Você inicia a reprodução pelo resultado escolhido.
- Se o Spotify perder o foco ou a busca estiver oculta, o assistente interrompe a ação. Mostre o campo de busca e diga “tente novamente”.

## Mudanças da beta 2

- Em **Ilha e avisos**, a opção **Recolher a pílula nos aplicativos** mostra um travessão com outra janela ativa. Aproxime o ponteiro do centro da borda superior para revelar os atalhos. Desative a opção para manter a pílula visível.
- A janela de preferências aparece no Dock. O estado do espelhamento indica se o serviço do Windows respondeu. **Testar aviso local** só verifica a aparência do cartão.
- O editor fica aberto até você fechar ou concluir uma ação. **Editar** recupera o pedido antes da confirmação. Avisos não substituem o texto em andamento.
- O assistente procura nomes localmente em AppsFolder, App Paths, locais conhecidos e manifestos instalados nas bibliotecas da Steam. Nomes ambíguos mostram uma lista. Executáveis adicionais e jogos exigem confirmação.
- Diga “tente novamente” para repetir o último pedido. O assistente guarda na memória o último pedido e até três trocas de conversa por provedor. As trocas anteriores são incluídas nas próximas perguntas ao mesmo modelo. O contexto é descartado após cinco minutos de inatividade, ao trocar de provedor, bloquear a sessão ou sair. Pedidos diretos interpretados localmente não são anexados ao modelo.

## Ilha e widgets

Em **Ilha e avisos**, escolha o travessão ou a pílula. No travessão, passe o mouse para abrir a música ou clique para ir aos controles. Na pílula, clique no relógio para ver a página Hoje. Em **Widgets**, selecione os cartões, o formato do relógio e os atalhos de aplicativos.

O espelhamento de notificações vem desativado. Quando ligado, o Glasswave consulta o serviço do Windows e exibe novos avisos enquanto a sessão está desbloqueada. Ele não envia esse conteúdo à IA. Ative **Ocultar conteúdo** para mostrar apenas o aplicativo. O Windows pode negar ou revogar a permissão.

A opção **Ocultar faixas duplicadas** tenta desativar temporariamente a faixa dos aplicativos cadastrados no perfil do usuário, mantendo a Central de Notificações. Alguns aplicativos exibem avisos próprios. A opção usa o valor ShowBanner de cada aplicativo e o auxiliar restaura os valores ao fechar normalmente ou perder contato com o Glasswave. Uma interrupção abrupta de todo o sistema pode exigir reativar as faixas manualmente nas configurações do Windows.

## Assistente

| Ação | Atalho ou exemplo |
|---|---|
| Falar e concluir a fala | Ctrl + Alt + Espaço ou botão de microfone |
| Escrever um pedido | Ctrl + Alt + G |
| Cancelar | Esc ou × |
| Abrir um aplicativo | “Abra o Spotify” |
| Iniciar jogo instalado | “Abrir Steam e iniciar Counter-Strike 2” ou “Abra CS2” |
| Clicar na busca e digitar | “Pesquise Tempo Perdido no Spotify” com a busca visível |
| Clicar em um controle | “Clique em Salvar” |
| Clicar onde estava o mouse ao acionar o atalho | “Clique aqui” |
| Clicar em coordenadas físicas da tela | “Clique em 420, 320” |
| Escrever no campo selecionado | “Digite Olá, mundo!” |

Ative a janela de destino antes de chamar o assistente. Para digitar, posicione primeiro o cursor em um campo de edição. A prévia executa uma ação por vez (a busca combina clique e texto, sem Enter) e mostra o destino para confirmação. A opção de abertura automática é restrita a um pedido direto e um único nome exato. Revise sempre a transcrição. A digitação aceita uma linha de até 800 caracteres e não pressiona Enter. A busca pelo nome usa controles acessíveis do Windows. Jogos, aplicativos elevados e interfaces sem rótulos podem recusar a operação. Mover o mouse durante a trajetória cancela o clique.

## Conexões e dados

Os comandos diretos e o reconhecimento em português funcionam localmente por padrão. O microfone é aberto ao pedir a gravação e fechado ao terminar, cancelar ou atingir o limite de 30 segundos. A leitura opcional das respostas usa uma voz local em português disponível no sistema.

- **ChatGPT · Codex** usa o [CLI oficial da OpenAI](https://github.com/openai/codex) com login no ChatGPT. Verifique o login na tela Assistente. O Glasswave solicita uma resposta em uma sessão temporária com acesso somente para leitura e sem ferramentas de shell. Os pedidos consomem a cota do Codex.
- **OpenAI API**, **Grok · xAI** e **OpenRouter** usam chaves próprias. Escolha o modelo e o protocolo Responses ou Chat Completions de acordo com o suporte do provedor. Use **Salvar** para guardar ou **Excluir** para remover a conexão. As chaves ficam no arquivo local connections.dat, protegido pelo armazenamento seguro do Electron, fora dos perfis exportados.
- A transcrição pela API OpenAI é opcional e envia o áudio gravado à OpenAI. A conta do ChatGPT não fornece a chave da API. Quando um conector de texto é selecionado, pedidos que o interpretador local não reconhece são enviados ao provedor. Não inclua senhas ou dados sensíveis. O Glasswave não anexa capturas de tela ou listas de aplicativos.

## Compilação

Execute `npm ci`, `npm test`, `npm run test:ui` e `npm run portable` no Windows x64. O script `npm run voice` integra o [whisper.cpp](https://github.com/ggml-org/whisper.cpp) e baixa o modelo [Whisper Small multilíngue](https://huggingface.co/ggerganov/whisper.cpp). Os arquivos de compilação e de inicialização do servidor local foram adaptados do [Opensky](https://github.com/saadkamal/opensky). Consulte as licenças MIT do [Opensky](../src/assistant/LICENSE-Opensky) e do [Whisper](../src/assistant/LICENSE-Whisper).
