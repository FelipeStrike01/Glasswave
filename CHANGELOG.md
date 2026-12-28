# Histórico de versões

## 1.6.0 — 2026-12-28

- Redesenho monocromático das Preferências, com navegação mais clara, foco de teclado visível e grupos de ajustes mais discretos.
- Busca de aplicativos aprimorada, anúncios de seleção por teclado e estados de falha recuperáveis na galeria.
- Transições reversíveis do Dock e dos painéis do Iniciar, com alinhamento de geometria, proteção contra confirmações de animação atrasadas e redução de movimento respeitada.
- Recuperação da pílula e dos overlays revisada para distinguir minimização passiva do Windows de ocultação intencional, com reavaliação após retomada e mudanças de monitor.
- Widgets de desktop posicionáveis em monitores adicionais e widget de atalhos configurados, com ordem, rótulos e ações preservados.
- Biblioteca de ícones ampliada para 238 aplicativos em temas Dark e White, usando fallback para ícones do sistema quando não há correspondência segura.
- Correções de layout da Ilha em áreas de trabalho baixas, do estado de junção do Dock e da anexação dos widgets à camada do desktop.
- Validação automatizada: 64 testes e smoke test dos renderizadores Electron.

**Validação manual pendente:** Windows+D, fullscreen, retomada real, Explorer reiniciado, múltiplos monitores/DPI misto e comparação visual final em Windows 10/11. Não houve medições de CPU/GPU ou frame pacing.
