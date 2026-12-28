// Descriptors are the single source of truth for both the form and input validation.
const groups = [
  [
    "Dock",
    [
      [
        "nativeBar",
        "Manter a barra do Windows",
        "Desativa o Dock e mantém as janelas acima da barra nativa.",
        false,
      ],
      [
        "hide",
        "Visibilidade do Dock",
        "No modo fixo, as janelas maximizadas param acima do Dock.",
        "smart",
        {
          smart: "Ocultar se cobrir uma janela",
          edge: "Só na borda",
          always: "Fixo, reservar espaço",
        },
      ],
      ["height", "Altura", "Tamanho do vidro e dos ícones.", 58, 48, 72, "px"],
      [
        "gap",
        "Distância da borda",
        "Espaço até a base da tela.",
        8,
        0,
        26,
        "px",
      ],
      ["spacing", "Espaçamento", "Distância entre os ícones.", 12, 4, 26, "px"],
      ["zoom", "Ampliação", "Aumento do ícone sob o ponteiro.", 72, 0, 95, "%"],
      ["hints", "Nomes dos apps", "Exibir o nome ao passar o mouse.", true],
      ["dots", "Indicadores", "Marcar apps em execução.", true],
      [
        "pinned",
        "Atalhos fixados",
        "Incluir os atalhos da barra do Windows.",
        true,
      ],
      [
        "edge",
        "Área de ativação",
        "Sensibilidade da borda inferior.",
        2,
        1,
        10,
        "px",
      ],
      [
        "delay",
        "Tempo para recolher",
        "Espera depois que o ponteiro sai.",
        120,
        0,
        800,
        "ms",
      ],
    ],
  ],
  [
    "Aparência",
    [
      [
        "palette",
        "Cor do vidro",
        "Ajuste automático ou cor personalizada.",
        "wall",
        {
          wall: "Papel de parede",
          album: "Capa do álbum",
          manual: "Personalizada",
          neutral: "Grafite",
        },
      ],
      [
        "engine",
        "Wallpaper Engine",
        "Usar as cores da prévia da cena ativa em Papel de parede.",
        true,
      ],
      [
        "accent",
        "Cor personalizada",
        "Ative Personalizada no seletor acima.",
        "#6286dc",
        "color",
      ],
      [
        "density",
        "Opacidade do vidro",
        "Intensidade do material no Dock.",
        77,
        38,
        100,
        "%",
      ],
      ["radius", "Curvatura", "Arredondamento dos cantos.", 14, 8, 36, "px"],
      [
        "motion",
        "Reduzir movimento",
        "Respeita também o ajuste do Windows.",
        false,
      ],
      ["speed", "Velocidade", "Resposta das animações.", 100, 60, 180, "%"],
      [
        "hoverMusic",
        "Abrir player ao passar o mouse",
        "O clique no travessão continua abrindo os controles.",
        true,
      ],
      [
        "linger",
        "Fechamento do card",
        "Intervalo após tirar o mouse.",
        110,
        0,
        1000,
        "ms",
      ],
    ],
  ],
  [
    "Música",
    [
      [
        "source",
        "Fonte de mídia",
        "Automático prioriza quem está tocando.",
        "auto",
        "sources",
      ],
      ["art", "Capa no Dock", "Clique na capa para abrir o mini player.", true],
      [
        "device",
        "Ícone da saída",
        "Identificar o dispositivo de áudio padrão.",
        true,
      ],
      [
        "flip",
        "Inverter troca de páginas",
        "Inverte a direção de rolagem no card superior.",
        false,
      ],
      [
        "jump",
        "Avanço e retrocesso",
        "Use os botões no mini player.",
        10,
        5,
        45,
        "s",
      ],
      ["wheel", "Volume pela capa", "Gire a roda sobre a capa do Dock.", true],
      [
        "middle",
        "Clique do meio",
        "Pausar ou retomar ao clicar com a roda na capa.",
        true,
      ],
      [
        "step",
        "Passo de volume",
        "Ajuste por movimento da roda.",
        3,
        1,
        10,
        "%",
      ],
      [
        "remain",
        "Tempo restante",
        "Desative para exibir a duração total.",
        true,
      ],
      ["slide", "Deslizar capas", "Animar a troca de faixas.", true],
    ],
  ],
  [
    "Tela e foco",
    [
      [
        "warm",
        "Intensidade do filtro",
        "Tonalidade quente na tela principal.",
        14,
        4,
        40,
        "%",
      ],
      [
        "schedule",
        "Filtro automático",
        "Liga e desliga o filtro quente nos horários abaixo.",
        false,
      ],
      [
        "from",
        "Início do filtro",
        "Hora local, no formato de 24 horas.",
        20,
        0,
        23,
        "h",
      ],
      [
        "until",
        "Fim do filtro",
        "Use horas diferentes para ativar o período.",
        7,
        0,
        23,
        "h",
      ],
      [
        "limit",
        "Escurecimento máximo",
        "Limite do filtro de brilho por software.",
        78,
        30,
        90,
        "%",
      ],
      [
        "focus",
        "Sessão de foco",
        "Duração da próxima sessão.",
        25,
        1,
        120,
        "min",
      ],
      [
        "notify",
        "Aviso de conclusão",
        "Notificar quando a sessão terminar.",
        true,
      ],
      [
        "sleep",
        "Pausa programada",
        "Tempo até pausar o áudio ao iniciar o timer.",
        30,
        1,
        120,
        "min",
      ],
    ],
  ],
  [
    "Sistema",
    [
      [
        "replaceStart",
        "Tecla Windows",
        "Com o Dock ativo, Win abre o Iniciar e Win + S abre a busca. Ctrl + Esc continua nativo.",
        true,
      ],
      [
        "spotlight",
        "Spotlight",
        "Alt + Espaço abre a busca do Glasswave.",
        true,
      ],
      [
        "login",
        "Iniciar com o Windows",
        "Iniciar em segundo plano após o login.",
        false,
      ],
      [
        "keys",
        "Atalhos de mídia",
        "Ctrl + Alt + Shift com ←, → ou Espaço.",
        false,
      ],
      [
        "copy",
        "Atalho para copiar a música",
        "Ctrl + Alt + Shift + C copia a faixa e o artista.",
        true,
      ],
      [
        "panel",
        "Abrir preferências ao iniciar",
        "Somente no início manual.",
        false,
      ],
    ],
  ],
  [
    "Ícones",
    [
      [
        "iconTheme",
        "Ícones do Dock",
        "Use o estilo original do Windows ou um dos dois temas.",
        "dark",
        { dark: "Dark", white: "White", native: "Originais" },
      ],
    ],
  ],
  [
    "Atualizações",
    [
      [
        "autoCheck",
        "Buscar automaticamente",
        "Verificar o GitHub ao abrir e a cada seis horas.",
        true,
      ],
    ],
  ],
  [
    "Widgets",
    [
      [
        "clockStyle",
        "Relógio",
        "Estilo do relógio na página Hoje.",
        "analog",
        { analog: "Ponteiros", digital: "Digital", off: "Ocultar" },
      ],
      ["clockSeconds", "Segundos", "Atualizar o relógio a cada segundo.", true],
      ["calendarWidget", "Calendário", "Semana atual e dia em destaque.", true],
      ["statusWidget", "Computador", "Memória em uso e tempo ligado.", true],
      [
        "musicWidget",
        "Tocando agora",
        "Capa, música e controle de reprodução.",
        true,
      ],

      [
        "widgets",
        "Atalhos de aplicativos",
        "Personalize os atalhos da Ilha pelo ID do aplicativo.",
        [],
      ],
    ],
  ],
  [
    "Ilha e avisos",
    [
      [
        "islandMode",
        "Quando recolhida",
        "Passe o mouse no traço ou clique na pílula.",
        "line",
        { line: "Travessão", pill: "Pílula flutuante" },
      ],
      [
        "pillAutoHide",
        "Recolher a pílula nos aplicativos",
        "Com outra janela ativa, passe o mouse no travessão para revelar os atalhos.",
        true,
      ],
      [
        "banners",
        "Avisos do Glasswave",
        "Usar o cartão no topo para foco e atualizações.",
        true,
      ],
      [
        "mirror",
        "Notificações do Windows",
        "Mostrar novas notificações de outros apps na Ilha. Requer permissão do Windows.",
        false,
      ],
      [
        "quietBanners",
        "Ocultar faixas duplicadas",
        "Com o espelhamento ativo, tenta ocultar as faixas de apps registrados enquanto o Glasswave está aberto.",
        false,
      ],
      [
        "privateNotice",
        "Ocultar conteúdo",
        "Mostrar apenas o nome do aplicativo.",
        false,
      ],
      [
        "bannerTime",
        "Duração",
        "Tempo antes de recolher o aviso.",
        5,
        2,
        12,
        "s",
      ],
    ],
  ],
  [
    "Assistente",
    [
      [
        "provider",
        "Conexão",
        "Comandos diretos funcionam localmente.",
        "local",
        {
          local: "Somente local",
          codex: "ChatGPT · Codex",
          openai: "OpenAI API",
          xai: "Grok · xAI",
          openrouter: "OpenRouter",
        },
      ],
      [
        "protocol",
        "Formato da API",
        "Escolha um formato aceito pelo modelo.",
        "responses",
        { responses: "Responses", chat: "Chat Completions" },
      ],
      [
        "transcriber",
        "Reconhecimento de voz",
        "Áudio local em português ou transcrição pela API OpenAI.",
        "local",
        { local: "Whisper Small · local", openai: "OpenAI API" },
      ],
      [
        "readAloud",
        "Ler respostas",
        "Usa a voz em português instalada no Windows.",
        false,
      ],
      [
        "aiKeys",
        "Atalhos do assistente",
        "Ctrl + Alt + Espaço para falar e Ctrl + Alt + G para escrever.",
        true,
      ],
      [
        "pointer",
        "Ponteiro de vidro",
        "Animar a trajetória e destacar o clique.",
        true,
      ],
      [
        "autoLaunch",
        "Abrir apps sem confirmar",
        "Somente comandos diretos com correspondência exata de nome.",
        false,
      ],
    ],
  ],
  [
    "Spotify e Discord",
    [
      [
        "richPresence",
        "Rich Presence",
        "Exibir música, artista, capa e duração no seu perfil do Discord.",
        false,
      ],
      [
        "appleArtwork",
        "Buscar capas na Apple Music",
        "Se faltar a capa do Spotify, consultar o catálogo da Apple com o título e o artista da faixa.",
        false,
      ],
      [
        "sharePlaylist",
        "Mostrar a playlist",
        "Incluir o nome da playlist, mesmo se ela for privada.",
        false,
      ],
      [
        "presenceColor",
        "Cor do perfil",
        "A mesma cor no selo do Discord e nos controles do Spotify.",
        "mint",
        {
          mint: "Menta",
          ice: "Gelo",
          pearl: "Pérola",
          rose: "Rosa",
          amber: "Âmbar",
          lilac: "Lilás",
        },
      ],
    ],
  ],
];
groups.push(["Área de trabalho", [
  ["desktopMond", "Relógio Mond", "Dia da semana, hora e data na área de trabalho.", true],
  ["desktopMond24", "Horário de 24 horas", "Formato da hora no relógio Mond.", false],
  ["desktopMondScale", "Escala do Mond", "Também pode ser ajustada com a roda do mouse sobre o relógio.", 100, 50, 200, "%"],
  ["desktopGlass", "Relógio Glass", "Hora em uma superfície de vidro.", false],
  ["desktopAnalog", "Relógio analógico", "Relógio de ponteiros.", false],
  ["desktopCalendar", "Calendário", "Mês atual e dia em destaque.", false],
  ["desktopMusic", "Tocando agora", "Controles do player.", false],
  ["desktopRecycle", "Lixeira Mond", "Quantidade e tamanho dos itens na Lixeira.", false],
  ["desktopSystem", "Sistema", "Memória e tempo ligado.", false],
  ["desktopWeather", "Clima", "Consulta o Open-Meteo para a cidade escolhida.", false],
  ["desktopApps", "Atalhos de aplicativos", "Exibe na área de trabalho os atalhos configurados em Widgets.", false],
  ["desktopCity", "Cidade", "Cidade usada para consultar o clima.", "São Paulo", "text"],
  ["desktopColor", "Cor dos widgets", "Cor do texto e dos detalhes.", "auto", {auto: "Automática", white: "Branco", dark: "Escuro", accent: "Cor do Glasswave"}],
  ["desktopLocale", "Idioma dos widgets", "Idioma dos dias e das datas.", "pt-BR", {"pt-BR": "Português", "en-US": "English"}],
  ["desktopScale", "Tamanho dos widgets", "Escala dos relógios e demais widgets.", 100, 75, 150, "%"],
  ["desktopFont", "Fonte", "Fonte usada nos widgets.", "light", {light: "Segoe UI Light", normal: "Segoe UI", mono: "Consolas"}],
  ["desktopLocked", "Bloquear posições", "Impede arrastar os widgets.", false],
]]);
const fields = groups.flatMap((g) => g[1]);
const defaults = Object.fromEntries(
  fields.map(([key, , , value]) => [key, value]),
);
function validate(input) {
  const out = { ...defaults };
  for (const [k, , , d, opts, max] of fields) {
    const v = input?.[k];
    if (opts === "text") {
      if (typeof v === "string" && v.trim() && v.length <= 100 && !/[\r\n\0]/.test(v)) out[k] = v.trim();
      continue;
    }
    if (k === "widgets") {
      const ids = new Set();
      if (Array.isArray(v))
        out.widgets = v
          .filter((w) => {
            if (
              !w ||
              typeof w.id !== "string" ||
              !w.id.trim() ||
              w.id.length > 320 ||
              /[\r\n\0]/.test(w.id) ||
              ids.has(w.id)
            )
              return false;
            ids.add(w.id);
            return true;
          })
          .slice(0, 6)
          .map((w) => ({
            id: w.id,
            label:
              typeof w.label === "string" ? w.label.trim().slice(0, 32) : "",
            action: ["launch", "audio"].includes(w.action) ? w.action : "focus",
          }));
      continue;
    }
    if (typeof v !== typeof d) continue;
    if (typeof d === "number") {
      if (Number.isFinite(v))
        out[k] = Math.round(Math.min(max, Math.max(opts, v)));
      continue;
    }
    if (
      typeof d === "boolean" ||
      (opts === "sources" && v.length < 300 && !/[\r\n]/.test(v)) ||
      (opts === "color" && /^#[a-f0-9]{6}$/i.test(v)) ||
      (typeof opts === "object" && Object.hasOwn(opts, v))
    )
      out[k] = v;
  }
  // Preserve the taskbar choice made in profiles using the earlier Dock switch.
  if (typeof input?.nativeBar !== "boolean" && typeof input?.dock === "boolean")
    out.nativeBar = !input.dock;
  return out;
}
function inPeriod(hour, from, until) {
  return from < until
    ? hour >= from && hour < until
    : from !== until && (hour >= from || hour < until);
}
module.exports = { groups, defaults, validate, inPeriod };
