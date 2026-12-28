const $ = (id) => document.getElementById(id),
  api = window.assistant,
  send = api.send;
const main = document.querySelector("main"),
  form = document.querySelector("form"),
  input = document.querySelector("input");
const spring = new Spring(0, Spring.response.assistant);
let raf,
  last = 0,
  reduced = false,
  recording,
  seq = 0,
  state = {},
  draft = "";
for (let i = 0; i < 28; i++) $("bars").append(document.createElement("i"));
new ResizeObserver(() => send("size", main.offsetHeight)).observe(main);
function drop(to) {
  spring.target = to;
  if (reduced || matchMedia("(prefers-reduced-motion:reduce)").matches) {
    spring.value = to;
    spring.velocity = 0;
  }
  cancelAnimationFrame(raf);
  last = performance.now();
  function paint(now) {
    const p = spring.step(Math.min(0.05, (now - last) / 1000));
    last = now;
    main.style.opacity = Math.min(1, p * 2);
    main.style.transform =
      "translateY(" + (p - 1) * 44 + "px) scale(" + (0.84 + 0.16 * p) + ")";
    if (spring.moving) raf = requestAnimationFrame(paint);
  }
  paint(last);
}
function view(kind, message = "") {
  main.className = kind;
  form.hidden = !["input", "answer"].includes(kind);
  $("meter").hidden = kind !== "voice";
  $("choices").hidden = kind !== "choose";
  $("choices").replaceChildren();
  $("confirm").hidden = kind !== "confirm";
  $("message").textContent = message;
  $("settings").hidden = $("close").hidden = ["notice", "done"].includes(kind);
  $("title").textContent = "Glasswave";
  $("state").textContent =
    kind === "voice"
      ? state.transcriber === "local"
        ? "Whisper · Português"
        : "OpenAI · Português"
      : {
          local: "Local",
          codex: "ChatGPT",
          openai: "OpenAI",
          xai: "Grok",
          openrouter: "OpenRouter",
        }[state.provider] || "";
}
function stop(submit = false) {
  seq++;
  const r = recording;
  recording = null;
  if (!r) return;
  clearTimeout(r.deadline);
  r.node.port.close();
  r.node.disconnect();
  r.source.disconnect();
  r.stream.getTracks().forEach((t) => t.stop());
  r.ctx.close();
  if (!submit) return;
  if (!r.voice) {
    view("input", "Não ouvi sua voz. Tente novamente.");
    return;
  }
  const pcm = new Int16Array(r.frames.length * 1024);
  r.frames.forEach((chunk, i) => pcm.set(chunk, i * 1024));
  view("work", "Transcrevendo…");
  send("audio", pcm.buffer);
}
async function listen() {
  stop();
  speechSynthesis.cancel();
  const id = seq;
  view("voice");
  send("warm");
  let stream, ctx;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        noiseSuppression: true,
        echoCancellation: true,
        autoGainControl: true,
      },
    });
    if (seq !== id) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    ctx = new AudioContext({ sampleRate: 16000 });
    await ctx.audioWorklet.addModule("microphone.js");
    if (seq !== id) {
      stream.getTracks().forEach((t) => t.stop());
      ctx.close();
      return;
    }
    const source = ctx.createMediaStreamSource(stream),
      node = new AudioWorkletNode(ctx, "glasswave-mic", {
        channelCount: 1,
        channelCountMode: "explicit",
      });
    const r = (recording = {
      stream,
      ctx,
      node,
      source,
      voice: 0,
      frames: [],
      deadline: setTimeout(() => stop(true), 30000),
    });
    node.port.onmessage = ({ data: { pcm, volume } }) => {
      if (r !== recording) return;
      r.frames.push(pcm);
      const index = r.frames.length;
      if (volume > 0.012) r.voice = index;
      if (!reduced) {
        const bars = $("bars");
        bars.append(bars.firstChild);
        bars.lastChild.style.transform =
          "scaleY(" + Math.min(1, 0.12 + volume * 7) + ")";
      }
      if (
        index >= 450 ||
        (r.voice && index - r.voice >= 17) ||
        (!r.voice && index > 128)
      )
        stop(true);
    };
    source.connect(node);
    node.connect(ctx.destination);
    await ctx.resume();
  } catch {
    stream?.getTracks().forEach((t) => t.stop());
    if (ctx && ctx.state !== "closed" && !recording) ctx.close();
    if (id !== seq) return;
    stop();
    view(
      "input",
      "Microfone indisponível. Confira a permissão no Windows ou use o teclado.",
    );
  }
}
$("cancel").onclick = () => send("edit");
$("close").onclick = () => {
  stop();
  send("close");
};
$("settings").onclick = () => {
  stop();
  send("settings");
};
$("yes").onclick = () => {
  view("work", "Executando…");
  send("yes");
};
$("mic").onclick = listen;
$("finish").onclick = () => stop(true);
input.oninput = () => send("typing");
form.onsubmit = (e) => {
  e.preventDefault();
  if (!input.value.trim()) return;
  speechSynthesis.cancel();
  draft = input.value;
  send("text", draft);
  input.value = "";
  view("work", "Interpretando…");
};
document.onkeydown = (e) => {
  if (e.key === "Escape") $("close").click();
};
api.listen((d) => {
  if (d.phase === "focus" && !form.hidden) input.focus();
  if (d.phase === "edit") {
    view("input");
    input.value = draft;
    input.focus();
    input.select();
  }
  if (d.phase === "choose") {
    view("choose", d.message);
    d.names.forEach((name, i) => {
      const button = document.createElement("button");
      button.textContent = name;
      button.onclick = () => send("choose", i);
      $("choices").append(button);
    });
    form.hidden = false;
    input.focus();
  }
  if (d.phase === "close") {
    draft = "";
    stop();
    input.value = "";
    speechSynthesis.cancel();
    drop(0);
  }
  if (["notice", "open"].includes(d.phase)) {
    stop();
    reduced = d.motion;
    state = d;
    input.value = "";
    drop(1);
    if (d.phase === "notice") {
      view("notice", d.body);
      $("title").textContent = d.title;
      $("state").textContent = "agora";
      return;
    }
    if (d.kind === "voice") listen();
    else {
      view("input");
      input.focus();
    }
  } else if (d.phase === "toggleVoice") {
    if (recording) stop(true);
    else if (!form.hidden) listen();
  } else if (d.phase === "transcript") draft = d.text;
  else if (["confirm", "work", "answer", "done"].includes(d.phase)) {
    if (d.draft) draft = d.draft;
    view(d.phase, d.message);
    if (d.phase === "answer") {
      input.value = d.error ? draft : "";
      input.focus();
      input.select();
    }
    if (d.read) {
      const voice = new SpeechSynthesisUtterance(d.message);
      voice.lang = "pt-BR";
      voice.voice =
        speechSynthesis
          .getVoices()
          .find((v) => v.localService && v.lang.startsWith("pt")) || null;
      if (voice.voice) speechSynthesis.speak(voice);
    }
  }
});
