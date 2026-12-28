/*
 * BROMA INOFENSIVA del Día de los Santos Inocentes.
 *
 * Todo es teatro: textos fijos, números aleatorios y animaciones.
 * No se piden permisos, no se guarda nada y no hay peticiones de red.
 *
 * Organización: una máquina de estados (PHASES). Cada fase recibe un "scope"
 * donde registra sus temporizadores; al salir de la fase se limpia entero.
 */
(function () {
  'use strict';

  // ---------- Configuración ----------

  // Instante (ms desde "Reclamar") en que empieza cada fase
  const TIMELINE = [
    ['intrusion', 0],
    ['theft', 10000],
    ['panic', 30000],
    ['reveal', 60000]
  ];
  const DURATION = 60000;

  const $ = (id) => document.getElementById(id);
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const reducedMotion = () => motionQuery.matches;

  // ---------- Utilidades ----------

  const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
  const pick = (list) => list[rand(0, list.length - 1)];
  const fakeIp = () => `10.${rand(0, 255)}.${rand(0, 255)}.${rand(1, 254)}`;
  const hex = (n) => Array.from({ length: n }, () => rand(0, 15).toString(16)).join('');

  function line(text, className) {
    const p = document.createElement('p');
    p.textContent = text;
    if (className) p.className = className;
    return p;
  }

  /** Agrupa temporizadores, animaciones y limpiezas para cancelarlos de golpe. */
  function createScope() {
    const cleanups = [];
    let alive = true;
    return {
      timeout(fn, ms) {
        const id = setTimeout(fn, ms);
        cleanups.push(() => clearTimeout(id));
      },
      interval(fn, ms) {
        const id = setInterval(fn, ms);
        cleanups.push(() => clearInterval(id));
      },
      /** Bucle requestAnimationFrame; fn recibe los ms transcurridos. */
      frames(fn) {
        const start = performance.now();
        let id = 0;
        const loop = () => {
          if (!alive) return;
          fn(performance.now() - start);
          id = requestAnimationFrame(loop);
        };
        id = requestAnimationFrame(loop);
        cleanups.push(() => cancelAnimationFrame(id));
      },
      onCleanup(fn) { cleanups.push(fn); },
      dispose() {
        alive = false;
        while (cleanups.length) cleanups.pop()();
      }
    };
  }

  /** Nombre aproximado de navegador y sistema. Solo se pinta en pantalla. */
  function describeDevice() {
    const ua = navigator.userAgent || '';
    const os = /Android/i.test(ua) ? 'Android'
      : /iPhone|iPad|iPod/i.test(ua) ? 'iOS'
      : /Windows/i.test(ua) ? 'Windows'
      : /Mac OS X/i.test(ua) ? 'macOS'
      : /Linux/i.test(ua) ? 'Linux' : 'desconocido';
    const browser = /Edg/i.test(ua) ? 'Edge'
      : /SamsungBrowser/i.test(ua) ? 'Samsung Internet'
      : /Firefox|FxiOS/i.test(ua) ? 'Firefox'
      : /Chrome|CriOS/i.test(ua) ? 'Chrome'
      : /Safari/i.test(ua) ? 'Safari' : 'navegador';
    return `${os} / ${browser}`;
  }

  // ---------- Sonido (Web Audio, sin ficheros) ----------

  const sound = {
    ctx: null,
    master: null,

    /** Debe llamarse dentro de un toque del usuario (requisito de iOS y Android). */
    start() {
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        this.ctx = new Ctx();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.12; // volumen moderado
        this.master.connect(this.ctx.destination);
        this.resume();
      } catch (e) { this.ctx = null; }
    },

    beep(freq, ms, type) {
      // Si el audio está en pausa no se encolan pitidos que sonarían juntos luego
      if (!this.ctx || this.ctx.state !== 'running') return;
      try {
        const t = this.ctx.currentTime;
        const end = t + ms / 1000;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type || 'square';
        osc.frequency.value = freq;
        // Entrada y salida suaves para que no haga "clic"
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(1, t + 0.01);
        gain.gain.setValueAtTime(1, Math.max(t + 0.01, end - 0.02));
        gain.gain.linearRampToValueAtTime(0.0001, end);
        osc.connect(gain);
        gain.connect(this.master);
        osc.start(t);
        osc.stop(end + 0.01);
      } catch (e) { /* sin sonido */ }
    },

    call(method) {
      try {
        const result = this.ctx && this.ctx[method]();
        if (result && result.catch) result.catch(() => {});
      } catch (e) { /* sin sonido */ }
    },
    suspend() { this.call('suspend'); },
    resume() { this.call('resume'); },
    stop() {
      this.call('close');
      this.ctx = this.master = null;
    }
  };

  // ---------- Vibración y pantalla activa ----------

  function vibrate(pattern) {
    try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) { /* no disponible */ }
  }

  const wake = {
    lock: null,
    wanted: false,
    async on() {
      this.wanted = true;
      try {
        if (!('wakeLock' in navigator)) return;
        const lock = await navigator.wakeLock.request('screen');
        // Puede haber terminado la broma mientras se esperaba
        if (this.wanted) this.lock = lock; else await lock.release();
      } catch (e) { /* no disponible */ }
    },
    async off() {
      this.wanted = false;
      const lock = this.lock;
      this.lock = null;
      try { if (lock) await lock.release(); } catch (e) { /* ya liberado */ }
    }
  };

  // ---------- Pantalla completa ----------

  const fullscreen = {
    wanted: false,
    /** Debe llamarse dentro de un toque. Si no está disponible (iPhone), no pasa nada. */
    async on() {
      this.wanted = true;
      try {
        const root = document.documentElement;
        const request = root.requestFullscreen || root.webkitRequestFullscreen;
        if (!request) return;
        await request.call(root, { navigationUI: 'hide' });
        // Puede haber terminado la broma mientras se activaba
        if (!this.wanted) this.off();
      } catch (e) { /* no disponible o denegada */ }
    },
    async off() {
      this.wanted = false;
      try {
        if (!(document.fullscreenElement || document.webkitFullscreenElement)) return;
        await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      } catch (e) { /* ya se había salido */ }
    }
  };

  // ---------- Lluvia de caracteres ----------

  function startMatrix(scope) {
    if (reducedMotion()) return;
    const canvas = $('matrix');
    const g = canvas.getContext && canvas.getContext('2d');
    if (!g) return;

    const SIZE = 18;
    const FRAME = 70; // ~14 fps: suficiente para el efecto y ligero con la batería
    const CHARS = '01<>/#$%&=+*ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂ';
    let drops = [];
    let last = 0;

    const resize = () => {
      canvas.width = canvas.clientWidth;
      canvas.height = canvas.clientHeight;
      const rows = Math.ceil(canvas.height / SIZE);
      drops = Array.from({ length: Math.ceil(canvas.width / SIZE) }, () => rand(-rows, rows));
      g.font = `${SIZE - 2}px monospace`;
    };
    resize();
    window.addEventListener('resize', resize);
    scope.onCleanup(() => {
      window.removeEventListener('resize', resize);
      g.clearRect(0, 0, canvas.width, canvas.height);
    });

    scope.frames((t) => {
      if (t - last < FRAME) return;
      last = t;
      g.fillStyle = 'rgba(0, 0, 0, 0.12)';
      g.fillRect(0, 0, canvas.width, canvas.height);
      g.fillStyle = '#3dff7c';
      drops.forEach((row, col) => {
        g.fillText(pick(CHARS), col * SIZE, row * SIZE);
        const past = row * SIZE > canvas.height;
        drops[col] = past && Math.random() > 0.95 ? 0 : row + 1;
      });
    });
  }

  // ---------- Fases ----------

  function introLines() {
    return [
      ['> Iniciando conexión...'],
      [`> Objetivo: ${describeDevice()}`],
      [`> Nodo remoto: ${fakeIp()}`],
      ['> Vulnerabilidad detectada', 'warn'],
      ['> Inyectando payload en el kernel...'],
      [`> Clave 0x${hex(12)} descifrada`, 'warn'],
      ['> Escalando privilegios...'],
      ['> ACCESO ROOT CONCEDIDO', 'bad']
    ];
  }

  const TASKS = [
    'Extrayendo fotos...',
    'Accediendo a mensajes...',
    'Leyendo credenciales bancarias...',
    'Activando cámara...'
  ];

  const LOGS = [
    () => `[ok] IMG_${rand(1000, 9999)}.jpg -> ${fakeIp()}`,
    () => `[ok] documento_${rand(1, 99)}.pdf`,
    () => `[ok] video_${rand(1, 60)}.mp4 (${rand(4, 90)} MB)`,
    () => `[ok] notas_${rand(1, 30)}.txt`,
    () => `dump 0x${hex(8)} ${hex(4)} ${hex(4)}`,
    () => `túnel cifrado por ${fakeIp()}`,
    () => `bypass mainframe nivel ${rand(2, 9)}`,
    () => `desencriptando bloque ${rand(100, 999)}/999`,
    () => `spoofing MAC ${hex(2)}:${hex(2)}:${hex(2)}:${hex(2)}`
  ];

  const POPUPS = [
    ['SISTEMA COMPROMETIDO', 'Control remoto activado'],
    ['CIFRANDO ARCHIVOS', () => `${rand(1000, 9999)} archivos bloqueados`],
    ['ALERTA CRÍTICA', 'Firewall desactivado'],
    ['CONEXIÓN ENTRANTE', () => `Origen: ${fakeIp()}`],
    ['ERROR 0xDEAD', 'No se puede detener el proceso'],
    ['SUBIENDO DATOS', () => `${rand(71, 99)}% completado`]
  ];

  /** Cada fase: función de entrada que registra todo en su scope. */
  const PHASES = {
    hook() {},

    intrusion(scope) {
      const terminal = $('terminal');
      const lines = introLines();
      const slot = 9200 / lines.length;  // cada línea tiene el mismo hueco
      const typing = slot * 0.6;         // y se escribe en el 60% de él
      let current = -1;
      let node = null;

      terminal.replaceChildren();
      const finish = () => {
        if (!node) return;
        node.textContent = lines[current][0];
        node.classList.remove('typing');
      };

      scope.frames((t) => {
        const target = Math.min(lines.length - 1, Math.floor(t / slot));
        while (current < target) {
          finish();
          current++;
          node = line('', lines[current][1]);
          node.classList.add('typing');
          terminal.append(node);
          sound.beep(lines[current][1] ? 880 : 520, 50);
        }
        const text = lines[current][0];
        const progress = Math.min(1, (t - current * slot) / typing);
        node.textContent = text.slice(0, Math.ceil(text.length * progress));
      });
    },

    theft(scope) {
      const list = $('tasks');
      const log = $('log');
      const files = $('files');

      const tasks = TASKS.map((label, i) => {
        const li = document.createElement('li');
        li.className = 'task';
        const row = document.createElement('div');
        row.className = 'task-label';
        const name = document.createElement('span');
        name.textContent = label;
        const percent = document.createElement('span');
        const bar = document.createElement('div');
        bar.className = 'bar';
        const fill = document.createElement('i');
        bar.append(fill);
        row.append(name, percent);
        li.append(row, bar);
        return { li, percent, fill, start: i * 4500, length: rand(3000, 4200), value: -1 };
      });
      list.replaceChildren(...tasks.map((task) => task.li));
      log.replaceChildren();
      files.textContent = '0';
      $('fake-ip').textContent = `-> ${fakeIp()}`;

      const start = performance.now();
      scope.interval(() => {
        const t = performance.now() - start;
        files.textContent = String(Math.floor(t * 0.73) + rand(0, 40));
        tasks.forEach((task) => {
          const target = Math.min(1, (t - task.start) / task.length);
          if (target < 0 || task.value === 1) return;
          // Avanza a trompicones, como una copia de verdad
          if (target < 1 && Math.random() < 0.5) return;
          task.value = target;
          task.li.classList.add('on');
          task.fill.style.transform = `scaleX(${target})`;
          task.percent.textContent = `${Math.floor(target * 100)}%`;
          if (target === 1) {
            task.li.classList.add('done');
            sound.beep(990, 90);
          }
        });
      }, 120);

      scope.interval(() => {
        log.append(line(pick(LOGS)()));
        if (log.childElementCount > 30) log.firstElementChild.remove();
      }, reducedMotion() ? 900 : 240);
    },

    panic(scope) {
      const layer = $('popups');
      const countdown = $('countdown');
      const calm = reducedMotion();
      const start = performance.now();

      layer.replaceChildren();
      countdown.textContent = '10:00';
      scope.interval(() => {
        const left = Math.max(0, 600 - Math.floor((performance.now() - start) / 1000));
        const min = String(Math.floor(left / 60)).padStart(2, '0');
        const sec = String(left % 60).padStart(2, '0');
        countdown.textContent = `${min}:${sec}`;
      }, 250);

      // Ventanas falsas: arriba y abajo por turnos, para no tapar la cuenta atrás
      let count = 0;
      const addPopup = () => {
        const [title, body] = POPUPS[count % POPUPS.length];
        const popup = document.createElement('div');
        popup.className = 'popup';
        const head = document.createElement('b');
        head.textContent = title;
        const text = document.createElement('span');
        text.textContent = typeof body === 'function' ? body() : body;
        popup.append(head, text);
        popup.style[count % 2 ? 'bottom' : 'top'] = `${count % 2 ? rand(11, 21) : rand(3, 13)}%`;
        popup.style[rand(0, 1) ? 'left' : 'right'] = `${rand(3, 14)}%`;
        layer.append(popup);
        if (layer.childElementCount > 4) layer.firstElementChild.remove();
        count++;
      };
      addPopup();
      scope.interval(addPopup, calm ? 4000 : 1300);

      // Alarma de dos tonos
      let high = false;
      scope.interval(() => {
        high = !high;
        sound.beep(high ? 880 : 620, 380);
      }, 450);

      const buzz = () => { if (!document.hidden) vibrate([250, 120, 250]); };
      buzz();
      if (!calm) scope.interval(buzz, 1500);
      scope.onCleanup(() => {
        vibrate(0);
        layer.replaceChildren();
      });
    },

    reveal() {
      const title = $('reveal-title');
      title.closest('.screen').scrollTop = 0;
      title.focus({ preventScroll: true }); // los lectores de pantalla leen el mensaje
    }
  };

  // ---------- Máquina de estados ----------

  let phase = 'hook';
  let phaseScope = createScope();
  let runScope = null; // lo que dura toda la secuencia: guion, canvas, audio...
  let startedAt = 0;
  let revealedAt = 0;

  function go(next) {
    phaseScope.dispose();
    phaseScope = createScope();
    phase = next;
    if (next === 'reveal') {
      revealedAt = performance.now();
      endRun();
    }
    document.body.dataset.phase = next;
    document.querySelectorAll('[data-screen]').forEach((el) => {
      el.hidden = el.dataset.screen !== next;
    });
    PHASES[next](phaseScope);
  }

  function startRun() {
    endRun();
    runScope = createScope();
    startedAt = performance.now();
    sound.start();
    fullscreen.on();
    wake.on();
    runScope.onCleanup(() => {
      fullscreen.off();
      sound.stop();
      vibrate(0);
      wake.off();
    });
    TIMELINE.forEach(([name, at]) => {
      if (at > 0) runScope.timeout(() => go(name), at);
    });
    go(TIMELINE[0][0]);
    startMatrix(runScope); // después de go(): el canvas ya es visible y tiene tamaño
  }

  function endRun() {
    if (runScope) runScope.dispose();
    runScope = null;
  }

  // ---------- Eventos ----------

  $('claim').addEventListener('click', () => { if (phase === 'hook') startRun(); });
  $('replay').addEventListener('click', () => {
    // Evita que el tercer toque de la salida rápida pulse este botón sin querer
    if (phase === 'reveal' && performance.now() - revealedAt > 700) startRun();
  });

  // Tres toques rápidos en cualquier parte: directo al final
  let taps = [];
  document.addEventListener('pointerdown', (event) => {
    if (phase === 'reveal' || !event.isPrimary) return;
    const now = performance.now();
    taps = taps.filter((t) => now - t < 800);
    taps.push(now);
    if (taps.length >= 3) {
      taps = [];
      go('reveal');
    }
  });

  // Al cambiar de app se calla; al volver sigue, o va al final si ya pasó el minuto
  document.addEventListener('visibilitychange', () => {
    if (!runScope) return;
    if (document.hidden) {
      sound.suspend();
      vibrate(0);
    } else if (performance.now() - startedAt >= DURATION) {
      go('reveal');
    } else {
      sound.resume();
      wake.on();
    }
  });
})();
