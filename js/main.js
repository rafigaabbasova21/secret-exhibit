import { Museum } from './museum.js';

const $ = (id) => document.getElementById(id);

const screens = { home: $('home'), museum: $('museum') };
const ui = {
  loader: $('loader'),
  menu: $('menu'),
  menuTitle: $('menu-title'),
  menuMsg: $('menu-msg'),
  hud: $('hud'),
  hudTip: $('hud-tip'),
  vrExit: $('vr-exit'),
  rotate: $('rotate'),
};

let museum = null;
let currentExhibit = 1;
let mode = 'menu'; // menu | view | vr
let wakeLock = null;
let tipTimer = 0;
let vrExitTimer = 0;

function showScreen(name) {
  for (const [k, el] of Object.entries(screens)) el.classList.toggle('is-active', k === name);
}

function nextFrame() {
  return new Promise((r) => {
    requestAnimationFrame(() => requestAnimationFrame(r));
    setTimeout(r, 120); // если вкладка в фоне и кадры не рисуются
  });
}

async function openExhibit(id) {
  currentExhibit = id;
  showScreen('museum');
  ui.menu.hidden = true;
  ui.hud.hidden = true;
  ui.loader.hidden = false;
  ui.menuMsg.hidden = true;
  await nextFrame();
  try {
    if (!museum) museum = window.__museum = new Museum($('scene'));
    await museum.setExhibit(id);
    museum.setMode('menu');
    museum.start();
  } catch (err) {
    console.error(err);
    ui.loader.querySelector('p').textContent = 'Не удалось запустить 3D-графику на этом устройстве.';
    return;
  }
  await nextFrame();
  ui.loader.hidden = true;
  showMenu();
}

function showMenu() {
  mode = 'menu';
  ui.menuTitle.textContent = `Экспонат №${currentExhibit}`;
  ui.menu.hidden = false;
  ui.hud.hidden = true;
  ui.vrExit.hidden = true;
  ui.rotate.hidden = true;
  museum?.setMode('menu');
}

function startView() {
  mode = 'view';
  ui.menu.hidden = true;
  ui.hud.hidden = false;
  ui.hudTip.classList.remove('is-faded');
  clearTimeout(tipTimer);
  tipTimer = setTimeout(() => ui.hudTip.classList.add('is-faded'), 3500);
  museum.setMode('view');
}

function goHome() {
  exitVRSideEffects();
  mode = 'menu';
  museum?.stop();
  showScreen('home');
}

/* ---------- VR ---------- */

// Запрос доступа к датчикам движения (iOS 13+). Должен вызываться
// прямо из обработчика нажатия, иначе Safari отклонит запрос.
function requestMotionPermission() {
  const DOE = window.DeviceOrientationEvent;
  if (!isTouchDevice()) return Promise.resolve('unsupported'); // компьютер: управление мышью
  if (DOE && typeof DOE.requestPermission === 'function') {
    return DOE.requestPermission()
      .then((state) => (state === 'granted' ? 'granted' : 'denied'))
      .catch(() => 'error');
  }
  return Promise.resolve(DOE ? 'granted' : 'unsupported');
}

async function enterVR() {
  const permissionPromise = requestMotionPermission(); // вызов внутри жеста
  // Полноэкранный режим (Android/ПК; на iPhone игнорируется).
  try {
    const el = document.documentElement;
    const fs = el.requestFullscreen || el.webkitRequestFullscreen;
    if (fs && !document.fullscreenElement) fs.call(el).catch?.(() => {});
  } catch (_) { /* ignore */ }

  const permission = await permissionPromise;
  if (permission === 'denied' || permission === 'error') {
    showMenu();
    ui.menuMsg.hidden = false;
    ui.menuMsg.textContent =
      'Доступ к датчикам движения не получен. Закройте вкладку, откройте сайт заново, ' +
      'нажмите «Включить VR» и выберите «Разрешить». Если окно не появляется: ' +
      'Настройки → Safari → «Движение и ориентация» — включить.';
    return;
  }

  mode = 'vr';
  ui.menu.hidden = true;
  ui.hud.hidden = true;
  ui.menuMsg.hidden = true;
  museum.setMode('vr');
  updateRotateHint();
  requestWakeLock();
}

function exitVR() {
  exitVRSideEffects();
  showMenu();
}

function exitVRSideEffects() {
  ui.vrExit.hidden = true;
  ui.rotate.hidden = true;
  clearTimeout(vrExitTimer);
  releaseWakeLock();
  try {
    if (document.fullscreenElement) document.exitFullscreen?.();
  } catch (_) { /* ignore */ }
}

function isPortrait() {
  return window.innerHeight > window.innerWidth;
}

function isTouchDevice() {
  return navigator.maxTouchPoints > 0 || 'ontouchstart' in window;
}

function updateRotateHint() {
  ui.rotate.hidden = !(mode === 'vr' && isTouchDevice() && isPortrait());
}

async function requestWakeLock() {
  try {
    if ('wakeLock' in navigator) {
      wakeLock = await navigator.wakeLock.request('screen');
    }
  } catch (_) { wakeLock = null; }
}
function releaseWakeLock() {
  try { wakeLock?.release(); } catch (_) { /* ignore */ }
  wakeLock = null;
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && mode === 'vr') requestWakeLock();
});

// В VR: одно касание — выровнять экспонат перед взглядом,
// двойное касание — показать кнопку «Назад» на 4 секунды.
function setupVRTaps(canvas) {
  let downAt = 0, downX = 0, downY = 0, lastTap = 0;
  canvas.addEventListener('pointerdown', (e) => {
    if (mode !== 'vr') return;
    downAt = performance.now(); downX = e.clientX; downY = e.clientY;
  });
  canvas.addEventListener('pointerup', (e) => {
    if (mode !== 'vr') return;
    const dt = performance.now() - downAt;
    const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
    if (dt > 300 || moved > 12) return;
    const now = performance.now();
    museum.recenter();
    if (now - lastTap < 380) {
      ui.vrExit.hidden = false;
      clearTimeout(vrExitTimer);
      vrExitTimer = setTimeout(() => { ui.vrExit.hidden = true; }, 4000);
      lastTap = 0;
    } else {
      lastTap = now;
    }
  });
}

/* ---------- События ---------- */

document.querySelectorAll('.exhibit-btn').forEach((btn) => {
  btn.addEventListener('click', () => openExhibit(Number(btn.dataset.exhibit)));
});
$('btn-start').addEventListener('click', startView);
$('btn-vr').addEventListener('click', enterVR);
$('btn-back').addEventListener('click', goHome);
$('hud-back').addEventListener('click', goHome);
$('hud-vr').addEventListener('click', enterVR);
$('vr-back').addEventListener('click', exitVR);
ui.vrExit.addEventListener('click', (e) => { if (e.target === ui.vrExit) ui.vrExit.hidden = true; });

setupVRTaps($('scene'));

window.addEventListener('resize', updateRotateHint);
window.addEventListener('orientationchange', () => setTimeout(updateRotateHint, 250));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (mode === 'vr') exitVR();
    else if (mode === 'view') showMenu();
  }
});
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement && mode === 'vr' && !isTouchDevice()) exitVR();
});
// Запрет масштабирования жестами в Safari
document.addEventListener('gesturestart', (e) => e.preventDefault());
