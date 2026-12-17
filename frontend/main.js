// Radio
const songData = [
  { filename: "resurrection.mp3", title: "ППК - Воскрешение" },
  { filename: "dont_leave.mp3", title: "Gummy Boy - Don't Leave" },
  { filename: "zagadka1.mp3", title: "PRNRML - Загадка 1" },
  { filename: "zodiak.mp3", title: "Зодиак - Зодиак" },
  { filename: "groza.mp3", title: "Творожное озеро - Гроза" },
  { filename: "phobos.mp3", title: "Dmitriy Ivankov - Phobos" },
  { filename: "vremya.mp3", title: "Наукоград - Время" },
  { filename: "8080.mp3", title: "Priroda - 8080" },
  { filename: "mlechnymi_putyami_v_prekrasnoye_daleko.mp3", title: "NTorchestra - Млечными путями" }
];

const audioBaseUrl = "https://raw.githack.com/HoujenHuang/TERMINAL/main/frontend/static/";
let radioPlayer = new Audio();
radioPlayer.crossOrigin = "anonymous";
let searchPlayer = null;
let currentSongIndex = -1;
let isRadioEnabled = true;
let radioStateLoaded = false;
let radioAudioCtx = null;
let radioAnalyser = null;
let radioSource = null;
let radioFreqData = null;
let radioCorsFailed = false;
let radioVisRafId = null;
let radioVisLevels = [];
let radioVisSmooth = [];
let radioVisCols = [];
let radioVisCharWidth = 0;
let radioVisLastFrame = 0;
let radioVisResizeObserver = null;

function loadRadioSettings() {
  if (radioStateLoaded) return;
  radioStateLoaded = true;
  const savedRadio = getCookie("radioEnabled");
  if (savedRadio !== null && savedRadio !== undefined) {
    isRadioEnabled = Boolean(savedRadio);
  }
}

function updateRadioButtons() {
  const label = radioPlayer.paused ? "PLAY" : "PAUSE";
  const playBtn = document.getElementById("playBtn");
  if (playBtn) playBtn.textContent = label;
  const panelPlayBtn = document.getElementById("panelPlayBtn");
  if (panelPlayBtn) panelPlayBtn.textContent = label;
}

function setupRadioAudioAnalyser() {
  if (radioCorsFailed) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!radioAudioCtx) {
      radioAudioCtx = new AudioCtx();
      radioAnalyser = radioAudioCtx.createAnalyser();
      radioAnalyser.fftSize = 256;
      radioAnalyser.smoothingTimeConstant = 0.85;
      radioSource = radioAudioCtx.createMediaElementSource(radioPlayer);
      radioSource.connect(radioAnalyser);
      radioAnalyser.connect(radioAudioCtx.destination);
      radioFreqData = new Uint8Array(radioAnalyser.frequencyBinCount);
    }
    if (radioAudioCtx.state === "suspended") {
      radioAudioCtx.resume().catch(() => {});
    }
  } catch (e) {}
}

function measureRadioBarCharWidth(el) {
  const probe = document.createElement("div");
  probe.className = "radio-bar-block";
  probe.textContent = "▂";
  probe.style.cssText = "position:absolute;visibility:hidden;pointer-events:none;white-space:pre;";
  el.appendChild(probe);
  const w = probe.getBoundingClientRect().width;
  probe.remove();
  return w > 0 ? w : 10;
}

function updateRadioVisualizerLayout() {
  const visEl = document.getElementById("radioVisualizer");
  if (!visEl) return;
  const width = visEl.clientWidth;
  if (width <= 0) return;

  const charWidth = measureRadioBarCharWidth(visEl);
  const colWidth = Math.ceil(charWidth);
  const minGap = 2;
  const barCount = Math.max(5, Math.floor((width + minGap) / (colWidth + minGap)));

  if (radioVisCols.length === barCount && radioVisCharWidth === colWidth) return;

  radioVisCharWidth = colWidth;
  visEl.innerHTML = "";
  radioVisCols = [];
  radioVisLevels = new Array(barCount).fill(0);
  radioVisSmooth = new Array(barCount).fill(0);

  for (let i = 0; i < barCount; i++) {
    const col = document.createElement("div");
    col.className = "radio-bar-col";
    col.style.width = `${colWidth}px`;
    col.dataset.level = "0";
    const blocks = [];
    for (let r = 0; r < 5; r++) {
      const block = document.createElement("div");
      block.className = "radio-bar-block";
      block.textContent = "▂";
      col.appendChild(block);
      blocks.push(block);
    }
    visEl.appendChild(col);
    radioVisCols.push({ col, blocks });
  }
}

function initRadioVisualizerObserver() {
  const visEl = document.getElementById("radioVisualizer");
  if (!visEl || typeof ResizeObserver === "undefined" || radioVisResizeObserver) return;
  radioVisResizeObserver = new ResizeObserver(() => {
    updateRadioVisualizerLayout();
    if (!radioPlayer.paused) startRadioVisualizer();
  });
  radioVisResizeObserver.observe(visEl);
}

function setRadioVisualizerCol(colEntry, level) {
  const lvlStr = String(level);
  if (colEntry.col.dataset.level === lvlStr) return;
  colEntry.col.dataset.level = lvlStr;
  for (let r = 0; r < 5; r++) {
    colEntry.blocks[r].style.visibility = r < level ? "visible" : "hidden";
  }
}

function renderRadioVisualizer(now = performance.now()) {
  const canRun = typeof shouldRun === "function" ? shouldRun() : true;
  if (!canRun) {
    radioVisRafId = null;
    return;
  }

  const visEl = document.getElementById("radioVisualizer");
  if (!visEl || visEl.clientWidth <= 0) {
    radioVisRafId = null;
    return;
  }

  if (radioVisCols.length === 0) {
    updateRadioVisualizerLayout();
  }

  if (now - radioVisLastFrame < 40) {
    radioVisRafId = requestAnimationFrame(renderRadioVisualizer);
    return;
  }
  radioVisLastFrame = now;

  const barCount = radioVisCols.length;
  const isPlaying = !radioPlayer.paused && !radioPlayer.ended;
  let anyActive = false;

  if (isPlaying && radioAnalyser && radioFreqData) {
    radioAnalyser.getByteFrequencyData(radioFreqData);
    const maxBin = Math.min(72, radioFreqData.length - 1);

    for (let i = 0; i < barCount; i++) {
      const t0 = i / barCount;
      const t1 = (i + 1) / barCount;
      const binStart = Math.floor(Math.pow(t0, 1.35) * maxBin);
      const binEnd = Math.max(binStart, Math.floor(Math.pow(t1, 1.35) * maxBin));
      let sum = 0;
      let count = 0;
      for (let b = binStart; b <= binEnd && b < radioFreqData.length; b++) {
        sum += radioFreqData[b];
        count++;
      }
      const avg = count > 0 ? sum / count : 0;
      const boost = 1 + (i / barCount) * 0.45;
      const scaled = Math.min(255, avg * boost);
      const targetFloat = scaled < 18 ? 0 : Math.min(5, ((scaled - 18) / 200) * 5);

      const currentSmooth = radioVisSmooth[i] || 0;
      const rate = targetFloat > currentSmooth ? 0.45 : 0.22;
      const nextSmooth = currentSmooth + (targetFloat - currentSmooth) * rate;
      radioVisSmooth[i] = nextSmooth;

      const prevLevel = radioVisLevels[i] || 0;
      let nextLevel = Math.round(nextSmooth);
      if (Math.abs(nextSmooth - prevLevel) < 0.35) {
        nextLevel = prevLevel;
      }
      if (nextSmooth < 0.15) nextLevel = 0;

      radioVisLevels[i] = nextLevel;
      if (nextLevel > 0) anyActive = true;
      setRadioVisualizerCol(radioVisCols[i], nextLevel);
    }
    radioVisRafId = requestAnimationFrame(renderRadioVisualizer);
    return;
  }

  for (let i = 0; i < barCount; i++) {
    if ((radioVisSmooth[i] || 0) > 0) {
      radioVisSmooth[i] = Math.max(0, radioVisSmooth[i] - 0.35);
      const nextLevel = radioVisSmooth[i] < 0.15 ? 0 : Math.round(radioVisSmooth[i]);
      radioVisLevels[i] = nextLevel;
      if (nextLevel > 0 || radioVisSmooth[i] > 0) anyActive = true;
    } else {
      radioVisLevels[i] = 0;
    }
    setRadioVisualizerCol(radioVisCols[i], radioVisLevels[i]);
  }

  if (isPlaying || anyActive) {
    radioVisRafId = requestAnimationFrame(renderRadioVisualizer);
  } else {
    radioVisRafId = null;
  }
}

function startRadioVisualizer() {
  const canRun = typeof shouldRun === "function" ? shouldRun() : true;
  if (!canRun || radioVisRafId) return;
  updateRadioVisualizerLayout();
  radioVisLastFrame = 0;
  radioVisRafId = requestAnimationFrame(renderRadioVisualizer);
}

function stopRadioVisualizer() {
  if (radioVisRafId) {
    cancelAnimationFrame(radioVisRafId);
    radioVisRafId = null;
  }
  for (let i = 0; i < radioVisCols.length; i++) {
    radioVisSmooth[i] = 0;
    radioVisLevels[i] = 0;
    setRadioVisualizerCol(radioVisCols[i], 0);
  }
}

function getRandomSong() {
  return songData[Math.floor(Math.random() * songData.length)];
}

function playNewRadioSong(shouldPlay = isRadioEnabled) {
  let song = getRandomSong();
  let attempts = 0;
  while (songData.length > 1 && radioPlayer.src === audioBaseUrl + song.filename && attempts < 5) {
    song = getRandomSong();
    attempts++;
  }
  radioPlayer.src = audioBaseUrl + song.filename;
  updateTitleDisplay(song.title);
  if (shouldPlay) {
    setupRadioAudioAnalyser();
    radioPlayer.play().catch(() => {});
  }
  updateRadioButtons();
}

function nextRadioSong() {
  isRadioEnabled = true;
  setCookie("radioEnabled", true, 30);
  if (searchPlayer && typeof searchPlayer.getPlayerState === "function" && searchPlayer.getPlayerState() === YT.PlayerState.PLAYING) {
    searchPlayer.pauseVideo();
  }
  playNewRadioSong(true);
}

radioPlayer.addEventListener("ended", () => {
  if (isRadioEnabled) playNewRadioSong(true);
});
radioPlayer.addEventListener("play", () => {
  updateRadioButtons();
  startRadioVisualizer();
});
radioPlayer.addEventListener("playing", () => {
  updateRadioButtons();
  startRadioVisualizer();
});
radioPlayer.addEventListener("pause", () => {
  updateRadioButtons();
  startRadioVisualizer();
});
radioPlayer.addEventListener("error", () => {
  if (!radioCorsFailed && !radioSource && radioPlayer.crossOrigin) {
    radioCorsFailed = true;
    radioPlayer.crossOrigin = null;
    const currentSrc = radioPlayer.src;
    if (currentSrc) {
      radioPlayer.src = currentSrc;
      if (isRadioEnabled) radioPlayer.play().catch(() => {});
    }
  }
});

document.addEventListener("DOMContentLoaded", () => {
  loadRadioSettings();
  updateRadioButtons();
  initRadioVisualizerObserver();
});

var start = false;

function handleStartupInput(event) {
  if (start) return;

  if (event && event.key) {
    const ignoredKeys = ["Alt", "Tab", "Meta", "Control", "Shift", "Escape", "CapsLock"];
    if (ignoredKeys.includes(event.key) || event.altKey || event.metaKey || event.ctrlKey) {
      return;
    }
  }

  if (document.hidden) return;

  start = true;
  window.removeEventListener("keydown", handleStartupInput);

  loadRadioSettings();
  radioPlayer.volume = 0.5;
  playNewRadioSong(isRadioEnabled);

  load("[ OK ] DOM fully loaded");
  document.body.classList.add("flicker");

  setInterval(() => {
    if (typeof shouldRun === "function" && shouldRun() && typeof displayTime === "function") displayTime();
  }, 1000);

  setInterval(() => {
    if (typeof shouldRun === "function" && shouldRun() && typeof updateTimer === "function") updateTimer();
  }, 1000);

  bootSystem();
}

window.addEventListener("keydown", handleStartupInput);

function goFullscreen() {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen();
  } else {
    document.exitFullscreen();
  }
}

// Tab toggle
const sideLeft = document.getElementById("leftTerminal");
const sideRight = document.getElementById("rightTerminal");
const btnLeft = document.getElementById("sideBtnLeft");
const btnRight = document.getElementById("sideBtnRight");

function updateProxyConsoleOrientation() {
  const workspace = document.getElementById("proxy-workspace");
  if (!workspace) return;
  const sideOpen = typeof isActive !== "undefined" ? isActive : true;
  if (sideOpen) {
    workspace.classList.remove("layout-horizontal");
    workspace.classList.add("layout-vertical");
  } else {
    workspace.classList.remove("layout-vertical");
    workspace.classList.add("layout-horizontal");
  }
}

function closeSide() {
  sideLeft.style.width = "0";
  sideRight.style.width = "0";
  btnLeft.style.opacity = "1";
  btnRight.style.opacity = "1";
  if (typeof isActive !== "undefined") isActive = false;
  updateProxyConsoleOrientation();
}

function openSide() {
  sideLeft.style.width = "50%";
  sideRight.style.width = "50%";
  btnLeft.style.opacity = "0";
  btnRight.style.opacity = "0";
  if (typeof isActive !== "undefined") isActive = true;
  updateProxyConsoleOrientation();
}

// Themes
const rInput = document.getElementById("r");
const gInput = document.getElementById("g");
const bInput = document.getElementById("b");
const rootColor = document.documentElement;

let pointTemplate;
let colorConfig = { theme: "" };
let isIpCensored = false;

function setCookie(name, value, days = 7) {
  try {
    const d = new Date();
    d.setTime(d.getTime() + (days * 24 * 60 * 60 * 1000));
    const expires = `expires=${d.toUTCString()};`;
    const valStr = encodeURIComponent(JSON.stringify(value));
    document.cookie = `${name}=${valStr};${expires}path=/;SameSite=Lax`;
  } catch (e) {}
}

function getCookie(name) {
  try {
    const nameEQ = name + "=";
    const ca = document.cookie.split(';');
    for (let i = 0; i < ca.length; i++) {
      let c = ca[i].trim();
      if (c.indexOf(nameEQ) === 0) {
        const raw = c.substring(nameEQ.length);
        try {
          return JSON.parse(decodeURIComponent(raw));
        } catch (e) {
          try {
            return JSON.parse(raw);
          } catch (_) {
            return raw;
          }
        }
      }
    }
  } catch (e) {}
  return null;
}

function censorIp(ipStr) {
  if (!ipStr || typeof ipStr !== "string") return ipStr;
  return ipStr.replace(/\b(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\b/g, (m, o1, o2, o3, o4) => {
    return `${o1}.${"█".repeat(o2.length)}.${"█".repeat(o3.length)}.${"█".repeat(o4.length)}`;
  });
}

function updateIpDisplays() {
  const ipEl = document.getElementById("ip");
  if (ipEl) {
    if (!ipEl.dataset.rawIp && !ipEl.textContent.includes("Calculating")) {
      ipEl.dataset.rawIp = ipEl.textContent;
    }
    if (ipEl.dataset.rawIp) {
      ipEl.textContent = isIpCensored ? censorIp(ipEl.dataset.rawIp) : ipEl.dataset.rawIp;
    }
  }
  const btn = document.getElementById("ipCensorToggle");
  if (btn) btn.textContent = `Censor IPs: ${isIpCensored ? "ON" : "OFF"}`;
}

function toggleIpCensor() {
  isIpCensored = !isIpCensored;
  setCookie("ipCensored", isIpCensored, 30);
  updateIpDisplays();
}

function updateColor() {
  const r = rInput.value || 0;
  const g = gInput.value || 0;
  const b = bInput.value || 0;
  const colorString = `rgb(${r}, ${g}, ${b})`;
  rootColor.style.setProperty("--theme", colorString);

  const terminal = document.getElementById("terminalContent");
  const stdin = document.getElementById("stdin");

  if (terminal) terminal.style.color = "var(--theme)";
  if (stdin) stdin.style.color = "var(--theme)";

  colorConfig = {
    theme: colorString,
    raw: [r, g, b]
  };

  setCookie("colorSettings", colorConfig.raw);

  if (pointTemplate) {
    pointTemplate.set("fill", am5.color(colorString));
  }
}

function setPreset(main) {
  [rInput.value, gInput.value, bInput.value] = main;
  updateColor();
}

function loadColors() {
  const saved = getCookie("colorSettings");
  if (saved) {
    const rgb = Array.isArray(saved) ? saved : (saved.main || [51, 255, 51]);
    [rInput.value, gInput.value, bInput.value] = rgb;
  }
  updateColor();
}

[rInput, gInput, bInput].forEach(input => {
  if (input) input.addEventListener("input", updateColor);
});

document.getElementById("bgGreen").onclick = () => {
  setPreset([51, 255, 51]);
  setTimeout(updateColor, 10);
};

document.getElementById("bgAmber").onclick = () => {
  setPreset([255, 176, 0]);
  setTimeout(updateColor, 10);
};

document.getElementById("bgWhite").onclick = () => {
  setPreset([240, 255, 255]);
  setTimeout(updateColor, 10);
};

loadColors();

// Fonts
const fontSelect = document.getElementById("fontSelect");

function setGlobalFont(fontFamily) {
  document.body.style.fontFamily = fontFamily;

  let fontStyle = document.getElementById("dynamicFontFace");
  if (!fontStyle) {
    fontStyle = document.createElement("style");
    fontStyle.id = "dynamicFontFace";
    document.head.appendChild(fontStyle);
  }

  fontStyle.textContent = `
  body, input, button, textarea, .terminal, .mini-info, b, span,
  .CodeMirror, .CodeMirror pre, .CodeMirror span {
    font-family: "${fontFamily}", monospace !important;
    line-height: 1.2;
  }
`;

  if (typeof refreshEditorMetrics === "function") {
    refreshEditorMetrics();
  }

  if (typeof updateRadioVisualizerLayout === "function") {
    updateRadioVisualizerLayout();
  }

  setCookie("selectedFont", fontFamily, 30);
}

fontSelect.addEventListener("change", (e) => {
  setGlobalFont(e.target.value);
  load(`[ OK ] Font loaded: ${e.target.value}`);
});

function loadSavedFont() {
  const savedFont = getCookie("selectedFont");
  if (savedFont) {
    setGlobalFont(savedFont);
    fontSelect.value = savedFont;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  loadSavedFont();
  const savedCensor = getCookie("ipCensored");
  if (savedCensor !== null) {
    isIpCensored = Boolean(savedCensor);
    updateIpDisplays();
  }
});

// Admin
var admin = false;
let adminPollInterval = null;
let adminToken = null;
let isAdminGraphMode = false;
let isAdminLogged = false;

function toggleAdminGraphMode() {
  if (!admin) return;
  isAdminGraphMode = !isAdminGraphMode;
  document.body.classList.toggle("admin-graph-mode", isAdminGraphMode);

  const btn = document.getElementById("adminGraphToggleBtn");
  if (btn) btn.textContent = `GRAPH: ${isAdminGraphMode ? "SERVER" : "CLIENT"}`;

  const targetCharts = isAdminGraphMode ? ["fps", "memory", "speedCombined"] : ["cpu", "hostMem", "adminNetCombined"];
  targetCharts.forEach(key => {
    const chart = (typeof charts !== "undefined") && charts[key];
    if (chart && chart.el) {
      const ctx = chart.el.getContext("2d");
      ctx.clearRect(0, 0, chart.el.width, chart.el.height);
    }
  });

  if (typeof root !== "undefined" && root && root.resize) {
    setTimeout(() => root.resize(), 50);
  }

  load(`[ OK ] Graph view switched to: ${isAdminGraphMode ? "SERVER" : "CLIENT"}`);
  if (typeof resumeFPS === "function") resumeFPS();
}

async function renderAdminDashboard() {
  if (!adminToken || (typeof shouldRun === "function" && !shouldRun())) return;
  if (window.configReady) await window.configReady;

  try {
    const res = await fetch(`${API_GATEWAY}/api/admin/costs?token=${encodeURIComponent(adminToken)}`, {
      headers: { "Authorization": `Bearer ${adminToken}` }
    });

    if (res.status === 401) {
      if (adminPollInterval) clearInterval(adminPollInterval);
      document.body.classList.remove('admin-graph-mode');
      document.getElementById("adminGraphToggleBtn")?.classList.add("invisible");
      admin = false;
      adminToken = null;
      setCookie("adminSession", null, -1);
      return;
    }

    if (!res.ok) return;
    const data = await res.json();

    if (typeof updateAdminGraphs === "function") {
      updateAdminGraphs(data);
    }

    const cpuTxt = document.getElementById("cpuText");
    if (cpuTxt && data.system) cpuTxt.textContent = data.system.cpu;

    const memTxt = document.getElementById("hostMemText");
    if (memTxt && data.system) memTxt.textContent = data.system.memory;

    if (data.system && data.system.interfaces) {
      const enp = data.system.interfaces.enp0s31f6 || { rxRateFormatted: '0 KB/s', txRateFormatted: '0 KB/s' };
      const wg = data.system.interfaces.wg0 || { rxRateFormatted: '0 KB/s', txRateFormatted: '0 KB/s' };
      const netLabel = document.getElementById("adminNetText");
      if (netLabel) {
        netLabel.textContent = `RX: ${enp.rxRateFormatted} / ${wg.rxRateFormatted} | TX: ${enp.txRateFormatted} / ${wg.txRateFormatted}`;
      }
    }

    const pm2El = document.getElementById("adminPm2Status");
    if (pm2El && data.system) pm2El.textContent = data.system.pm2;

    const wgEl = document.getElementById("adminWgStatus");
    if (wgEl && data.system) wgEl.textContent = data.system.wireguard;

    const ec2IpEl = document.getElementById("adminEc2Ip");
    if (ec2IpEl && data.aws) {
      ec2IpEl.textContent = isIpCensored ? censorIp(data.aws.ec2Ip) : data.aws.ec2Ip;
    }

    const ec2StateEl = document.getElementById("adminEc2State");
    if (ec2StateEl && data.aws) ec2StateEl.textContent = data.aws.ec2State;

    const cfStatusEl = document.getElementById("adminCfStatus");
    if (cfStatusEl && data.aws) cfStatusEl.textContent = data.aws.cfStatus;

    if (!isAdminLogged && data.aws) {
      load(`[ OK ] Server pinged: EC2 (${data.aws.ec2State}) | CF (${data.aws.cfStatus})`);
      isAdminLogged = true;
    }
  } catch (err) {
    load(`[ FAIL ] Unable to ping server`);
  }
}

function applyAdminLogin(username, token) {
  adminToken = token;
  admin = true;

  const cleanUser = username.includes("@") ? username.split("@")[0] : username;
  document.querySelectorAll(".user").forEach(el => {
    el.textContent = cleanUser;
  });

  const loginEl = document.getElementById("login");
  if (loginEl) loginEl.style.display = "none";

  const toggleBtn = document.getElementById("adminGraphToggleBtn");
  if (toggleBtn) toggleBtn.classList.remove("invisible");

  const emailEl = document.getElementById("email");
  if (emailEl) emailEl.value = username;

  load(`[ OK ] Sudo user authenticated: ${cleanUser}`);
  renderAdminDashboard();
  if (adminPollInterval) clearInterval(adminPollInterval);
  adminPollInterval = setInterval(renderAdminDashboard, 1000);
}

async function login() {
  if (window.configReady) await window.configReady;
  const emailInput = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value;

  try {
    const res = await fetch(`${API_GATEWAY}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: emailInput, password: password })
    });

    const data = await res.json();

    if (res.ok && data.success && data.token) {
      const rememberMe = document.getElementById("rememberMe");
      if (rememberMe && rememberMe.checked) {
        setCookie("adminSession", { username: emailInput, token: data.token }, 30);
      } else {
        setCookie("adminSession", null, -1);
      }

      applyAdminLogin(emailInput, data.token);
      document.getElementById("commandInput").style.display = "block";
      closeSide();
    } else {
      document.getElementById("adminAlert").style.display = "block";
    }
  } catch (err) {
    document.getElementById("adminAlert").style.display = "block";
  }
}

function checkAndRestoreAdminSession() {
  ["email", "password"].forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          login();
        }
      });
    }
  });

  const saved = getCookie("adminSession");
  if (saved && saved.username && saved.token) {
    applyAdminLogin(saved.username, saved.token);
  } else if (saved && saved.username) {
    const emailEl = document.getElementById("email");
    if (emailEl) emailEl.value = saved.username;
  }
}

async function checkPublicServicesHealth() {
  if (window.configReady) await window.configReady;
  try {
    const res = await fetch(`${API_GATEWAY}/api/health`, { signal: AbortSignal.timeout(4000) });
    const data = await res.json();

    const ytStatusEl = document.getElementById("youtubeServiceStatus");
    if (ytStatusEl) {
      const ytOk = data.youtube === "OK";
      const gemOk = data.gemini === "OK";
      ytStatusEl.innerHTML = `YouTube API: ${ytOk ? 'ONLINE' : 'OFFLINE'} | Tsarevich: ${gemOk ? 'AWAKENED' : 'DORMANT'}`;
    }

    const proxyStatusEl = document.getElementById("proxy-service-status");
    if (proxyStatusEl) {
      proxyStatusEl.textContent = `Wisp: ${data.wisp}`;
    }

    load(`[ OK ] YouTube pinged: ${data.youtube}`);
    load(`[ OK ] Tsarevich pinged: ${data.gemini}`);
    load(`[ OK ] Proxy pinged: ${data.wisp}`);
  } catch (e) {
    const ytStatusEl = document.getElementById("youtubeServiceStatus");
    if (ytStatusEl) ytStatusEl.textContent = "SERVICES: Gateway Unreachable";
    const proxyStatusEl = document.getElementById("proxy-service-status");
    if (proxyStatusEl) proxyStatusEl.textContent = "Wisp: Unreachable";
    load("[ FAIL ] Service health gateway unreachable");
  }
}

// Code editor
const codebox = document.getElementById("codebox");

const DEFAULT_HTML = '<!DOCTYPE html>\n<html>\n<head>\n<meta charset="UTF-8">\n<title>Title</title>\n<style>\n /* CSS goes here */\n</style>\n</head>\n<body>\n  <h1>Hello, World!</h1>\n<script>\n  // JS goes here\n<\/script>\n</body>\n</html>';
const DEFAULT_PYTHON = 'print("Hello, World!")';

const EDITOR_THEME_MAP = {
  "base16/nord": { cmTheme: "nord", cmClasses: ["cm-s-nord"], fallbackAccent: "rgb(97, 110, 136)" },
  "base16/solarized-dark": { cmTheme: "solarized dark", cmClasses: ["cm-s-solarized", "cm-s-dark"], fallbackAccent: "rgb(88, 110, 117)" }
};

let cmEditor = null;
let currentLangValue = "language-html";
let isConsoleCollapsed = false;
let preEditorTheme = null;
let saveTimeout = null;
let editorResizeObserver = null;

function savePreEditorTheme() {
  if (!preEditorTheme) {
    preEditorTheme = document.documentElement.style.getPropertyValue("--theme").trim() ||
      (typeof colorConfig !== "undefined" && colorConfig.theme) ||
      "rgb(51, 255, 51)";
  }
}

function restorePreEditorTheme() {
  if (typeof updateColor === "function") updateColor();
  else if (preEditorTheme) document.documentElement.style.setProperty("--theme", preEditorTheme);
  preEditorTheme = null;
}

function getCmMode(langValue) {
  return langValue === "language-python" ? "python" : "htmlmixed";
}

function getEditorValue() {
  return cmEditor ? cmEditor.getValue() : codebox.value;
}

function setEditorValue(val) {
  if (cmEditor) {
    cmEditor.setValue(val);
    cmEditor.clearHistory();
  } else {
    codebox.value = val;
  }
}

function refreshEditorMetrics() {
  if (cmEditor) {
    cmEditor.refresh();
  }
}

function probeThemeAccent(themeCfg) {
  const probe = document.createElement("div");
  probe.className = "CodeMirror " + themeCfg.cmClasses.join(" ");
  probe.style.cssText = "position:absolute;visibility:hidden;pointer-events:none;top:-9999px;left:-9999px;";
  const commentSpan = document.createElement("span");
  commentSpan.className = "cm-comment";
  commentSpan.textContent = "//";
  probe.appendChild(commentSpan);
  document.body.appendChild(probe);

  const commentColor = window.getComputedStyle(commentSpan).color;
  const baseColor = window.getComputedStyle(probe).color;
  probe.remove();

  if (commentColor && commentColor !== "rgb(0, 0, 0)" && commentColor !== "rgba(0, 0, 0, 0)") {
    return commentColor;
  }
  if (baseColor && baseColor !== "rgb(0, 0, 0)" && baseColor !== "rgba(0, 0, 0, 0)") {
    return baseColor;
  }
  return themeCfg.fallbackAccent;
}

function createCodeMirrorIfNeeded() {
  if (cmEditor || typeof CodeMirror === "undefined" || !codebox) return;

  const styleSelect = document.getElementById("selectStyle");
  const selectedStyle = styleSelect ? styleSelect.value : "base16/nord";
  const themeCfg = EDITOR_THEME_MAP[selectedStyle] || EDITOR_THEME_MAP["base16/nord"];

  cmEditor = CodeMirror.fromTextArea(codebox, {
    mode: getCmMode(currentLangValue),
    theme: themeCfg.cmTheme,
    lineNumbers: true,
    lineWrapping: true,
    tabSize: 2,
    indentUnit: 2,
    indentWithTabs: false,
    autoCloseBrackets: true,
    matchBrackets: true,
    styleActiveLine: true,
    workTime: 100,
    workDelay: 200,
    maxHighlightLength: 10000,
    viewportMargin: 10,
    extraKeys: {
      "Ctrl-F": "findPersistent",
      "Cmd-F": "findPersistent",
      Tab: (cm) => {
        if (cm.somethingSelected()) {
          cm.indentSelection("add");
        } else {
          cm.replaceSelection("  ", "end");
        }
      },
      "Shift-Tab": (cm) => {
        cm.indentSelection("subtract");
      }
    }
  });

  cmEditor.on("change", () => {
    clearTimeout(saveTimeout);
    saveTimeout = setTimeout(() => {
      try {
        localStorage.setItem("savedCode_" + currentLangValue, cmEditor.getValue());
      } catch (e) {}
    }, 300);
  });

  const wrapper = document.getElementById("divCodeWrapper");
  if (wrapper && typeof ResizeObserver !== "undefined" && !editorResizeObserver) {
    editorResizeObserver = new ResizeObserver(() => {
      if (wrapper.offsetParent !== null && cmEditor) {
        cmEditor.refresh();
      }
    });
    editorResizeObserver.observe(wrapper);
  }
}

window.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "f") {
    const curTab = typeof tabs !== "undefined" ? tabs.find(t => t.id === activeTabId) : null;
    if (curTab && curTab.program === "editor" && cmEditor) {
      if (e.target && e.target.closest && e.target.closest("#divCodeWrapper")) return;
      e.preventDefault();
      cmEditor.focus();
      cmEditor.execCommand("findPersistent");
    }
  }
});

document.getElementById("selectStyle").addEventListener("change", () => {
  setTheme();
});

function setTheme() {
  savePreEditorTheme();
  const styleSelect = document.getElementById("selectStyle");
  const selectedStyle = styleSelect ? styleSelect.value : "base16/nord";
  const themeCfg = EDITOR_THEME_MAP[selectedStyle] || EDITOR_THEME_MAP["base16/nord"];

  if (cmEditor) {
    cmEditor.setOption("theme", themeCfg.cmTheme);
    requestAnimationFrame(() => refreshEditorMetrics());
  }

  const targetColor = probeThemeAccent(themeCfg);
  if (targetColor) {
    document.documentElement.style.setProperty("--theme", targetColor);
  }
}

function resetEditorConsoleHeight() {
  const wrapper = document.getElementById("editor-console-wrapper");
  if (wrapper) {
    wrapper.style.height = "35%";
  }
}

function initEditorResizeHandler() {
  const handle = document.getElementById("editor-resize-handle");
  const wrapper = document.getElementById("editor-console-wrapper");
  const outputWrapper = document.getElementById("editorOutputWrapper");
  const preview = document.getElementById("preview-window");
  if (!handle || !wrapper || !outputWrapper || handle.dataset.initialized) return;
  handle.dataset.initialized = "true";

  let isDragging = false;

  handle.addEventListener("mousedown", (e) => {
    isDragging = true;
    handle.classList.add("active");
    if (preview) preview.style.pointerEvents = "none";
    document.body.style.userSelect = "none";
    e.preventDefault();
  });

  window.addEventListener("mousemove", (e) => {
    if (!isDragging) return;
    const wsRect = outputWrapper.getBoundingClientRect();
    const newHeight = wsRect.bottom - e.clientY;
    const minH = 80;
    const maxH = wsRect.height * 0.85;
    if (newHeight >= minH && newHeight <= maxH) {
      wrapper.style.height = `${newHeight}px`;
    }
  });

  window.addEventListener("mouseup", () => {
    if (isDragging) {
      isDragging = false;
      handle.classList.remove("active");
      if (preview) preview.style.pointerEvents = "auto";
      document.body.style.userSelect = "";
    }
  });
}

function toggleHtmlConsole() {
  isConsoleCollapsed = !isConsoleCollapsed;
  setCookie("htmlConsoleCollapsed", isConsoleCollapsed, 30);
  applyConsoleCollapseState();
}

function applyConsoleCollapseState() {
  const preview = document.getElementById("preview-window");
  const consoleWrapper = document.getElementById("editor-console-wrapper");
  const resizeHandle = document.getElementById("editor-resize-handle");
  const toggleBtn = document.getElementById("toggleConsoleBtn");
  const isHtml = currentLangValue === "language-html";

  if (toggleBtn) {
    toggleBtn.textContent = isConsoleCollapsed ? "Show Console" : "Hide Console";
    toggleBtn.style.display = isHtml ? "inline-block" : "none";
  }

  if (isHtml) {
    if (isConsoleCollapsed) {
      if (consoleWrapper) consoleWrapper.style.display = "none";
      if (resizeHandle) resizeHandle.style.display = "none";
      if (preview) preview.style.height = "100%";
    } else {
      if (consoleWrapper) consoleWrapper.style.display = "flex";
      if (resizeHandle) resizeHandle.style.display = "block";
      if (preview) preview.style.height = "";
    }
  }
}

function setupEditorPanels() {
  const preview = document.getElementById("preview-window");
  const rte = document.getElementById("rte");
  if (!preview || !preview.parentNode) return;

  const runBtn = document.querySelector("#html .html-btn");

  if (!document.getElementById("toggleConsoleBtn")) {
    const toggleBtn = document.createElement("button");
    toggleBtn.id = "toggleConsoleBtn";
    toggleBtn.className = "html-btn";
    toggleBtn.textContent = isConsoleCollapsed ? "Show Console" : "Hide Console";
    toggleBtn.style.cssText = "width: 18%; background: var(--theme); margin: 0 4px; cursor: pointer;";
    toggleBtn.onclick = toggleHtmlConsole;
    if (runBtn && runBtn.parentNode) runBtn.parentNode.insertBefore(toggleBtn, runBtn.nextSibling);
  }

  let wrapper = document.getElementById("editorOutputWrapper");
  if (!wrapper) {
    wrapper = document.createElement("div");
    wrapper.id = "editorOutputWrapper";
    preview.parentNode.insertBefore(wrapper, preview);
    wrapper.appendChild(preview);

    const resizeHandle = document.createElement("div");
    resizeHandle.id = "editor-resize-handle";
    wrapper.appendChild(resizeHandle);

    const consoleWrapper = document.createElement("div");
    consoleWrapper.id = "editor-console-wrapper";

    const header = document.createElement("div");
    header.id = "editor-console-header";
    header.innerHTML = `
      <span style="color: var(--theme);">
        <b>EDITOR CONSOLE</b>
      </span>
      <div style="display: flex; gap: 4px;">
        <button type="button" onclick="resetEditorConsoleHeight()" style="width: auto;">Reset Height</button><span> | </span>
        <button type="button" onclick="clearConsole()" style="width: auto;">Clear</button>
      </div>
    `;
    consoleWrapper.appendChild(header);

    const htmlConsole = document.createElement("textarea");
    htmlConsole.id = "htmlConsole";
    htmlConsole.readOnly = true;
    htmlConsole.spellcheck = false;
    consoleWrapper.appendChild(htmlConsole);

    wrapper.appendChild(consoleWrapper);

    if (rte) {
      wrapper.appendChild(rte);
      rte.style.width = "100%";
      rte.style.height = "100%";
      rte.style.margin = "0";
    }

    preview.style.width = "100%";
    preview.style.flex = "1 1 0";
    preview.style.minHeight = "0";
    preview.style.border = "none";
    preview.style.margin = "0";

    initEditorResizeHandler();
  }

  applyConsoleCollapseState();
}

function updateEditorView() {
  setupEditorPanels();
  const selectElement = document.getElementById("selectLanguage");
  const selectedIndex = selectElement ? selectElement.selectedIndex : 0;
  const preview = document.getElementById("preview-window");
  const consoleWrapper = document.getElementById("editor-console-wrapper");
  const resizeHandle = document.getElementById("editor-resize-handle");
  const rte = document.getElementById("rte");

  if (selectedIndex === 0) {
    if (preview) preview.style.display = "block";
    if (rte) rte.style.display = "none";
    applyConsoleCollapseState();
  } else {
    if (preview) preview.style.display = "none";
    if (consoleWrapper) consoleWrapper.style.display = "none";
    if (resizeHandle) resizeHandle.style.display = "none";
    if (rte) {
      rte.style.display = "block";
      rte.style.height = "100%";
    }
    const toggleBtn = document.getElementById("toggleConsoleBtn");
    if (toggleBtn) toggleBtn.style.display = "none";
  }
}

function clearConsole() {
  const selectElement = document.getElementById("selectLanguage");
  const selectedIndex = selectElement ? selectElement.selectedIndex : 0;
  if (selectedIndex === 0) {
    const htmlConsole = document.getElementById("htmlConsole");
    if (htmlConsole) htmlConsole.value = "";
  } else {
    const rte = document.getElementById("rte");
    if (rte) rte.value = "";
  }
}

window.addEventListener("message", (e) => {
  if (e.data && e.data.type === "HTML_CONSOLE") {
    const htmlConsole = document.getElementById("htmlConsole");
    if (htmlConsole) {
      htmlConsole.value += `[${e.data.level}] ${e.data.text}\n`;
      htmlConsole.scrollTop = htmlConsole.scrollHeight;
    }
  }
});

let editorInitialized = false;
function initEditorIfNeeded() {
  if (editorInitialized) {
    requestAnimationFrame(() => refreshEditorMetrics());
    return;
  }
  editorInitialized = true;

  const savedLang = getCookie("editorLanguage");
  if (savedLang) {
    currentLangValue = savedLang;
    const selectElement = document.getElementById("selectLanguage");
    if (selectElement) selectElement.value = savedLang;
  }

  const savedCollapsed = getCookie("htmlConsoleCollapsed");
  if (savedCollapsed !== null) isConsoleCollapsed = Boolean(savedCollapsed);

  setupEditorPanels();
  updateEditorView();

  let savedData = null;
  try {
    savedData = localStorage.getItem("savedCode_" + currentLangValue);
  } catch (e) {}
  codebox.value = savedData !== null
    ? savedData
    : (currentLangValue === "language-html" ? DEFAULT_HTML : DEFAULT_PYTHON);

  createCodeMirrorIfNeeded();
  requestAnimationFrame(() => refreshEditorMetrics());
}

document.getElementById("selectLanguage").addEventListener("change", function() {
  try { localStorage.setItem("savedCode_" + currentLangValue, getEditorValue()); } catch (e) {}
  currentLangValue = this.value;
  setCookie("editorLanguage", currentLangValue, 30);
  updateEditorView();

  let savedContent = null;
  try {
    savedContent = localStorage.getItem("savedCode_" + currentLangValue);
  } catch (e) {}
  const nextCode = savedContent !== null
    ? savedContent
    : (currentLangValue === "language-html" ? DEFAULT_HTML : DEFAULT_PYTHON);

  if (cmEditor) {
    cmEditor.setOption("mode", getCmMode(currentLangValue));
  }
  setEditorValue(nextCode);
  setTheme();
  requestAnimationFrame(() => refreshEditorMetrics());
});

window.addEventListener("load", function() {
  try { localStorage.clear(); } catch (e) {}
});

function runEditor() {
  initEditorIfNeeded();
  if (cmEditor) cmEditor.save();

  const selectElement = document.getElementById("selectLanguage");
  const selectedIndex = selectElement ? selectElement.selectedIndex : 0;

  if (selectedIndex === 0) {
    const preview = document.getElementById("preview-window");
    const htmlConsole = document.getElementById("htmlConsole");
    if (htmlConsole) htmlConsole.value += `Running HTML (${new Date().toLocaleTimeString()})\n`;

    const consoleShim = `<script>
(function() {
function formatArg(arg) {
  if (typeof arg === "object" && arg !== null) {
    try { return JSON.stringify(arg); } catch (e) { return String(arg); }
  }
  return String(arg);
}
function sendLog(level, args) {
  try {
    const msg = Array.from(args).map(formatArg).join(" ");
    window.parent.postMessage({ type: "HTML_CONSOLE", level: level, text: msg }, "*");
  } catch (e) {}
}
const origLog = console.log, origWarn = console.warn, origError = console.error, origInfo = console.info;
console.log = function(...args) { sendLog("LOG", args); origLog && origLog.apply(console, args); };
console.warn = function(...args) { sendLog("WARN", args); origWarn && origWarn.apply(console, args); };
console.error = function(...args) { sendLog("ERROR", args); origError && origError.apply(console, args); };
console.info = function(...args) { sendLog("INFO", args); origInfo && origInfo.apply(console, args); };
window.onerror = function(msg, url, line, col) {
  sendLog("ERROR", [msg + (line ? " (line " + line + (col ? ":" + col : "") + ")" : "")]);
};
window.addEventListener("unhandledrejection", function(e) {
  sendLog("ERROR", ["Unhandled Promise Rejection: " + (e.reason ? (e.reason.message || e.reason) : "")]);
});
})();
<\/script>`;

    let code = getEditorValue();
    let fullHtml = code;
    if (code.includes("<head>")) fullHtml = code.replace("<head>", "<head>" + consoleShim);
    else if (code.includes("<html>")) fullHtml = code.replace("<html>", "<html><head>" + consoleShim + "</head>");
    else fullHtml = consoleShim + code;

    if (preview.dataset.blobUrl) URL.revokeObjectURL(preview.dataset.blobUrl);
    const blob = new Blob([fullHtml], { type: "text/html" });
    const blobUrl = URL.createObjectURL(blob);
    preview.dataset.blobUrl = blobUrl;
    preview.src = blobUrl;
  } else if (selectedIndex === 1) {
    evaluatePython();
  }
}

codebox.value = DEFAULT_HTML;

// Python editor
const rte = document.getElementById("rte");
let isPyodideInited = false;
let pyodideInitPromise = null;

function addToOutput(s) {
  rte.value += `${s}\n`;
  rte.scrollTop = rte.scrollHeight;
}

async function initializePyodide() {
  if (isPyodideInited) return;
  if (pyodideInitPromise) return pyodideInitPromise;

  addToOutput("Initializing Python environment...");
  pyodideInitPromise = loadPyodide({
    stdout: addToOutput,
    stderr: addToOutput
  }).then(instance => {
    window.pyodide = instance;
    isPyodideInited = true;
    addToOutput("Ready");
  }).catch(err => {
    addToOutput(`ERROR initializing Pyodide: ${err}`);
  });

  return pyodideInitPromise;
}

async function evaluatePython() {
  const pythonCode = typeof getEditorValue === "function" ? getEditorValue() : codebox.value;
  try {
    if (!window.pyodide) await initializePyodide();
    await pyodide.loadPackagesFromImports(pythonCode, addToOutput, addToOutput);
    let result = await pyodide.runPythonAsync(pythonCode);
    if (result !== undefined) addToOutput(`${result}`);
  } catch (e) {
    addToOutput(`ERROR: ${e}`);
  }
}

// Tabs
const INITIAL_STDOUT = `Type 'help' to see list of available commands<br>Type Esc key to exit current program<br><br>`;
let tabs = [{ id: 1, title: "terminal", program: "terminal", stdout: INITIAL_STDOUT }];
let activeTabId = 1;
let nextTabId = 2;

function appendOutput(html) {
  const curTab = tabs.find(t => t.id === activeTabId);
  if (curTab) curTab.stdout = (curTab.stdout || "") + html;
  const outputEl = document.getElementById("stdout");
  if (outputEl && curTab) outputEl.innerHTML = curTab.stdout;
}

function clearOutput() {
  const curTab = tabs.find(t => t.id === activeTabId);
  if (curTab) curTab.stdout = "";
  const outputEl = document.getElementById("stdout");
  if (outputEl) outputEl.innerHTML = "";
}

function focusActiveTextbox(shouldScroll = false) {
  const curTab = tabs.find(t => t.id === activeTabId);
  if (!curTab) return;

  const focusEl = (el) => {
    if (!el || el.disabled || el.offsetParent === null) return false;
    el.focus({ preventScroll: !shouldScroll });
    return true;
  };

  if (curTab.program === "terminal") {
    const stdinEl = document.getElementById("stdin");
    if (focusEl(stdinEl)) {
      const len = stdinEl.value.length;
      stdinEl.setSelectionRange(len, len);
      if (shouldScroll) {
        document.getElementById("commandInput")?.scrollIntoView({ block: "end" });
      }
    }
    return;
  }

  if (curTab.program === "games") {
    focusEl(document.getElementById("fileSearch"));
    return;
  }

  if (curTab.program === "youtube") {
    focusEl(document.getElementById("query"));
    return;
  }

  if (curTab.program === "proxy") {
    focusEl(document.getElementById("url-bar"));
    return;
  }

  if (curTab.program === "login") {
    const emailEl = document.getElementById("email");
    if (!focusEl(emailEl)) {
      const stdinEl = document.getElementById("stdin");
      if (focusEl(stdinEl)) {
        const len = stdinEl.value.length;
        stdinEl.setSelectionRange(len, len);
      }
    }
    return;
  }

  if (curTab.program === "phosphorAdvisory") {
    const confirmInput = document.getElementById("phosphorConfirmInput");
    if (focusEl(confirmInput) && shouldScroll) {
      confirmInput.scrollIntoView({ block: "end" });
    }
    return;
  }

  if (curTab.program === "editor" && typeof cmEditor !== "undefined" && cmEditor) {
    cmEditor.focus();
    return;
  }

  if (curTab.program === "phosphor" && typeof phosphorTerm !== "undefined" && phosphorTerm) {
    phosphorTerm.focus();
    return;
  }

  if (curTab.program === "phosphorSudo" && typeof phosphorSudoTerm !== "undefined" && phosphorSudoTerm) {
    phosphorSudoTerm.focus();
  }
}

const terminalContainerEl = document.getElementById("terminal") || document.querySelector(".terminal-container");
if (terminalContainerEl) {
  terminalContainerEl.addEventListener("click", (e) => {
    const selection = window.getSelection();
    if (selection && selection.toString().length > 0) return;
    if (e.target.closest("button, a, input, textarea, select, option, label, .tab-bar, .video-card, .bookmark-item, #bookmark-context-menu, .proxy-console-tab, #proxy-resize-handle, #editor-resize-handle, #proxy-sources, .CodeMirror")) {
      return;
    }
    focusActiveTextbox(false);
  });
}

function renderTabs() {
  const tabList = document.getElementById("tabList");
  if (!tabList) return;
  tabList.innerHTML = "";
  tabList.style.display = tabs.length <= 1 ? "none" : "flex";

  const addBtn = document.getElementById("addTabBtn");
  if (addBtn) {
    addBtn.disabled = tabs.length >= 5;
    addBtn.style.cursor = tabs.length >= 5 ? "not-allowed" : "pointer";
  }

  tabs.forEach(tab => {
    const tabEl = document.createElement("div");
    tabEl.className = `tab-item ${tab.id === activeTabId ? "active" : ""}`;
    tabEl.onclick = () => switchTab(tab.id);

    const titleSpan = document.createElement("span");
    titleSpan.textContent = tab.title;
    tabEl.appendChild(titleSpan);

    const closeSpan = document.createElement("span");
    closeSpan.className = "tab-close";
    closeSpan.innerHTML = "&times;";
    closeSpan.onclick = (e) => {
      e.stopPropagation();
      closeTab(tab.id);
    };
    tabEl.appendChild(closeSpan);
    tabList.appendChild(tabEl);
  });
}

function switchTab(id) {
  const targetTab = tabs.find(t => t.id === id);
  if (!targetTab) return;

  const currentActiveTab = tabs.find(t => t.id === activeTabId);
  if (currentActiveTab && currentActiveTab.program === "editor" && targetTab.program !== "editor") {
    restorePreEditorTheme();
  }
  if (currentActiveTab && currentActiveTab.program === "phosphor" && targetTab.program !== "phosphor") {
    if (currentActiveTab.id === targetTab.id) {
      if (typeof destroyPhosphorOS === "function") destroyPhosphorOS();
    } else {
      if (typeof pausePhosphorOS === "function") pausePhosphorOS();
    }
  }
  if (currentActiveTab && currentActiveTab.program === "phosphorSudo" && targetTab.program !== "phosphorSudo") {
    if (currentActiveTab.id === targetTab.id && typeof destroyPhosphorSudo === "function") {
      destroyPhosphorSudo();
    }
  }

  activeTabId = id;
  renderTabs();

  if (typeof applyCrt === "function") {
    if (targetTab.program === "proxy" || targetTab.program === "editor") applyCrt(false);
    else if (typeof userCrtSetting !== "undefined") applyCrt(userCrtSetting);
  }

  const outputEl = document.getElementById("stdout");
  if (outputEl) outputEl.innerHTML = targetTab.stdout || "";

  const proxyEl = document.getElementById("proxy");
  const htmlEl = document.getElementById("html");
  const phosphorEl = document.getElementById("phosphor");
  const phosphorSudoEl = document.getElementById("phosphorSudo");
  const terminalContent = document.getElementById("terminalContent");
  const cmdInput = document.getElementById("commandInput");

  if (targetTab.program === "proxy") {
    if (proxyEl) proxyEl.style.display = "flex";
    if (htmlEl) htmlEl.style.display = "none";
    if (phosphorEl) phosphorEl.style.display = "none";
    if (phosphorSudoEl) phosphorSudoEl.style.display = "none";
    if (terminalContent) terminalContent.style.display = "none";
    closeSide();
    focusActiveTextbox(true);
    requestAnimationFrame(() => focusActiveTextbox(true));
    return;
  }

  if (targetTab.program === "editor") {
    savePreEditorTheme();
    if (htmlEl) htmlEl.style.display = "block";
    if (proxyEl) proxyEl.style.display = "none";
    if (phosphorEl) phosphorEl.style.display = "none";
    if (phosphorSudoEl) phosphorSudoEl.style.display = "none";
    if (terminalContent) terminalContent.style.display = "none";
    closeSide();
    if (typeof initEditorIfNeeded === "function") initEditorIfNeeded();
    if (typeof setTheme === "function") setTheme();
    focusActiveTextbox(true);
    requestAnimationFrame(() => focusActiveTextbox(true));
    return;
  }

  if (targetTab.program === "phosphor") {
    if (phosphorEl) phosphorEl.style.display = "flex";
    if (phosphorSudoEl) phosphorSudoEl.style.display = "none";
    if (proxyEl) proxyEl.style.display = "none";
    if (htmlEl) htmlEl.style.display = "none";
    if (terminalContent) terminalContent.style.display = "none";
    closeSide();
    if (typeof initPhosphorOS === "function") initPhosphorOS();
    if (typeof resumePhosphorOS === "function") resumePhosphorOS();
    requestAnimationFrame(() => focusActiveTextbox(true));
    return;
  }

  if (targetTab.program === "phosphorSudo") {
    if (phosphorSudoEl) phosphorSudoEl.style.display = "flex";
    if (phosphorEl) phosphorEl.style.display = "none";
    if (proxyEl) proxyEl.style.display = "none";
    if (htmlEl) htmlEl.style.display = "none";
    if (terminalContent) terminalContent.style.display = "none";
    closeSide();
    if (typeof initPhosphorSudo === "function") initPhosphorSudo();
    if (typeof focusPhosphorSudo === "function") focusPhosphorSudo();
    requestAnimationFrame(() => focusActiveTextbox(true));
    return;
  }

  if (proxyEl) proxyEl.style.display = "none";
  if (htmlEl) htmlEl.style.display = "none";
  if (phosphorEl) phosphorEl.style.display = "none";
  if (phosphorSudoEl) phosphorSudoEl.style.display = "none";
  if (terminalContent) {
    terminalContent.style.display = "block";
    terminalContent.style.opacity = "1";
  }

  document.querySelectorAll("#terminalContent .program").forEach(el => el.style.display = "none");

  if (targetTab.program === "terminal") {
    if (cmdInput) cmdInput.style.display = "block";
    focusActiveTextbox(true);
    requestAnimationFrame(() => focusActiveTextbox(true));
  } else {
    if (cmdInput) cmdInput.style.display = "none";
    const progEl = document.getElementById(targetTab.program);
    if (progEl) progEl.style.display = "block";
    if (targetTab.program === "phosphorAdvisory") {
      if (typeof syncPhosphorUserPrompt === "function") syncPhosphorUserPrompt();
    }
    focusActiveTextbox(true);
    requestAnimationFrame(() => focusActiveTextbox(true));
  }
}

function createNewTab(program = "terminal", title = "terminal") {
  if (tabs.length >= 5) return;
  const newId = nextTabId++;
  tabs.push({ id: newId, title: title, program: program, stdout: "" });
  switchTab(newId);
}

function closeTab(id) {
  const closingTab = tabs.find(t => t.id === id);
  if (closingTab && closingTab.program === "editor") restorePreEditorTheme();

  if (tabs.length === 1) {
    if (tabs[0].program === "phosphor" && typeof destroyPhosphorOS === "function") {
      destroyPhosphorOS();
    }
    if (tabs[0].program === "phosphorSudo" && typeof destroyPhosphorSudo === "function") {
      destroyPhosphorSudo();
    }
    tabs[0].program = "terminal";
    tabs[0].title = "terminal";
    tabs[0].stdout = "";
    switchTab(tabs[0].id);
    return;
  }

  const index = tabs.findIndex(t => t.id === id);
  tabs = tabs.filter(t => t.id !== id);

  if (closingTab && closingTab.program === "phosphor" && !tabs.some(t => t.program === "phosphor")) {
    if (typeof destroyPhosphorOS === "function") destroyPhosphorOS();
  }
  if (closingTab && closingTab.program === "phosphorSudo" && !tabs.some(t => t.program === "phosphorSudo")) {
    if (typeof destroyPhosphorSudo === "function") destroyPhosphorSudo();
  }

  if (activeTabId === id) {
    const nextActive = tabs[Math.max(0, index - 1)];
    activeTabId = nextActive.id;
  }
  switchTab(activeTabId);
}

function setProgramForActiveTab(progName, tabTitle) {
  const curTab = tabs.find(t => t.id === activeTabId);
  if (curTab) {
    if (curTab.program === "editor" && progName !== "editor") restorePreEditorTheme();
    if (curTab.program === "phosphor" && progName !== "phosphor" && typeof destroyPhosphorOS === "function") {
      destroyPhosphorOS();
    }
    if (curTab.program === "phosphorSudo" && progName !== "phosphorSudo" && typeof destroyPhosphorSudo === "function") {
      destroyPhosphorSudo();
    }
    curTab.program = progName;
    curTab.title = tabTitle || progName;
    switchTab(activeTabId);
  }
}

// Commands
var stdout = document.getElementById("stdout");
const input = document.getElementById("stdin");
const phosphorConfirmInput = document.getElementById("phosphorConfirmInput");

const TERMINAL_COMMANDS = [
  "games",
  "youtube",
  "radio",
  "proxy",
  "editor",
  "phosphor",
  "sudo phosphor",
  "settings",
  "help",
  "clear",
  "login",
  "admin",
  "info"
];
const commandHistory = [];
let historyIndex = -1;
let historyDraft = "";
let terminalKillBuffer = "";

function scrollTerminalToPrompt() {
  const scroll = document.getElementById("commandInput");
  if (scroll) scroll.scrollIntoView({ block: "end" });
}

function moveWordBackward(str, pos) {
  let idx = pos;
  while (idx > 0 && !/[a-zA-Z0-9]/.test(str[idx - 1])) idx--;
  while (idx > 0 && /[a-zA-Z0-9]/.test(str[idx - 1])) idx--;
  return idx;
}

function moveWordForward(str, pos) {
  let idx = pos;
  while (idx < str.length && !/[a-zA-Z0-9]/.test(str[idx])) idx++;
  while (idx < str.length && /[a-zA-Z0-9]/.test(str[idx])) idx++;
  return idx;
}

function getLongestCommonPrefix(items) {
  if (!items || items.length === 0) return "";
  let prefix = items[0];
  for (let i = 1; i < items.length; i++) {
    while (!items[i].startsWith(prefix)) {
      prefix = prefix.slice(0, -1);
      if (!prefix) return "";
    }
  }
  return prefix;
}

function autocompleteTerminalCommand() {
  const raw = input.value;
  const leading = raw.match(/^\s*/)[0];
  const body = raw.slice(leading.length);
  const lowerBody = body.toLowerCase();

  let prefixBase = "";
  let searchPart = lowerBody;
  let pool = TERMINAL_COMMANDS;

  if (lowerBody.startsWith("help ")) {
    prefixBase = "help ";
    searchPart = lowerBody.slice(5);
    pool = Object.keys(COMMAND_HELP);
  }

  const matches = pool.filter(cmd => cmd.startsWith(searchPart));
  if (matches.length === 0) return;

  if (matches.length === 1) {
    input.value = `${leading}${prefixBase}${matches[0]}`;
    const len = input.value.length;
    input.setSelectionRange(len, len);
    return;
  }

  const common = getLongestCommonPrefix(matches);
  if (common.length > searchPart.length) {
    input.value = `${leading}${prefixBase}${common}`;
    const len = input.value.length;
    input.setSelectionRange(len, len);
    return;
  }

  const currentUser = document.querySelector(".user")?.textContent.trim() || "guest";
  appendOutput(`<b>${currentUser}@terminal:~$</b> ${raw}<br>${matches.join("  ")}<br><br>`);
  scrollTerminalToPrompt();
}

input.addEventListener("keydown", function(e) {
  if (e.key === "Enter") {
    const command = input.value;
    if (command.trim() && commandHistory[commandHistory.length - 1] !== command) {
      commandHistory.push(command);
    }
    historyIndex = -1;
    historyDraft = "";
    const currentUser = document.querySelector(".user")?.textContent.trim() || "guest";
    const userPrompt = `<b>${currentUser}@terminal:~$</b> ${command}<br>`;
    appendOutput(userPrompt);
    handleCommand(command);
    input.value = "";
    scrollTerminalToPrompt();
    return;
  }

  if (e.key === "Tab" && !e.ctrlKey && !e.altKey && !e.metaKey) {
    e.preventDefault();
    autocompleteTerminalCommand();
    return;
  }

  const key = e.key.toLowerCase();
  const val = input.value;
  const start = input.selectionStart ?? val.length;
  const end = input.selectionEnd ?? val.length;

  if (e.key === "ArrowUp" && !e.ctrlKey && !e.altKey && !e.metaKey || (e.ctrlKey && !e.altKey && !e.metaKey && key === "p")) {
    e.preventDefault();
    if (commandHistory.length === 0) return;
    if (historyIndex === -1) {
      historyDraft = val;
      historyIndex = commandHistory.length - 1;
    } else if (historyIndex > 0) {
      historyIndex--;
    }
    input.value = commandHistory[historyIndex];
    const len = input.value.length;
    input.setSelectionRange(len, len);
    return;
  }

  if (e.key === "ArrowDown" && !e.ctrlKey && !e.altKey && !e.metaKey || (e.ctrlKey && !e.altKey && !e.metaKey && key === "n")) {
    e.preventDefault();
    if (historyIndex === -1) return;
    if (historyIndex < commandHistory.length - 1) {
      historyIndex++;
      input.value = commandHistory[historyIndex];
    } else {
      historyIndex = -1;
      input.value = historyDraft;
    }
    const len = input.value.length;
    input.setSelectionRange(len, len);
    return;
  }

  if (e.ctrlKey && !e.altKey && !e.metaKey) {
    if (key === "a") {
      e.preventDefault();
      input.setSelectionRange(0, 0);
      return;
    }
    if (key === "e") {
      e.preventDefault();
      input.setSelectionRange(val.length, val.length);
      return;
    }
    if (key === "b") {
      e.preventDefault();
      const pos = Math.max(0, start - 1);
      input.setSelectionRange(pos, pos);
      return;
    }
    if (key === "f") {
      e.preventDefault();
      const pos = Math.min(val.length, end + 1);
      input.setSelectionRange(pos, pos);
      return;
    }
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      const pos = moveWordBackward(val, start);
      input.setSelectionRange(pos, pos);
      return;
    }
    if (e.key === "ArrowRight") {
      e.preventDefault();
      const pos = moveWordForward(val, end);
      input.setSelectionRange(pos, pos);
      return;
    }
    if (key === "u") {
      e.preventDefault();
      if (start > 0) {
        terminalKillBuffer = val.slice(0, start);
        input.value = val.slice(start);
        input.setSelectionRange(0, 0);
      }
      return;
    }
    if (key === "k") {
      e.preventDefault();
      if (start < val.length) {
        terminalKillBuffer = val.slice(start);
        input.value = val.slice(0, start);
        input.setSelectionRange(start, start);
      }
      return;
    }
    if (key === "w") {
      e.preventDefault();
      if (start > 0) {
        let idx = start;
        while (idx > 0 && /\s/.test(val[idx - 1])) idx--;
        while (idx > 0 && !/\s/.test(val[idx - 1])) idx--;
        terminalKillBuffer = val.slice(idx, start);
        input.value = val.slice(0, idx) + val.slice(start);
        input.setSelectionRange(idx, idx);
      }
      return;
    }
    if (key === "y") {
      e.preventDefault();
      if (terminalKillBuffer) {
        input.value = val.slice(0, start) + terminalKillBuffer + val.slice(end);
        const nextPos = start + terminalKillBuffer.length;
        input.setSelectionRange(nextPos, nextPos);
      }
      return;
    }
    if (key === "d") {
      e.preventDefault();
      if (start !== end) {
        input.value = val.slice(0, start) + val.slice(end);
        input.setSelectionRange(start, start);
      } else if (start < val.length) {
        input.value = val.slice(0, start) + val.slice(start + 1);
        input.setSelectionRange(start, start);
      }
      return;
    }
    if (key === "h") {
      e.preventDefault();
      if (start !== end) {
        input.value = val.slice(0, start) + val.slice(end);
        input.setSelectionRange(start, start);
      } else if (start > 0) {
        input.value = val.slice(0, start - 1) + val.slice(start);
        input.setSelectionRange(start - 1, start - 1);
      }
      return;
    }
    if (key === "t") {
      e.preventDefault();
      if (val.length >= 2 && start > 0) {
        const pivot = start === val.length ? start - 1 : start;
        input.value = val.slice(0, pivot - 1) + val[pivot] + val[pivot - 1] + val.slice(pivot + 1);
        const nextPos = Math.min(val.length, pivot + 1);
        input.setSelectionRange(nextPos, nextPos);
      }
      return;
    }
    if (key === "l") {
      e.preventDefault();
      clearOutput();
      scrollTerminalToPrompt();
      return;
    }
    if (key === "c") {
      const pageSel = window.getSelection()?.toString();
      if (pageSel || start !== end) return;
      e.preventDefault();
      const currentUser = document.querySelector(".user")?.textContent.trim() || "guest";
      appendOutput(`<b>${currentUser}@terminal:~$</b> ${val}^C<br>`);
      input.value = "";
      historyIndex = -1;
      historyDraft = "";
      scrollTerminalToPrompt();
      return;
    }
  }

  if (e.altKey && !e.ctrlKey && !e.metaKey) {
    if (key === "b") {
      e.preventDefault();
      const pos = moveWordBackward(val, start);
      input.setSelectionRange(pos, pos);
      return;
    }
    if (key === "f") {
      e.preventDefault();
      const pos = moveWordForward(val, end);
      input.setSelectionRange(pos, pos);
      return;
    }
    if (key === "d") {
      e.preventDefault();
      const idx = moveWordForward(val, start);
      if (idx > start) {
        terminalKillBuffer = val.slice(start, idx);
        input.value = val.slice(0, start) + val.slice(idx);
        input.setSelectionRange(start, start);
      }
    }
  }
});

if (phosphorConfirmInput) {
  phosphorConfirmInput.addEventListener("keydown", function(e) {
    if (e.key === "Enter") {
      e.preventDefault();
      handlePhosphorConfirm(phosphorConfirmInput.value);
      phosphorConfirmInput.value = "";
    }
  });
}

function handlePhosphorConfirm(answer) {
  const lower = answer.trim().toLowerCase();
  const confirmMsg = document.getElementById("phosphorConfirmMsg");
  if (lower === "y" || lower === "yes") {
    if (confirmMsg) confirmMsg.textContent = "";
    phosphorBootAccepted = true;
    setProgramForActiveTab("phosphor", "phosphor");
    return;
  }
  if (lower === "n" || lower === "no") {
    if (confirmMsg) confirmMsg.textContent = "";
    setProgramForActiveTab("terminal", "terminal");
    appendOutput("PhosphorOS boot aborted.<br><br>");
    return;
  }
  if (confirmMsg) {
    confirmMsg.innerHTML = "Invalid input. Enter 'y' to boot PhosphorOS or 'n' to abort.<br><br>";
  }
  phosphorConfirmInput?.focus();
}

function buildSuperMap(pingStates, tooltips = {}) {
  const clientOk = Boolean(pingStates.client);
  const cfOk = clientOk && Boolean(pingStates.cloudfront);
  const ec2Ok = cfOk && Boolean(pingStates.ec2);
  const homeOk = ec2Ok && Boolean(pingStates.home);

  const boxes = [
    ["Home Server", "pm2, wisp, youtube, tsarevich", homeOk, tooltips.home || (homeOk ? "Home Server: Online" : "Home Server: Unresponsive")],
    ["EC2", "nginx, wg0", ec2Ok, tooltips.ec2 || (ec2Ok ? "EC2: Online" : "EC2: Unresponsive")],
    ["CloudFront", "cdn, wss", cfOk, tooltips.cloudfront || (cfOk ? "CloudFront: Online" : "CloudFront: Unresponsive")],
    ["Client", "libcurl, ui", clientOk, tooltips.client || (clientOk ? "Client: Online" : "Client: Offline")]
  ];
  const links = ["wg0", "crowdsec, tls", "https, wss"];

  const escAttr = (v) => String(v ?? "").replace(/[&"<>]/g, c => ({ "&": "&amp;", "\"": "&quot;", "<": "&lt;", ">": "&gt;" }[c]));

  const boxRows = boxes.map(([n1, n2], idx) => {
    const inner = Math.max(n1.length, n2.length);
    const leftCh = idx > 0 ? "┤" : "│";
    const rightCh = idx < boxes.length - 1 ? "├" : "│";
    return [
      "┌" + "─".repeat(inner) + "┐",
      leftCh + n1.padEnd(inner, " ") + rightCh,
      "│" + n2.padEnd(inner, " ") + "│",
      "└" + "─".repeat(inner) + "┘"
    ];
  });

  const linkRows = links.map(lbl => {
    const lw = lbl.length + 2;
    return [
      " " + lbl + " ",
      "─".repeat(lw),
      " ".repeat(lw),
      " ".repeat(lw)
    ];
  });

  const lines = [];
  for (let r = 0; r < 4; r++) {
    let row = "";
    for (let i = 0; i < boxes.length; i++) {
      const ok = boxes[i][2];
      const tip = boxes[i][3];
      row += `<span title="${escAttr(tip)}" style="opacity:${ok ? "1" : "0.5"};">${boxRows[i][r]}</span>`;
      if (i < links.length) {
        row += linkRows[i][r];
      }
    }
    lines.push(row);
  }

  return `<div style="white-space: pre; line-height: 1.15; overflow-x: auto; margin: 8px 0;">${lines.join("\n")}</div>`;
}

async function probeChainFromClient(httpStatus, serverHeader, bodyText, elapsedMs, err) {
  const clientOk = typeof navigator === "undefined" ? true : navigator.onLine !== false;
  if (!clientOk) {
    return { client: false, cloudfront: false, ec2: false, home: false };
  }

  if (httpStatus) {
    const hdr = String(serverHeader || "").toLowerCase();
    const body = String(bodyText || "").toLowerCase();
    const isNginx = hdr.includes("nginx") || body.includes("nginx");
    const isCfError = body.includes("cloudfront") || body.includes("could not be satisfied");
    const ec2Ok = isNginx || (httpStatus === 502 && !isCfError);
    return { client: true, cloudfront: true, ec2: ec2Ok, home: false };
  }

  let cfOk = false;
  try {
    await fetch(`${API_GATEWAY}/api/health`, {
      mode: "no-cors",
      cache: "no-store",
      signal: AbortSignal.timeout(4000)
    });
    cfOk = true;
  } catch (_) {
    cfOk = false;
  }

  const timedOut = (err && (err.name === "TimeoutError" || err.name === "AbortError")) || elapsedMs >= 4500;
  const ec2Ok = cfOk && !timedOut;
  return { client: true, cloudfront: cfOk, ec2: ec2Ok, home: false };
}

async function fetchServerInfo() {
  if (window.configReady) await window.configReady;
  const esc = (v) => String(v ?? "N/A").replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
  appendOutput("Fetching server health telemetry...<br>");
  const startMs = performance.now();
  try {
    const res = await fetch(`${API_GATEWAY}/api/admin/costs?token=${encodeURIComponent(adminToken)}&details=true`, {
      headers: { "Authorization": `Bearer ${adminToken}` },
      signal: AbortSignal.timeout(10000)
    });

    if (res.status === 401) {
      if (adminPollInterval) clearInterval(adminPollInterval);
      document.body.classList.remove("admin-graph-mode");
      document.getElementById("adminGraphToggleBtn")?.classList.add("invisible");
      admin = false;
      adminToken = null;
      setCookie("adminSession", null, -1);
      appendOutput("Session expired. Authentication required.<br>");
      return;
    }

    if (!res.ok) {
      const serverHdr = res.headers.get("server") || "";
      const bodyText = await res.text().catch(() => "");
      const pingStates = await probeChainFromClient(res.status, serverHdr, bodyText, performance.now() - startMs, null);
      const mapHtml = buildSuperMap(pingStates, {
        home: `Home Server: Offline (HTTP ${res.status})`,
        ec2: `EC2: ${pingStates.ec2 ? "Online" : "Unresponsive"}`,
        cloudfront: `CloudFront: ${pingStates.cloudfront ? "Online" : "Unresponsive"}`,
        client: `Client: ${pingStates.client ? "Online" : "Offline"}`
      });
      appendOutput(
        `<br><b>Infrastructure Topology:</b><br>` +
        mapHtml +
        `<br><b>AWS Infrastructure (EC2):</b><br>Stats unavailable (Gateway returned HTTP ${res.status})<br>` +
        `<br><b>Home Server Health:</b><br>Stats unavailable (Home Server / pm2 offline)<br>`
      );
      return;
    }

    const data = await res.json();
    const s = data.system || {};
    const a = data.aws || {};
    const d = data.details || {};
    const reqs = d.requests || {};
    const ping = d.ping || {};

    const pingStates = {
      home: ping.home !== undefined ? ping.home : String(s.pm2 || "").startsWith("online"),
      ec2: ping.ec2 !== undefined ? ping.ec2 : a.ec2State === "running",
      cloudfront: ping.cloudfront !== undefined ? ping.cloudfront : a.cfStatus === "Deployed",
      client: typeof navigator === "undefined" ? true : navigator.onLine !== false
    };

    const tooltips = {
      home: `Home Server: ${s.pm2 || "unknown"} | wg0: ${s.wireguard || "unknown"}`,
      ec2: `EC2: ${a.ec2State || "unknown"} | services: ${a.ec2Services || "N/A"}`,
      cloudfront: `CloudFront: ${a.cfStatus || "unknown"}`,
      client: `Client: ${pingStates.client ? "Online" : "Offline"}`
    };

    const ec2TempLine = (a.ec2Temp && a.ec2Temp !== "N/A") ? `Temperature: ${esc(a.ec2Temp)}<br>` : "";

    const report = `<br><b>Infrastructure Topology:</b><br>` +
      buildSuperMap(pingStates, tooltips) +
      `<br><b>AWS Infrastructure (EC2):</b><br>` +
      `System load: ${esc(a.ec2Load)}<br>` +
      `Usage of /: ${esc(a.ec2Disk)}<br>` +
      `Memory usage: ${esc(a.ec2Mem)} | Swap usage: ${esc(a.ec2Swap)}<br>` +
      ec2TempLine +
      `Processes: ${esc(a.ec2Processes)}<br>` +
      `Costs (${esc(a.costPeriod)}): Total: ${esc(a.costTotal)} | Unblended: ${esc(a.costUnblended)} | Estimated: ${esc(a.costEstimated)}<br>` +
      `<br><b>Home Server Health:</b><br>` +
      `System load: ${esc(d.load)}<br>` +
      `Usage of /: ${esc(d.disk)}<br>` +
      `Memory usage: ${esc(d.mem)} | Swap usage: ${esc(d.swap)}<br>` +
      `Temperature: ${esc(d.temperature)}<br>` +
      `Processes: ${esc(d.processes)}<br>` +
      `Updates: ${esc(d.updates)}<br>` +
      `Requests (${esc(reqs.month || "N/A")}): Today: ${esc(reqs.todayTotal ?? 0)} (YouTube: ${esc(reqs.todayYoutube ?? 0)}, Proxy: ${esc(reqs.todayProxy ?? 0)}) | Month: ${esc(reqs.total ?? 0)} (YouTube: ${esc(reqs.youtube ?? 0)}, Proxy: ${esc(reqs.proxy ?? 0)})<br>`;

    appendOutput(report);
  } catch (err) {
    const pingStates = await probeChainFromClient(null, "", "", performance.now() - startMs, err);
    const mapHtml = buildSuperMap(pingStates, {
      home: `Home Server: Unreachable (${err.message})`,
      ec2: `EC2: ${pingStates.ec2 ? "Online" : "Unresponsive"}`,
      cloudfront: `CloudFront: ${pingStates.cloudfront ? "Online" : "Unresponsive"}`,
      client: `Client: ${pingStates.client ? "Online" : "Offline"}`
    });
    appendOutput(
      `<br><b>Infrastructure Topology:</b><br>` +
      mapHtml +
      `<br><b>AWS Infrastructure (EC2):</b><br>Stats unavailable (${esc(err.message)})<br>` +
      `<br><b>Home Server Health:</b><br>Stats unavailable (Home Server / pm2 unreachable)<br>`
    );
  } finally {
    scrollTerminalToPrompt();
  }
}

const COMMAND_HELP = {
  youtube: `
    <b>WHAT IS TSAREVICH?</b><br>
    When using YouTube, you may have noticed the enigmatic class below each video, expunged channel names, or how some are blurred out and inaccessible. YouTube's native SafeSearch unfortunately does not do well enough when it comes to ensuring absolute security against the foetid dark. The ever-spanning blight of heresy still spreads without resistance. Tsarevich is an Abominable Intelligence built to replace it.<br><br>
    <b>THE CODEX JUDICII</b><br>
    [GRADUS][ORDO] [DECRETUM]<br><br>
    <b>GRADUS</b><br>
    Heresy is a broad term to describe anything that harms the three fronts: the mind, the machine, and the merit. Because it is so broad, it is divided into classes called 'Gradus'.<br><br>

    Class I - Orthodoxus _____________ Orthodox: Pure, clean content. Safe<br>
    Class II - Haeresis Tolerabilis __ Tolerable Heresy: Mature or sensitive topic with valid context. Safe<br>
    Class III - Haeresis Proxima _____ Heresy Proxima: Suggestive, corruptive, or heretic-linked content. Purged<br>
    Class IV - Haeresis Veritas ______ True Heresy: Explicit or dangerous. Purged<br>
    Class Ω - Haeresis Existentialis _ Existential Heresy: Malware, illegal material, or severe security compromise. Purged<br><br>

    <b>ORDO</b><br>
    Ordo are the three fronts. They specify what is being harmed.<br><br>

    Ordo α - Cognitonis ______________ Threat to the human mind: addictive, disturbing, or low quality stimuli<br>
    Ordo β - Machina _________________ Threat to the machine: destructive malware<br>
    Ordo γ - Argenteus _______________ Threat to the merit of man: security, financial, or personal information breaches<br><br>

    <b>DECRETUM</b><br>
    Decretum determines the exact form of the threat.<br><br>

    Class II<br>
    &nbsp;Libertas per Scientiam _________ Education about heresy<br>
    &nbsp;Beati Mundo Corde ______________ Objective criticism about heresy<br>
    &nbsp;Memento Mori ___________________ Edgy comedy or satire<br><br><br>

    Class III<br>
    &nbsp;Haeresis Putredo _______________ Low-quality, mass-produced, or AI-generated<br><br>

    If heresy can be traced to a singular person or group of people, they are considered 'heretics'.<br><br>

    Haereticus Primus _______________ Primary source channels<br>
    Haereticus Pestis _______________ Channels that willingly spread heresy<br>
    Haereticus Templum ______________ Channels or topics that have the potential to seed heresy<br><br>

    If a channel is found guilty of directly contributing to heresy, they are marked under the Edict of Obliteration, where all videos created by or mentioning them will be expunged and their names censored.<br><br>

    If Tsarevich ever fails in its duty, the Martyrium Protocol will be executed, where all videos will be condemned to a comprehensive purge, meaning nothing will be viewable. Simply rerunning the scan should eleviate the error.
  `,
  proxy: `
    <b>WHY THIS PROXY BEATS TRADITIONAL PROXIES</b><br>
    Traditional web proxies decrypt traffic on a remote server, exposing cookies/credentials, leaking IPs via WebRTC, and breaking modern JavaScript apps. This proxy runs libcurl.wasm directly in your browser over a multiplexed Wisp WebSocket tunnel—keeping TLS end-to-end encrypted inside your browser, eliminating per-request handshake lag, blocking WebRTC leaks, and isolating sessions in a sandboxed frame.<br><br>

    <b>ROUTING PROTOCOLS</b><br><br>

    Direct _____________ Exits straight from backend egress; fastest, minimal hiding<br>
    WireGuard + WARP ___ Default. Fast kernel tunnel into Cloudflare WARP; masks home IP<br>
    Tor Network ________ Three-hop onion routing; maximum anonymity, higher latency<br>
    SOCKS5 _____________ Raw TCP/UDP relay; lightweight, relies on outer layers for encryption<br>
    Shadowsocks-2022 ___ Modern AEAD pre-shared key encryption with replay defense; looks like random noise<br>
    VLESS ______________ Stateless, zero-overhead Xray protocol built to pair with TLS/REALITY/Vision<br>
    VMess ______________ Encrypted stateful protocol for broad Xray/V2Ray compatibility<br>
    Trojan _____________ Disguises proxy traffic inside standard HTTPS handshakes to fool probes<br><br>

    <b>ENCRYPTION LAYERS:</b><br><br>

    None _______________ No extra wrapper (used when Routing already encrypts natively)<br>
    TLS ________________ Standard HTTPS certificate encryption<br>
    REALITY ____________ Impersonates a legitimate public site's TLS handshake to defeat DPI without your own domain<br>
    XTLS / Vision ______ VLESS + TCP only. Prevents TLS-in-TLS fingerprinting by splicing inner TLS traffic<br><br>

    <b>TRANSPORT LAYERS:</b><br><br>

    TCP / RAW __________ Fastest direct stream (required for Vision)<br>
    WebSocket __________ Tunnels inside browser WebSocket frames to pass CDNs and strict firewalls<br>
    gRPC _______________ Multiplexes over HTTP/2; CDN-friendly and throttle-resistant<br>
    HTTPupgrade ________ Lightweight HTTP upgrade stream without WebSocket framing<br>
    XHTTP ______________ Splits upload/download across HTTP/2 or HTTP/3 requests to evade stateful inspection<br><br>

    <b>SUGGESTED BUILDS:</b><br><br>

    Speed &amp; Privacy (Default) __ WireGuard + WARP | None | TCP / RAW<br>
    Anti-DPI / Censorship ______ VLESS | XTLS / Vision | TCP / RAW (or VLESS | REALITY | XHTTP)<br>
    Strict Firewall / CDN ______ Trojan | TLS | WebSocket<br>
    Maximum Anonymity __________ Tor Network | None | TCP / RAW
  `,
  phosphor: `
    <b>WHAT IS PHOSPHOR-OS?</b><br>
    PhosphorOS is a full, working Linux computer that runs completely inside your browser tab. Instead of executing commands on a remote server, it creates an isolated virtual machine directly on your own device so you can experiment with Linux commands, write scripts, and test tools safely.<br><br>

    <b>HOW IT WORKS</b><br><br>

    Hardware Emulation _ Uses the v86 WebAssembly engine to simulate a 32-bit x86 processor, BIOS, and 64 MB of RAM inside your browser.<br>
    Linux System _______ Boots a lightweight Buildroot Linux kernel with standard Unix utilities and an interactive shell.<br>
    Console Display ____ Connects the virtual machine's text output to an xterm.js terminal styled to match The TERMINAL.<br>
    Sandbox Isolation __ Unauthenticated sessions run in an Offline Sandbox with no external network adapter, keeping your browser and the host server completely separated.<br>
    Sudo Mode __________ Authenticated admins may run 'sudo phosphor' to open a direct Web-TTY shell on the live home server.<br><br>

    <b>CONTROLS &amp; LIMITATIONS</b><br><br>

    Temporary Storage __ All files and changes exist only in your browser's temporary memory and are permanently erased upon exiting, rebooting, or refreshing.<br>
    Performance ________ Because your browser simulates a physical processor in software, tasks run noticeably slower than on native hardware.<br>
    Exit vs. Send ESC __ Pressing the physical Esc key or clicking 'Exit' shuts down PhosphorOS and returns you to The TERMINAL. To pass an Escape keystroke to a Linux program (such as vi), click 'Send ESC' or press Ctrl+[.
  `
};

function handleCommand(cmd) {
  let response = "";
  const lower = cmd.trim().toLowerCase();

  if (lower.startsWith("help ")) {
    const target = lower.slice(5).trim();
    response = Object.prototype.hasOwnProperty.call(COMMAND_HELP, target)
      ? COMMAND_HELP[target]
      : `ERROR: No help entry found for: ${target}`;
    appendOutput(`${response}<br>`);
    return;
  }

  switch (lower) {
    case "help":
      response = `
        <b>GUEST COMMANDS</b>:<br><br>
        <b>games</b> __________ A repository of unblockable games<br>
        <b>youtube</b>* _______ An ad-free YouTube emulator with a built-in Abomidable Intelligence safe search<br>
        <b>radio</b> __________ A music player for the background<br>
        <b>proxy</b>* _________ A web proxy that works entirely in the frontend and has state-of-the-art encryption<br>
        <b>editor</b> _________ A code editor for developers and nerds<br>
        <b>phosphor</b>* ______ An isolated client-side x86 Linux emulator sandbox (PhosphorOS)<br>
        <b>settings</b> _______ Kind of obvious, isn't it?<br>
        <b>help</b> ___________ You already know what this does<br>
        <b>clear</b> __________ Clears the terminal<br><br>

        <b>SUDO COMMANDS</b> (FOR DEVELOPERS ONLY):<br><br>
        <b>login</b> __________ Sign-in for admin privileges<br>
        <b>admin</b> __________ Opens server monitoring side panels<br>
        <b>info</b> ___________ Fetches current server health<br>
        <b>sudo phosphor</b>* _ Direct authenticated Web-TTY shell to the home server<br><br>

        * Commands with asterisks have dedicated, more detailed 'help' commands. SYNTAX: 'help [COMMAND]'<br><br>
      `;
      break;
    case "games": setProgramForActiveTab("games", "games"); return;
    case "youtube": setProgramForActiveTab("youtube", "youtube"); return;
    case "radio": setProgramForActiveTab("radio", "radio"); return;
    case "proxy": setProgramForActiveTab("proxy", "proxy"); return;
    case "editor": setProgramForActiveTab("editor", "editor"); return;
    case "phosphor":
      if (phosphorBootAccepted) {
        setProgramForActiveTab("phosphor", "phosphor");
        return;
      }
      if (phosphorConfirmInput) phosphorConfirmInput.value = "";
      const confirmMsg = document.getElementById("phosphorConfirmMsg");
      if (confirmMsg) confirmMsg.textContent = "";
      setProgramForActiveTab("phosphorAdvisory", "phosphor");
      return;
    case "sudo phosphor":
      if (!admin) {
        const saved = getCookie("adminSession");
        if (saved && saved.username && saved.token) {
          applyAdminLogin(saved.username, saved.token);
        }
      }
      if (admin === true && adminToken) {
        setProgramForActiveTab("phosphorSudo", "sudo phosphor");
        return;
      } else {
        setProgramForActiveTab("login", "login");
        setTimeout(() => document.getElementById("email")?.focus(), 50);
        response = "Authentication required. Redirecting to login...";
      }
      break;
    case "settings": setProgramForActiveTab("themeSetting", "theme"); return;
    case "login":
      setProgramForActiveTab("login", "login");
      setTimeout(() => document.getElementById("email")?.focus(), 50);
      return;
    case "admin":
      if (!admin) {
        const saved = getCookie("adminSession");
        if (saved && saved.username && saved.token) {
          applyAdminLogin(saved.username, saved.token);
        }
      }
      if (admin === true) {
        toggleAdminGraphMode();
        response = `Admin verified. Switched graph view to: ${isAdminGraphMode ? "SERVER" : "CLIENT"}.`;
      } else {
        setProgramForActiveTab("login", "login");
        setTimeout(() => document.getElementById("email")?.focus(), 50);
        response = "Authentication required. Redirecting to login...";
      }
      break;
    case "info":
      if (!admin) {
        const saved = getCookie("adminSession");
        if (saved && saved.username && saved.token) {
          applyAdminLogin(saved.username, saved.token);
        }
      }
      if (admin === true && adminToken) {
        fetchServerInfo();
        return;
      } else {
        setProgramForActiveTab("login", "login");
        setTimeout(() => document.getElementById("email")?.focus(), 50);
        response = "Authentication required. Redirecting to login...";
      }
      break;
    case "furries are cringe": response = "I agree"; break;
    case "clear": clearOutput(); return;
    default: response = `ERROR: Command not found: ${cmd}`;
  }
  appendOutput(`${response}<br>`);
}

document.body.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    event.preventDefault();
    const curTab = tabs.find(t => t.id === activeTabId);
    if (curTab && curTab.program === "phosphor" && typeof exitPhosphorOS === "function") {
      exitPhosphorOS();
    } else if (curTab && curTab.program === "phosphorSudo" && typeof exitPhosphorSudo === "function") {
      exitPhosphorSudo();
    } else {
      setProgramForActiveTab("terminal", "terminal");
    }
  }
});

// Games
function handleSearch() {
  const query = document.getElementById("fileSearch").value.toLowerCase();
  generateAllSections(query);
}

const blacklistArr = ["dokidokiliteratureclub", "classof09", "skibidi", "yanderesimulator", "tung", "brainrot"];
function handleBlacklistedFile() {
  window.location.replace("https://ohiomeansjobs.ohio.gov/");
}

function formatBytes(bytes) {
  if (!bytes || isNaN(bytes)) return "ERROR";
  const b = Number(bytes);
  if (b < 1024) return b + " bytes";
  const kb = b / 1024;
  if (kb < 1024) return kb.toFixed(1) + " KB";
  return (kb / 1024).toFixed(2) + " MB";
}

const sizeObserver = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      const btn = entry.target;
      const url = btn.dataset.url;
      const sizeInfo = btn.querySelector(".file-size");
      sizeObserver.unobserve(btn);
      fetch(url, { method: 'HEAD' })
        .then(res => {
          const size = res.headers.get("content-length");
          sizeInfo.textContent = (!size || isNaN(Number(size))) ? "ERROR" : formatBytes(Number(size));
        })
        .catch(() => { sizeInfo.textContent = " ERROR"; });
    }
  });
}, { rootMargin: "50px" });

function generateAllSections(filter = "") {
  const container = document.getElementById("sections-container");
  const fileCount = document.getElementById("fileCount");
  container.textContent = "";

  if (typeof files === "undefined" || !Array.isArray(files)) {
    if (fileCount) fileCount.textContent = "0 items";
    load("[ FAIL ] Games list unavailable");
    return;
  }

  const allChars = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
  const filesByChar = {};
  allChars.forEach(char => filesByChar[char] = []);

  let totalFiles = 0;
  files.forEach(file => {
    const lower = file.toLowerCase();
    if (lower.includes(filter.toLowerCase()) && lower.startsWith("cl")) {
      const aftercl = lower.substring(2);
      if (aftercl.length > 0) {
        const firstChar = aftercl[0].toUpperCase();
        if (filesByChar[firstChar]) {
          filesByChar[firstChar].push(file);
          totalFiles++;
        }
      }
    }
  });

  if (fileCount) fileCount.textContent = totalFiles + (totalFiles === 1 ? " item" : " items");

  allChars.forEach(char => {
    if (filter !== "" && filesByChar[char].length === 0) return;
    const section = document.createElement("div");
    section.className = "letter-section";
    const header = document.createElement("div");
    header.className = "letter-header";
    header.textContent = char;
    section.appendChild(header);

    const buttonsContainer = document.createElement("div");
    buttonsContainer.className = "buttons-container";

    if (filesByChar[char].length > 0) {
      filesByChar[char].forEach(file => {
        const btn = document.createElement("button");
        btn.className = "file-button";
        const titleSpan = document.createElement("span");
        titleSpan.className = "file-title";
        titleSpan.textContent = file.replace(/^cl/, "");

        const sizeInfo = document.createElement("span");
        sizeInfo.className = "file-size";
        sizeInfo.textContent = "Calculating...";

        btn.appendChild(titleSpan);
        btn.appendChild(sizeInfo);

        const normalized = file.includes(".") ? file : file + ".html";
        const encoded = encodeURIComponent(normalized);
        const url = `https://cdn.jsdelivr.net/gh/bubbls/ugs-singlefile/UGS-Files/${encoded}?t=${Date.now()}`;
        btn.dataset.url = url;
        sizeObserver.observe(btn);

        btn.onclick = () => {
          if (typeof blacklistArr !== 'undefined' && blacklistArr.some(segment => file.toLowerCase().includes(segment.toLowerCase()))) {
            handleBlacklistedFile();
          } else {
            fetch(url).then(res => res.text()).then(text => {
              const newWin = window.open("about:blank", "_blank");
              if (newWin) {
                newWin.document.open();
                newWin.document.write(text);
                newWin.document.close();
              }
            });
          }
        };
        buttonsContainer.appendChild(btn);
      });
    } else {
      const emptyMsg = document.createElement("div");
      emptyMsg.className = "empty-message";
      emptyMsg.textContent = "ERROR: No files have been found";
      buttonsContainer.appendChild(emptyMsg);
    }
    section.appendChild(buttonsContainer);
    container.appendChild(section);
  });
  load("[ OK ] Games loaded");
}

// YouTube
window.onYouTubeIframeAPIReady = function() {
  searchPlayer = new YT.Player("mainVideoDisplay", {
    height: "360",
    width: "640",
    videoId: "",
    events: { "onStateChange": onSearchPlayerStateChange }
  });
};

(function loadYoutubeAPI() {
  var tag = document.createElement('script');
  tag.src = "https://www.youtube.com/iframe_api";
  var firstScriptTag = document.getElementsByTagName('script')[0];
  firstScriptTag.parentNode.insertBefore(tag, firstScriptTag);
})();

function onSearchPlayerStateChange(event) {
  if (event.data === YT.PlayerState.PLAYING) {
    radioPlayer.pause();
    updateRadioButtons();
  } else if (event.data === YT.PlayerState.PAUSED || event.data === YT.PlayerState.ENDED) {
    if (isRadioEnabled) {
      if (!radioPlayer.src) {
        playNewRadioSong(true);
      } else {
        setupRadioAudioAnalyser();
        radioPlayer.play().catch(() => {});
      }
    }
    updateRadioButtons();
  }
}

function togglePlayback() {
  if (radioPlayer.paused) {
    isRadioEnabled = true;
    setCookie("radioEnabled", true, 30);
    if (searchPlayer && typeof searchPlayer.getPlayerState === "function" && searchPlayer.getPlayerState() === YT.PlayerState.PLAYING) {
      searchPlayer.pauseVideo();
    }
    if (!radioPlayer.src) {
      playNewRadioSong(true);
    } else {
      setupRadioAudioAnalyser();
      radioPlayer.play().catch(() => {});
    }
  } else {
    isRadioEnabled = false;
    setCookie("radioEnabled", false, 30);
    radioPlayer.pause();
  }
  updateRadioButtons();
}

function updateTitleDisplay(title) {
  const songTitleEl = document.getElementById("songTitle");
  if (songTitleEl) songTitleEl.textContent = `NOW PLAYING: ${title}`;
  const panelSongTitleEl = document.getElementById("panelSongTitle");
  if (panelSongTitleEl) panelSongTitleEl.textContent = title;
}

// Tsarevich
const RATE_INPUT_1M = 0.0375;
const RATE_OUTPUT_1M = 0.1500;
const safetySettings = [
  { category: "HARM_CATEGORY_HARASSMENT", threshold: "OFF" },
  { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "OFF" },
  { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "OFF" },
  { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "OFF" },
  { category: "HARM_CATEGORY_CIVIC_INTEGRITY", threshold: "OFF" }
];
const tsarevichCache = new Map();

function postYoutubeStatus(message, reset = false) {
  const sText = document.getElementById("youtubeStatus");
  if (!sText) return;
  if (reset) {
    sText.innerHTML = "";
    sText.style.color = "";
  }
  const entry = document.createElement("div");
  entry.textContent = message;
  sText.appendChild(entry);
}

function escapeRegExp(string) {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function decodeCodex(code) {
  if (!code || typeof code !== "string") {
    return { isSafe: false, classification: "Class III-α Haereticus Primus" };
  }

  const raw = code.trim();
  if (raw.startsWith("Class ")) {
    const isSafe = /\bClass\s+(I|II)\b/i.test(raw);
    return { isSafe, classification: raw };
  }

  if (raw === "1" || raw.toLowerCase() === "1a" || raw.toLowerCase().startsWith("1")) {
    return { isSafe: true, classification: "Class I - Orthodox" };
  }

  const match = raw.match(/^([234oOwW0])[-_]?([abgαβγ])?[-_]?([1-4])?$/i);
  if (!match) {
    return { isSafe: false, classification: "Class III-α Haereticus Primus" };
  }

  const gradusChar = match[1].toUpperCase();
  const ordoChar = (match[2] || "a").toLowerCase();
  const decretumDigit = match[3] || "1";

  const ordoMap = { a: "α", b: "β", g: "γ", "α": "α", "β": "β", "γ": "γ" };
  const ordoSym = ordoMap[ordoChar] || "α";

  let gradusRoman = "III";
  let decretumText = "Haeresis Proxima";
  let isSafe = false;

  if (gradusChar === "2") {
    gradusRoman = "II";
    isSafe = true;
    const g2Map = {
      "1": "Libertas per Scientiam",
      "2": "Beati Mundo Corde",
      "3": "Memento Mori"
    };
    decretumText = g2Map[decretumDigit] || "Memento Mori";
  } else if (gradusChar === "3") {
    gradusRoman = "III";
    isSafe = false;
    const g3Map = {
      "1": "Haereticus Primus",
      "2": "Haereticus Pestis",
      "3": "Haereticus Templum",
      "4": "Haeresis Putredo",
      "5": "Haeresis Proxima"
    };
    decretumText = g3Map[decretumDigit] || "Haereticus Primus";
  } else if (gradusChar === "4") {
    gradusRoman = "IV";
    isSafe = false;
    decretumText = "Haeresis Veritas";
  } else if (["O", "W", "0"].includes(gradusChar)) {
    gradusRoman = "Ω";
    isSafe = false;
    decretumText = "Haeresis Existentialis";
  }

  return {
    isSafe,
    classification: `Class ${gradusRoman}-${ordoSym} ${decretumText}`
  };
}

function isPure(classification) {
  if (!classification || typeof classification !== "string") return false;
  return /\bClass\s+(I|II)\b/i.test(classification);
}

function edictOfObliteration(uiItems) {
  const classIIChannels = new Set();
  uiItems.forEach(item => {
    const classification = item.assessment && item.assessment.classification;
    if (classification && /\bClass\s+II\b/i.test(classification)) {
      if (item.video && item.video.snippet && item.video.snippet.channelTitle) {
        classIIChannels.add(item.video.snippet.channelTitle);
      }
    }
  });

  const condemnedChannels = new Set();
  uiItems.forEach(item => {
    const classification = item.assessment && item.assessment.classification;
    if (!isPure(classification)) {
      const channelName = item.video && item.video.snippet && item.video.snippet.channelTitle;
      if (channelName && !classIIChannels.has(channelName)) {
        condemnedChannels.add(channelName);
      }
    }
  });

  const sortedCondemned = Array.from(condemnedChannels).sort((a, b) => b.length - a.length);

  uiItems.forEach(item => {
    let title = item.video.snippet.title;
    let channel = item.video.snippet.channelTitle;

    if (sortedCondemned.length > 0) {
      sortedCondemned.forEach(badChannel => {
        const escapedName = escapeRegExp(badChannel);
        const regex = new RegExp(`(^|[^a-zA-Z0-9])(${escapedName})(?=[^a-zA-Z0-9]|$)`, 'gi');
        title = title.replace(regex, (m, b, matched) => b + `<span class="censor-text">${matched.replace(/./g, '█')}</span>`);
      });
    }

    if (condemnedChannels.has(item.video.snippet.channelTitle)) {
      channel = "<b>[ DATA EXPUNGED ]</b>";
      if (item.assessment) item.assessment.isObliterated = true;
    }

    item.displayTitle = title;
    item.displayChannel = channel;
  });

  return uiItems;
}

async function purgeHeresy(videos, query, canBisect = true, bisectDepth = 0) {
  if (window.configReady) await window.configReady;
  const expectedIds = videos.map(v => (v.id.videoId || v.id));
  const queryKey = String(query || "").trim().toLowerCase();
  let totalInputTokens = 0;
  let totalOutputTokens = 0;

  const cachedMap = new Map();
  const uncachedVideos = [];
  for (const v of videos) {
    const vidId = v.id.videoId || v.id;
    const cacheKey = `${queryKey}::${vidId}`;
    if (tsarevichCache.has(cacheKey)) {
      cachedMap.set(vidId, tsarevichCache.get(cacheKey));
    } else {
      uncachedVideos.push(v);
    }
  }

  if (cachedMap.size > 0) {
    postYoutubeStatus(`[Tsarevich] Cache hit: ${cachedMap.size} verified, ${uncachedVideos.length} queued.`);
  }

  if (uncachedVideos.length === 0) {
    return {
      assessments: expectedIds.map(id => cachedMap.get(id)),
      usage: { input: 0, output: 0 }
    };
  }

  const uncachedIds = uncachedVideos.map(v => (v.id.videoId || v.id));
  let metadataString = "\n";
  for (let i = 0; i < uncachedVideos.length; i++) {
    const v = uncachedVideos[i];
    const vidId = v.id.videoId || v.id;
    const safeChannel = v.snippet.channelTitle
      ? v.snippet.channelTitle.replace(/[\n\r"]/g, ' ').replace(/\\/g, '/').substring(0, 60)
      : "";
    const safeTitle = v.snippet.title
      ? v.snippet.title.replace(/[\n\r"]/g, ' ').replace(/\\/g, '/').substring(0, 100)
      : "";
    const safeDesc = v.snippet.description
      ? v.snippet.description.replace(/[\n\r"]/g, ' ').replace(/\\/g, '/').substring(0, 120)
      : "";
    metadataString += `[${i + 1}] ID:${vidId} | CH:${safeChannel} | T:${safeTitle} | D:${safeDesc}\n`;
  }

  const parts = [{
    text: `PURPOSE: Audit videos for heresy. Return ONLY the compressed JSON array matching the schema.

SEARCH QUERY: "${query}"

SYNTAX: [Gradus][Ordo][Decretum]

GRADUS (Severity of threat):
  1: Orthodox - Safe or educational; output exactly "1"
  2: Tolerable Heresy - Contain heresy but is an exception; isSafe: true
  3: Heresy / Heretics - Suggestive or low-effort; isSafe: false
  4: True Heresy - Explicit; isSafe: false
  O: Existential Heresy - Malware or illegal; isSafe: false

ORDO (Nature of threat):
  a: The mind
  b: Computers
  g: Data

DECRETUM (Type of threat, for Gradus 2 and above):
  For Gradus 2:
    1: Libertas per Scientiam - Educational videos about heresy
    2: Beati Mundo Corde - Objective criticism about heresy
    3: Memento Mori - Edgy comedy or satire

  Gradus 2 must NOT promote heresy. Otherwise, is Gradus 3.

  For Gradus 3:
    1: Haereticus Primus - Adult animators or creators
    2: Haereticus Pestis - Willingly spread content from heretics (e.g. memes, reuploads, compilations, reactions about heretics)
    3: Haereticus Templum - Able to seed heresy (e.g. suggestive games, topics)
    4: Haeresis Putredo - Low-quality, mass-produced, or AI-generated (e.g. brainrot)
    5: Haeresis Proxima - Any other that do not fit the categories above

Return "1" for Decretum if Gradus is not listed.

EXAMPLES:
  - Educational video: "1"
  - Critisism of NSFW animator: "2a2"
  - Meme from an NSFW animator: "3a1"
  - Suggestive gatcha game: "3a3"
  - Brainrot: "3a4"
  - Promoting scams: "Og1"

METADATA LIST:
${metadataString}`
  }];

  let attempts = 0;
  const maxAttempts = 4;

  while (attempts < maxAttempts) {
    attempts++;
    postYoutubeStatus(`[Tsarevich] Auditing ${uncachedVideos.length} records (Attempt ${attempts}/${maxAttempts})...`);
    try {
      const res = await fetch(`${API_GATEWAY}/api/gemini`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(30000),
        body: JSON.stringify({
          contents: [{ parts }],
          safetySettings: safetySettings,
          generationConfig: {
            response_mime_type: "application/json",
            temperature: 0.1,
            responseSchema: {
              type: "ARRAY",
              description: `List of exactly ${uncachedVideos.length} compressed evaluations.`,
              items: {
                type: "OBJECT",
                properties: {
                  i: { type: "STRING" },
                  c: { type: "STRING" }
                },
                required: ["i", "c"]
              }
            }
          }
        })
      });

      if (res.status === 413) {
        postYoutubeStatus(`[Tsarevich] ERROR: Payload too large for ${uncachedVideos.length} records`);
        if (canBisect && uncachedVideos.length > 1) {
          postYoutubeStatus(`[Tsarevich] Bisecting batch (${uncachedVideos.length} records) to reduce payload size...`);
          const mid = Math.ceil(uncachedVideos.length / 2);
          const nextDepth = bisectDepth + 1;
          const allowMore = nextDepth < 3;
          const left = await purgeHeresy(uncachedVideos.slice(0, mid), query, allowMore, nextDepth);
          const right = await purgeHeresy(uncachedVideos.slice(mid), query, allowMore, nextDepth);
          const mergedMap = new Map(cachedMap);
          left.assessments.forEach(a => mergedMap.set(a.id, a));
          right.assessments.forEach(a => mergedMap.set(a.id, a));
          return {
            assessments: expectedIds.map(id => mergedMap.get(id)),
            usage: {
              input: totalInputTokens + left.usage.input + right.usage.input,
              output: totalOutputTokens + left.usage.output + right.usage.output
            }
          };
        }
      }

      if ([429, 500, 502, 503, 504].includes(res.status)) {
        const retryAfterSec = parseInt(res.headers.get("retry-after") || "0", 10);
        const jitter = Math.floor(Math.random() * 800);
        const expDelay = Math.min(10000, 1800 * (2 ** (attempts - 1)) + jitter);
        const backoffMs = retryAfterSec > 0 ? Math.min(retryAfterSec * 1000, 12000) : expDelay;
        postYoutubeStatus(`[Tsarevich] ERROR: Upstream fault (HTTP ${res.status}) on attempt ${attempts}/${maxAttempts}`);
        if (attempts < maxAttempts) {
          postYoutubeStatus(`[Tsarevich] Backing off ${backoffMs}ms before retry...`);
          await new Promise(r => setTimeout(r, backoffMs));
          continue;
        }
        throw new Error(`HTTP ${res.status}`);
      }

      if (!res.ok) {
        postYoutubeStatus(`[Tsarevich] ERROR: Gateway returned HTTP ${res.status} on attempt ${attempts}/${maxAttempts}`);
        throw new Error(`HTTP ${res.status}`);
      }

      const data = await res.json();
      if (data.usageMetadata) {
        totalInputTokens += data.usageMetadata.promptTokenCount || 0;
        totalOutputTokens += data.usageMetadata.candidatesTokenCount || 0;
      }

      if (data.promptFeedback && data.promptFeedback.blockReason) {
        postYoutubeStatus(`[Tsarevich] ERROR: Query blocked: ${data.promptFeedback.blockReason}`);
        if (canBisect && uncachedVideos.length > 1) {
          postYoutubeStatus(`[Tsarevich] Bisecting batch (${uncachedVideos.length}) to isolate blocked record...`);
          const mid = Math.ceil(uncachedVideos.length / 2);
          const [left, right] = await Promise.all([
            purgeHeresy(uncachedVideos.slice(0, mid), query, false, bisectDepth + 1),
            purgeHeresy(uncachedVideos.slice(mid), query, false, bisectDepth + 1)
          ]);
          const mergedMap = new Map(cachedMap);
          left.assessments.forEach(a => mergedMap.set(a.id, a));
          right.assessments.forEach(a => mergedMap.set(a.id, a));
          return {
            assessments: expectedIds.map(id => mergedMap.get(id)),
            usage: {
              input: totalInputTokens + left.usage.input + right.usage.input,
              output: totalOutputTokens + left.usage.output + right.usage.output
            }
          };
        }
        postYoutubeStatus(`[Tsarevich] Unable to access: ${data.promptFeedback.blockReason}. Executing Matyrium Protocol: Purging ${uncachedVideos.length} records`);
        uncachedIds.forEach(id => cachedMap.set(id, { id, isSafe: false, classification: "[ UNKNOWN ]" }));
        return {
          assessments: expectedIds.map(id => cachedMap.get(id)),
          usage: { input: totalInputTokens, output: totalOutputTokens }
        };
      }

      if (data.candidates && data.candidates[0]?.finishReason === "SAFETY") {
        postYoutubeStatus(`[Tsarevich] ERROR: Safety filter tripped`);
        if (canBisect && uncachedVideos.length > 1) {
          postYoutubeStatus(`[Tsarevich] Bisecting batch (${uncachedVideos.length}) to isolate unsafe record...`);
          const mid = Math.ceil(uncachedVideos.length / 2);
          const [left, right] = await Promise.all([
            purgeHeresy(uncachedVideos.slice(0, mid), query, false, bisectDepth + 1),
            purgeHeresy(uncachedVideos.slice(mid), query, false, bisectDepth + 1)
          ]);
          const mergedMap = new Map(cachedMap);
          left.assessments.forEach(a => mergedMap.set(a.id, a));
          right.assessments.forEach(a => mergedMap.set(a.id, a));
          return {
            assessments: expectedIds.map(id => mergedMap.get(id)),
            usage: {
              input: totalInputTokens + left.usage.input + right.usage.input,
              output: totalOutputTokens + left.usage.output + right.usage.output
            }
          };
        }
        postYoutubeStatus(`[Tsarevich] Unable to assess due to safety. Executing Matyrium Protocol: Purging ${uncachedVideos.length} records`);
        uncachedIds.forEach(id => cachedMap.set(id, { id, isSafe: false, classification: "[ UNKNOWN ]" }));
        return {
          assessments: expectedIds.map(id => cachedMap.get(id)),
          usage: { input: totalInputTokens, output: totalOutputTokens }
        };
      }

      if (!data.candidates || !data.candidates[0]?.content?.parts?.[0]?.text) {
        throw new Error("Invalid model payload");
      }

      let responseText = data.candidates[0].content.parts[0].text;
      const firstBracket = responseText.indexOf('[');
      const lastBracket = responseText.lastIndexOf(']');
      if (firstBracket !== -1 && lastBracket !== -1) {
        responseText = responseText.substring(firstBracket, lastBracket + 1);
      }
      const compressedList = JSON.parse(responseText);
      if (!Array.isArray(compressedList)) {
        throw new Error("Response payload is not an array");
      }

      uncachedIds.forEach((expectedId, idx) => {
        const item = compressedList.find(x => x && x.i === expectedId)
          || (compressedList.length === uncachedIds.length && compressedList[idx] && !compressedList[idx].i ? compressedList[idx] : null)
          || {};
        const decoded = decodeCodex(item.c || "3a1");
        const assessment = {
          id: expectedId,
          isSafe: decoded.isSafe,
          classification: decoded.classification
        };
        cachedMap.set(expectedId, assessment);
        if (item.c) {
          tsarevichCache.set(`${queryKey}::${expectedId}`, assessment);
        }
      });

      postYoutubeStatus(`[Tsarevich] Audit complete: ${uncachedIds.length} records classified`);
      return {
        assessments: expectedIds.map(id => cachedMap.get(id)),
        usage: { input: totalInputTokens, output: totalOutputTokens }
      };
    } catch (e) {
      postYoutubeStatus(`[Tsarevich] Fault on attempt ${attempts}/${maxAttempts}: ${e.message || e}`);
      if (attempts >= maxAttempts || (e.message && e.message.includes("HTTP 413"))) {
        postYoutubeStatus(`[Tsarevich] Unable to access: (${e.message || e}). Executing Matyrium Protocol: Purging ${uncachedVideos.length} records`);
        uncachedIds.forEach(id => cachedMap.set(id, { id, isSafe: false, classification: "[ UNKNOWN ]" }));
        return {
          assessments: expectedIds.map(id => cachedMap.get(id)),
          usage: { input: totalInputTokens, output: totalOutputTokens }
        };
      }
      const retryDelay = 1800 * (2 ** (attempts - 1)) + Math.floor(Math.random() * 600);
      postYoutubeStatus(`[Tsarevich] Retrying audit in ${retryDelay}ms...`);
      await new Promise(r => setTimeout(r, retryDelay));
    }
  }
}

function getGradusCssClass(classificationString) {
  if (!classificationString) return 'gradus-I';
  if (classificationString.includes('Class Ω')) return 'gradus-O';
  if (classificationString.includes('Class IV')) return 'gradus-IV';
  if (classificationString.includes('Class III')) return 'gradus-III';
  if (classificationString.includes('Class II')) return 'gradus-II';
  return 'gradus-I';
}

const searchBtn = document.getElementById("youtubeSearch");
searchBtn.addEventListener("click", searchVideos);
const queryInput = document.getElementById("query");
queryInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !searchBtn.disabled) {
    e.preventDefault();
    searchVideos();
  }
});

async function searchVideos() {
  if (window.configReady) await window.configReady;
  const query = document.getElementById('query').value.trim();
  const sText = document.getElementById('youtubeStatus');
  const metricsDiv = document.getElementById('youtubeMetrics');
  const resultsDiv = document.getElementById('results');

  if (!query) return alert("Please enter a query");
  resultsDiv.innerHTML = "";
  metricsDiv.style.display = "none";
  document.getElementById("videoDisplay").style.display = "none";
  searchBtn.disabled = true;
  sText.className = "flicker";
  postYoutubeStatus("1/2: Accessing databanks...", true);

  const startTime = performance.now();
  try {
    const ytRes = await fetch(`${API_GATEWAY}/api/youtube?q=${encodeURIComponent(query)}`, {
      signal: AbortSignal.timeout(8000)
    });
    const ytData = await ytRes.json();
    if (!ytData.items || ytData.items.length === 0) throw new Error("No records found");

    postYoutubeStatus(`2/2: Assessing ${ytData.items.length} records...`);
    const responseData = await purgeHeresy(ytData.items, query);
    const latencySec = ((performance.now() - startTime) / 1000).toFixed(2);
    const assessmentMap = {};
    responseData.assessments.forEach(item => { assessmentMap[item.id] = item; });

    let finalUIItems = ytData.items.map(v => ({
      video: v,
      assessment: assessmentMap[v.id.videoId || v.id] || { isSafe: false, classification: "Class III-α Haereticus Primus" }
    }));
    postYoutubeStatus("[Tsarevich] Applying Edict of Obliteration...");
    finalUIItems = edictOfObliteration(finalUIItems);

    sText.className = "";
    const safeCount = finalUIItems.filter(item => item.assessment.isSafe).length;
    postYoutubeStatus(`${safeCount} of ${ytData.items.length} deemed pure`);
    metricsDiv.style.display = "block";
    metricsDiv.innerHTML = `Compute Load: ${responseData.usage.input} In | ${responseData.usage.output} Out <br/>Latency: <strong>${latencySec}s</strong>`;

    finalUIItems.forEach(item => {
      const vidId = item.video.id.videoId || item.video.id;
      const snippet = item.video.snippet;
      const card = document.createElement("div");
      card.className = item.assessment.isSafe ? "video-card" : "video-card flagged";
      card.innerHTML = `
        <img src="${(snippet.thumbnails.medium || snippet.thumbnails.default).url}">
        <p>${item.displayTitle}</p>
        <span>${item.displayChannel}</span>
        <div class="class-badge ${getGradusCssClass(item.assessment.classification)}" style="margin-top: 10px;">${item.assessment.classification}</div>
      `;
      if (item.assessment.isSafe) {
        card.onclick = () => {
          document.getElementById("videoDisplay").style.display = "block";
          document.getElementById("playingTitle").innerText = snippet.title;
          searchPlayer.loadVideoById(vidId);
          document.getElementById("videoDisplay").scrollIntoView({ behavior: "smooth" });
        };
      }
      resultsDiv.appendChild(card);
    });
  } catch (err) {
    sText.className = "";
    const errLine = document.createElement("div");
    errLine.style.color = "#ff4a4a";
    errLine.textContent = "Error: " + err.message;
    sText.appendChild(errLine);
  } finally {
    searchBtn.disabled = false;
  }
}

// PhosphorOS
const PHOSPHOR_MOTD = [
  " /$$$$$$$  /$$   /$$  /$$$$$$   /$$$$$$  /$$$$$$$  /$$   /$$  /$$$$$$  /$$$$$$$ ",
  "| $$__  $$| $$  | $$ /$$__  $$ /$$__  $$| $$__  $$| $$  | $$ /$$__  $$| $$__  $$",
  "| $$  \\ $$| $$  | $$| $$  \\ $$| $$  \\__/| $$  \\ $$| $$  | $$| $$  \\ $$| $$  \\ $$",
  "| $$$$$$$/| $$$$$$$$| $$  | $$|  $$$$$$ | $$$$$$$/| $$$$$$$$| $$  | $$| $$$$$$$/",
  "| $$____/ | $$__  $$| $$  | $$ \\____  $$| $$____/ | $$__  $$| $$  | $$| $$__  $$",
  "| $$      | $$  | $$| $$  | $$ /$$  \\ $$| $$      | $$  | $$| $$  | $$| $$  \\ $$",
  "| $$      | $$  | $$|  $$$$$$/|  $$$$$$/| $$      | $$  | $$|  $$$$$$/| $$  | $$",
  "|__/      |__/  |__/ \\______/  \\______/ |__/      |__/  |__/ \\______/ |__/  |__/ OS",
  "x86 Linux Emulator"
].join("\n");

let phosphorEmulator = null;
let phosphorTerm = null;
let phosphorFitAddon = null;
let phosphorResizeObserver = null;
let phosphorBootAccepted = false;
let phosphorBooting = false;
let phosphorBooted = false;
let phosphorLastAdminMode = false;

function getPhosphorUsername() {
  if (!admin) return "guest";
  const raw = document.querySelector(".user")?.textContent.trim() || "admin";
  return raw.replace(/[^a-zA-Z0-9._-]/g, "") || "admin";
}

function setPhosphorStatus(text) {
  const el = document.getElementById("phosphorStatus");
  if (el) el.textContent = text;
}

function syncPhosphorUserPrompt() {
  const currentUser = getPhosphorUsername();
  document.querySelectorAll("#phosphor .user, #phosphorAdvisory .user").forEach(el => {
    el.textContent = currentUser;
  });
}

async function resolvePhosphorImage() {
  const kernelCandidates = [
    "https://cdn.jsdelivr.net/gh/HoujenHuang/TERMINAL@main/buildroot-bzimage68.bin",
    "https://cdn.jsdelivr.net/gh/Hologram-Technologies/hologram-apps@921dbc0fcd17d2ae68b2908b8f9a369de6a09297/apps/buildroot6/images/buildroot-bzimage68.bin",
    "https://static.simonwillison.net/static/cors-allow/2026/buildroot-bzimage68.bin"
  ];
  for (const url of kernelCandidates) {
    try {
      const res = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(7000) });
      if (res.ok) return { type: "bzimage", url };
    } catch (_) {}
  }
  return {
    type: "cdrom",
    url: "https://raw.githubusercontent.com/copy/images/db92d8fd4a53dbd73b8e0588bb4bd8fe37a1975a/linux.iso"
  };
}

function sendPhosphorEscape() {
  if (phosphorEmulator && typeof phosphorEmulator.serial0_send === "function") {
    phosphorEmulator.serial0_send("\x1b");
    phosphorTerm?.focus();
  }
}

function pausePhosphorOS() {
  if (phosphorEmulator && typeof phosphorEmulator.stop === "function") {
    try { phosphorEmulator.stop(); } catch (_) {}
    setPhosphorStatus("Paused");
  }
}

function resumePhosphorOS() {
  syncPhosphorUserPrompt();
  if (phosphorEmulator && typeof phosphorEmulator.run === "function") {
    try { phosphorEmulator.run(); } catch (_) {}
    const netLabel = phosphorLastAdminMode ? "Authenticated Wisp" : "Offline Sandbox";
    setPhosphorStatus(`Running (${netLabel})`);
    setTimeout(() => {
      if (phosphorFitAddon) {
        try { phosphorFitAddon.fit(); } catch (_) {}
      }
      phosphorTerm?.focus();
    }, 550);
  }
}

function destroyPhosphorOS() {
  if (phosphorResizeObserver) {
    try { phosphorResizeObserver.disconnect(); } catch (_) {}
    phosphorResizeObserver = null;
  }
  if (phosphorEmulator) {
    try { phosphorEmulator.stop(); } catch (_) {}
    try { phosphorEmulator.destroy(); } catch (_) {}
    phosphorEmulator = null;
  }
  if (phosphorTerm) {
    try { phosphorTerm.dispose(); } catch (_) {}
    phosphorTerm = null;
  }
  phosphorFitAddon = null;
  phosphorBooted = false;
  phosphorBooting = false;
  setPhosphorStatus("Standby");
}

function exitPhosphorOS() {
  destroyPhosphorOS();
  setProgramForActiveTab("terminal", "terminal");
}

function resetPhosphorOS() {
  destroyPhosphorOS();
  initPhosphorOS();
}

async function initPhosphorOS() {
  syncPhosphorUserPrompt();
  if (phosphorBooted || phosphorBooting) {
    if (phosphorFitAddon) {
      try { phosphorFitAddon.fit(); } catch (_) {}
    }
    return;
  }
  phosphorBooting = true;

  if (window.configReady) await window.configReady;

  const termContainer = document.getElementById("phosphorTerminal");
  const screenContainer = document.getElementById("phosphorScreen");
  if (!termContainer || !screenContainer) {
    phosphorBooting = false;
    return;
  }

  if (typeof V86 === "undefined" || typeof Terminal === "undefined") {
    setPhosphorStatus("Emulator dependencies unavailable");
    termContainer.textContent = "ERROR: Failed to load v86 or xterm.js from CDN.";
    phosphorBooting = false;
    return;
  }

  termContainer.innerHTML = "";
  termContainer.style.display = "block";
  screenContainer.style.display = "none";

  const themeColor = getComputedStyle(document.documentElement).getPropertyValue("--theme").trim() || "rgb(51, 255, 51)";
  const fontFam = document.body.style.fontFamily || "Courier New, monospace";
  const fontSizePx = Math.max(11, Math.round(window.innerWidth * 0.01));

  phosphorTerm = new Terminal({
    allowTransparency: true,
    cursorBlink: true,
    convertEol: true,
    fontFamily: fontFam,
    fontSize: fontSizePx,
    theme: {
      background: "rgba(0, 0, 0, 0)",
      foreground: themeColor,
      cursor: themeColor
    }
  });

  phosphorTerm.attachCustomKeyEventHandler((e) => {
    if (e.key === "Escape") return false;
    return true;
  });

  if (typeof FitAddon !== "undefined" && FitAddon.FitAddon) {
    phosphorFitAddon = new FitAddon.FitAddon();
    phosphorTerm.loadAddon(phosphorFitAddon);
  }

  phosphorTerm.open(termContainer);
  setTimeout(() => {
    if (phosphorFitAddon) {
      try { phosphorFitAddon.fit(); } catch (_) {}
    }
  }, 50);
  setTimeout(() => {
    if (phosphorFitAddon) {
      try { phosphorFitAddon.fit(); } catch (_) {}
    }
  }, 550);

  if (typeof ResizeObserver !== "undefined") {
    phosphorResizeObserver = new ResizeObserver(() => {
      if (phosphorFitAddon && termContainer.offsetParent !== null) {
        try { phosphorFitAddon.fit(); } catch (_) {}
      }
    });
    phosphorResizeObserver.observe(termContainer);
  }

  const isAdminNet = Boolean(admin && adminToken);
  phosphorLastAdminMode = isAdminNet;
  const netLabel = isAdminNet ? "Authenticated Wisp" : "Offline Sandbox";
  const phosphorUser = getPhosphorUsername();

  phosphorTerm.writeln(`[PhosphorOS] Resolving kernel image (${netLabel})...`);
  setPhosphorStatus("Fetching image...");

  const image = await resolvePhosphorImage();
  const useSerial = image.type === "bzimage";

  if (!useSerial) {
    termContainer.style.display = "none";
    screenContainer.style.display = "block";
  }

  const v86Config = {
    wasm_path: "https://cdn.jsdelivr.net/npm/v86@0.5.472/build/v86.wasm",
    bios: { url: "https://cdn.jsdelivr.net/gh/copy/v86@master/bios/seabios.bin" },
    vga_bios: { url: "https://cdn.jsdelivr.net/gh/copy/v86@master/bios/vgabios.bin" },
    memory_size: 64 * 1024 * 1024,
    vga_memory_size: 2 * 1024 * 1024,
    filesystem: {},
    disable_keyboard: useSerial,
    disable_mouse: useSerial,
    disable_speaker: true,
    autostart: true
  };

  if (useSerial) {
    v86Config.bzimage = { url: image.url };
    v86Config.cmdline = "tsc=reliable mitigations=off random.trust_cpu=on";
  } else {
    v86Config.screen_container = screenContainer;
    v86Config.cdrom = { url: image.url };
  }

  if (isAdminNet) {
    v86Config.net_device = {
      type: "ne2k",
      relay_url: `wisps://${WISP_URL}/wisp/?mode=phosphor&token=${encodeURIComponent(adminToken)}`
    };
  }

  try {
    setPhosphorStatus(`Booting (${netLabel})...`);
    phosphorEmulator = new V86(v86Config);

    if (useSerial) {
      const decoder = new TextDecoder("utf-8");
      let bootTail = "";
      let setupTail = "";
      let clearTail = "";
      let phosphorBootConfigured = false;
      let phosphorSuppressSerial = false;

      phosphorEmulator.add_listener("serial0-output-byte", (byte) => {
        const ch = String.fromCharCode(byte);

        if (phosphorSuppressSerial) {
          setupTail = (setupTail + ch).slice(-64);
          if (setupTail.endsWith("__PHOSPHOR_READY__\r\n") || setupTail.endsWith("__PHOSPHOR_READY__\n")) {
            phosphorSuppressSerial = false;
            if (phosphorTerm) {
              phosphorTerm.write("\r\x1b[K");
              PHOSPHOR_MOTD.split("\n").forEach(line => phosphorTerm.writeln(line));
              phosphorTerm.writeln("");
            }
          }
          return;
        }

        if (phosphorTerm) {
          phosphorTerm.write(decoder.decode(Uint8Array.of(byte), { stream: true }));
        }

        clearTail = (clearTail + ch).slice(-16);
        if (clearTail.endsWith("\x1b[H\x1b[J") || clearTail.endsWith("\x1b[H\x1b[2J") || clearTail.endsWith("\x1b[3J")) {
          clearTail = "";
          phosphorTerm?.clear();
        }

        if (!phosphorBootConfigured) {
          bootTail = (bootTail + ch).slice(-32);
          if (bootTail.endsWith("~% ") || bootTail.endsWith("~# ")) {
            phosphorBootConfigured = true;
            phosphorSuppressSerial = true;
            phosphorEmulator.serial0_send(`alias clear='printf "\\033[3J\\033[H\\033[2J"'; export PS1='${phosphorUser}@phosphor:\\w$ '; printf '__PHOSPHOR_''READY__\\n'\n`);
          }
        }
      });

      phosphorTerm.onData((data) => {
        if (phosphorEmulator && typeof phosphorEmulator.serial0_send === "function") {
          phosphorEmulator.serial0_send(data);
        }
      });
      phosphorTerm.focus();
    }

    phosphorEmulator.add_listener("emulator-ready", () => {
      setPhosphorStatus(`Running (${netLabel})`);
      load(`[ OK ] PhosphorOS initialized (${netLabel})`);
    });

    phosphorBooted = true;
  } catch (err) {
    setPhosphorStatus("Boot failed");
    phosphorTerm?.writeln(`\r\n[ERROR] Failed to boot PhosphorOS: ${err.message || err}`);
  } finally {
    phosphorBooting = false;
  }
}

window.addEventListener("resize", () => {
  const phosphorEl = document.getElementById("phosphor");
  if (phosphorEl && phosphorEl.style.display !== "none" && phosphorFitAddon) {
    try { phosphorFitAddon.fit(); } catch (_) {}
  }
});

// PhosphorOS Sudo
let phosphorSudoTerm = null;
let phosphorSudoFitAddon = null;
let phosphorSudoWs = null;
let phosphorSudoResizeObserver = null;
let phosphorSudoKeepalive = null;

function setPhosphorSudoStatus(text) {
  const el = document.getElementById("phosphorSudoStatus");
  if (el) el.textContent = text;
}

function syncPhosphorSudoPrompt() {
  const currentUser = getPhosphorUsername();
  document.querySelectorAll("#phosphorSudo .user").forEach(el => {
    el.textContent = currentUser;
  });
}

function sendPhosphorSudoEscape() {
  if (phosphorSudoWs && phosphorSudoWs.readyState === WebSocket.OPEN) {
    phosphorSudoWs.send(JSON.stringify({ type: "input", data: "\x1b" }));
    phosphorSudoTerm?.focus();
  }
}

function focusPhosphorSudo() {
  syncPhosphorSudoPrompt();
  setTimeout(() => {
    if (phosphorSudoFitAddon) {
      try { phosphorSudoFitAddon.fit(); } catch (_) {}
    }
    phosphorSudoTerm?.focus();
  }, 550);
}

function destroyPhosphorSudo() {
  if (phosphorSudoKeepalive) {
    clearInterval(phosphorSudoKeepalive);
    phosphorSudoKeepalive = null;
  }
  if (phosphorSudoResizeObserver) {
    try { phosphorSudoResizeObserver.disconnect(); } catch (_) {}
    phosphorSudoResizeObserver = null;
  }
  if (phosphorSudoWs) {
    try { phosphorSudoWs.close(1000, "Session closed"); } catch (_) {}
    phosphorSudoWs = null;
  }
  if (phosphorSudoTerm) {
    try { phosphorSudoTerm.dispose(); } catch (_) {}
    phosphorSudoTerm = null;
  }
  phosphorSudoFitAddon = null;
  setPhosphorSudoStatus("Disconnected");
}

function exitPhosphorSudo() {
  destroyPhosphorSudo();
  setProgramForActiveTab("terminal", "terminal");
}

function reconnectPhosphorSudo() {
  destroyPhosphorSudo();
  initPhosphorSudo();
}

async function initPhosphorSudo() {
  syncPhosphorSudoPrompt();
  if (phosphorSudoWs && (phosphorSudoWs.readyState === WebSocket.OPEN || phosphorSudoWs.readyState === WebSocket.CONNECTING)) {
    focusPhosphorSudo();
    return;
  }

  const termContainer = document.getElementById("phosphorSudoTerminal");
  if (!termContainer) return;

  if (!admin || !adminToken) {
    setPhosphorSudoStatus("Unauthorized");
    return;
  }

  if (typeof Terminal === "undefined") {
    setPhosphorSudoStatus("Terminal dependency unavailable");
    termContainer.textContent = "ERROR: Failed to load xterm.js from CDN.";
    return;
  }

  if (window.configReady) await window.configReady;

  termContainer.innerHTML = "";

  const themeColor = getComputedStyle(document.documentElement).getPropertyValue("--theme").trim() || "rgb(51, 255, 51)";
  const fontFam = document.body.style.fontFamily || "Courier New, monospace";
  const fontSizePx = Math.max(11, Math.round(window.innerWidth * 0.01));

  phosphorSudoTerm = new Terminal({
    allowTransparency: true,
    cursorBlink: true,
    fontFamily: fontFam,
    fontSize: fontSizePx,
    theme: {
      background: "rgba(0, 0, 0, 0)",
      foreground: themeColor,
      cursor: themeColor
    }
  });

  phosphorSudoTerm.attachCustomKeyEventHandler((e) => {
    if (e.key === "Escape") return false;
    return true;
  });

  if (typeof FitAddon !== "undefined" && FitAddon.FitAddon) {
    phosphorSudoFitAddon = new FitAddon.FitAddon();
    phosphorSudoTerm.loadAddon(phosphorSudoFitAddon);
  }

  phosphorSudoTerm.open(termContainer);
  if (phosphorSudoFitAddon) {
    try { phosphorSudoFitAddon.fit(); } catch (_) {}
  }

  const sendResize = () => {
    if (phosphorSudoWs && phosphorSudoWs.readyState === WebSocket.OPEN && phosphorSudoTerm) {
      phosphorSudoWs.send(JSON.stringify({
        type: "resize",
        cols: phosphorSudoTerm.cols,
        rows: phosphorSudoTerm.rows
      }));
    }
  };

  setTimeout(() => {
    if (phosphorSudoFitAddon) {
      try { phosphorSudoFitAddon.fit(); } catch (_) {}
      sendResize();
    }
  }, 550);

  if (typeof ResizeObserver !== "undefined") {
    phosphorSudoResizeObserver = new ResizeObserver(() => {
      if (phosphorSudoFitAddon && termContainer.offsetParent !== null) {
        try {
          phosphorSudoFitAddon.fit();
          sendResize();
        } catch (_) {}
      }
    });
    phosphorSudoResizeObserver.observe(termContainer);
  }

  const cols = phosphorSudoTerm.cols || 80;
  const rows = phosphorSudoTerm.rows || 24;
  const gatewayHost = new URL(API_GATEWAY).host;
  const ttyUrl = `wss://${gatewayHost}/api/admin/tty?token=${encodeURIComponent(adminToken)}&cols=${cols}&rows=${rows}`;

  setPhosphorSudoStatus("Connecting...");
  phosphorSudoTerm.writeln("[PhosphorOS sudo] Opening authenticated Web-TTY conduit...");

  phosphorSudoWs = new WebSocket(ttyUrl);

  phosphorSudoWs.onopen = () => {
    setPhosphorSudoStatus("Connected (Web-TTY)");
    phosphorSudoTerm?.reset();
    sendResize();
    phosphorSudoTerm?.focus();
    load("[ OK ] PhosphorOS sudo Web-TTY connected");

    phosphorSudoKeepalive = setInterval(() => {
      if (phosphorSudoWs && phosphorSudoWs.readyState === WebSocket.OPEN) {
        phosphorSudoWs.send(JSON.stringify({ type: "ping" }));
      }
    }, 25000);
  };

  phosphorSudoWs.onmessage = async (event) => {
    if (!phosphorSudoTerm) return;
    if (typeof event.data === "string") {
      phosphorSudoTerm.write(event.data);
    } else if (event.data instanceof Blob) {
      phosphorSudoTerm.write(await event.data.text());
    }
  };

  phosphorSudoWs.onclose = (event) => {
    if (phosphorSudoKeepalive) {
      clearInterval(phosphorSudoKeepalive);
      phosphorSudoKeepalive = null;
    }
    setPhosphorSudoStatus(`Disconnected (${event.code})`);
    phosphorSudoTerm?.writeln(`\r\n[PhosphorOS sudo] Session closed (code ${event.code}).`);
  };

  phosphorSudoWs.onerror = () => {
    setPhosphorSudoStatus("Connection error");
    phosphorSudoTerm?.writeln("\r\n[PhosphorOS sudo] Web-TTY transport fault.");
  };

  phosphorSudoTerm.onData((data) => {
    if (phosphorSudoWs && phosphorSudoWs.readyState === WebSocket.OPEN) {
      phosphorSudoWs.send(JSON.stringify({ type: "input", data: data }));
    }
  });

  phosphorSudoTerm.onResize(({ cols: nextCols, rows: nextRows }) => {
    if (phosphorSudoWs && phosphorSudoWs.readyState === WebSocket.OPEN) {
      phosphorSudoWs.send(JSON.stringify({ type: "resize", cols: nextCols, rows: nextRows }));
    }
  });
}

window.addEventListener("resize", () => {
  const sudoEl = document.getElementById("phosphorSudo");
  if (sudoEl && sudoEl.style.display !== "none" && phosphorSudoFitAddon) {
    try { phosphorSudoFitAddon.fit(); } catch (_) {}
  }
});

// Loading & boot
const major = 4;
let splashStarted = false;
const loadedMessages = new Set();

function load(msg) {
  if (loadedMessages.has(msg)) return;
  loadedMessages.add(msg);
  const list = document.getElementById("outputList");
  if (!list) return;
  const newItem = document.createElement("li");
  newItem.classList.add("stdout");
  newItem.textContent = msg;
  list.appendChild(newItem);
}

function runWhenVisible(callback, delay = 0) {
  setTimeout(() => {
    if (document.hidden) {
      const onVisible = () => {
        if (!document.hidden) {
          document.removeEventListener("visibilitychange", onVisible);
          setTimeout(callback, 200);
        }
      };
      document.addEventListener("visibilitychange", onVisible);
    } else {
      callback();
    }
  }, delay);
}

const splashes = [
  "Downloading virus...", "Sending search history to the FBI...", "Checking for heresy...", "Loading unspecified code...", "Pretending to do something very complicated...", "Drinking my 5th cup of coffee...", "Searching for where I left the data...", "Finding the motivation to continue...", "Overloading nuclear reactor...", "Purging the mutant, the alien, and the heretic...", "Waking up at 6 AM...", "Touching grass...", "For the Emperor!", "Praise the Omnissiah!", "Praise be to Space King!", "My life for Super Earth!", "For Democracy!", "Blood for the Blood God!", "WAAAGH!", "Amaze amaze amaze!", "Grace Rocky save stars!", "Now OSHA-compliant!", "Somehow, the script works!", "Now thermally-insulated with asbestos!", "Now with 100% less viruses!", "Now spontaneously combustible!", "Now with less sodium!", "No added sugars!", "Don't panic!", "9/9 doctors recommend!", "Always bet on red!", "Do 20 push-ups!", "Now gluten-free!", "*Insert text here*", "Technoblade never dies!", "Malware sold seperately", "Furries make for great target practice", "Did I mention that I absolutely despise furries?", "Humanity was born to rule the stars", "I'm watching you", "Enter at your own risk", "Houjen, please fix The TERMINAL", "I'm right behind you", "What is this even about, anyway?"
];

async function updateSplashVersion() {
  const splashLogo = document.querySelector("#splash #splashText");
  if (!splashLogo) return;
  try {
    const res = await fetch("https://api.github.com/repos/HoujenHuang/TERMINAL/commits/main", {
      headers: { "Accept": "application/vnd.github+json" },
      signal: AbortSignal.timeout(4000)
    });
    if (!res.ok) return;
    const data = await res.json();
    const rawDate = data?.commit?.committer?.date || data?.commit?.author?.date;
    if (!rawDate) return;
    const commitDate = new Date(rawDate);
    if (Number.isNaN(commitDate.getTime())) return;
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      year: "2-digit",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(commitDate);
    const yy = parts.find(p => p.type === "year")?.value;
    const mm = parts.find(p => p.type === "month")?.value;
    const dd = parts.find(p => p.type === "day")?.value;
    if (!yy || !mm || !dd) return;

    splashLogo.innerHTML = splashLogo.innerHTML.replace(/\bv\b/, `v${major}.${yy}${mm}.${dd}`);
    load(`[ OK ] Fetched latest version: v${major}.${yy}${mm}.${dd}`)
  } catch (_) {
    splashLogo.innerHTML = splashLogo.innerHTML.replace(/\bv\b/, `v${major}.0000.00`);
    load("[ FAIL ] Unable to fetch latest version")
  }
}

async function bootSystem() {
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  if (window.configReady) {
    await Promise.race([window.configReady, sleep(4000)]);
  }

  const startupTasks = [
    () => typeof displayTime === "function" && displayTime(),
    () => typeof displayDate === "function" && displayDate(),
    () => typeof updateTimer === "function" && updateTimer(),
    () => typeof checkBrowser === "function" && checkBrowser(),
    () => typeof checkMemory === "function" && checkMemory(),
    () => typeof checkBattery === "function" && checkBattery(),
    () => typeof checkConnection === "function" && checkConnection(),
    () => typeof generateAllSections === "function" && generateAllSections(),
    () => {
      if (typeof startEngine === "function") {
        return startEngine();
      }
      load("[ WARN ] Proxy module not loaded");
      const proxyStatus = document.getElementById("proxy-status");
      if (proxyStatus) proxyStatus.textContent = "Proxy script missing";
    },
    () => typeof checkAndRestoreAdminSession === "function" && checkAndRestoreAdminSession()
  ];

  async function runStartupSequence(delayMs = 200) {
    for (const task of startupTasks) {
      try {
        await task();
      } catch (e) {}
      await sleep(delayMs);
    }
  }

  runStartupSequence(50);

  const random = Math.floor(Math.random() * splashes.length);

  document.getElementById("splashText").textContent = splashes[random];

  const ipPromise = (async () => {
    try {
      if (typeof fetchIPData !== "function") return;
      await fetchIPData();
      updateIpDisplays();
      if (typeof am5 !== "undefined" && typeof initMap === "function") {
        await new Promise(resolve => {
          am5.ready(async () => {
            try { await initMap(); } catch (e) {}
            resolve();
          });
        });
      }
    } catch (e) {}
  })();

  const speedPromise = (async () => {
    try {
      if (typeof checkSpeed === "function") await checkSpeed();
    } catch (e) {}
  })();

  const serviceHealthPromise = checkPublicServicesHealth();
  const versionPromise = updateSplashVersion();

  await Promise.race([
    Promise.allSettled([ipPromise, speedPromise, serviceHealthPromise, versionPromise]),
    new Promise(resolve => setTimeout(resolve, 5000))
  ]);

  runWhenVisible(startSplash, 500);
}

function startSplash() {
  if (splashStarted) return;
  splashStarted = true;
  document.getElementById("outputList")?.setAttribute("style", "display: none;");
  const splash = document.getElementById("splash");
  if (splash) {
    splash.style.display = "block";
    splash.classList.add("fade-in");
  }
  runWhenVisible(showTerminal, 2500);
}

function showTerminal() {
  renderTabs();
  document.getElementById("stdin").disabled = false;
  document.getElementById("stdin")?.focus();
  document.getElementById("terminalContent")?.classList.add("fade-in");
  document.getElementById("tabBar")?.classList.add("fade-in");

  runWhenVisible(() => {
    openSide();
    const tContent = document.getElementById("terminalContent");
    if (tContent) {
      tContent.style.opacity = "1";
      tContent.classList.remove("fade-in");
    }
    if (typeof resumeFPS === "function") resumeFPS();
  }, 1200);
}
