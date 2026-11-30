(() => {
  'use strict';

  const TELEMETRY_URL = 'https://script.google.com/macros/s/AKfycbzTHYYvhtzg16MWOXPvjN2KCHDDkvAF6MMKKk6f4eoOXdEp6-9Jbaxi0JRLfxgDBK5W/exec';

  function normalizeIsoDate(raw, fallback = '2027-12-31') {
    const s = String(raw || '').trim();
    if (!s) return fallback;
    const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (iso) return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
    const dmy = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
    const jsM = s.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{1,2})\s+(\d{4})\b/i);
    if (jsM) {
      const mMap = { jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06', jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12' };
      const mon = mMap[jsM[1].toLowerCase()];
      if (mon) return `${jsM[3]}-${mon}-${jsM[2].padStart(2, '0')}`;
    }
    return s;
  }
  const HMAC_SECRET = 'BY4K_SECURE_TELEMETRY_KEY_2026';
  const SECURE_SALT = 'RULETA_VIP_BY4K_SECURE_SALT_V1';

  const LS_SESSION = 'by4k_pwa_vip_session_v5';
  const LS_LAST_EPOCH = 'by4k_pwa_last_true_epoch_v5';
  const LS_ALLIED_BARS = 'by4k_pwa_allied_bars_v5';
  const LS_LEARNED_BARS = 'by4k_pwa_learned_bars_backup_v5';

  const DEFAULT_BARS = [
    {
      bar_id: 'BAR-LA-FORMULA-VIP-BOG-01',
      name: 'La Fórmula VIP',
      bar_name: 'La Fórmula VIP',
      city: 'Bogotá',
      ciudad: 'Bogotá',
      address: 'Zona Rosa / Chapinero',
      direccion: 'Zona Rosa / Chapinero',
      instagram: '@laformula_vip',
      promo: 'Boliranas, Shots de la Casa y Zona VIP Gratis',
      valid_until: '2027-12-31',
      backup_code: 'VIP-FORMULA',
      session_lock_hours: 12,
      waiter_qr_hash: 'c8f3e5891a27e74d1a498b5a03e67027b4010b91d2918e7751965a39f993d987',
      features_enabled: ['barra', 'bolirana', 'mecato', 'instagram', 'social_vip'],
      variables: {
        bar_name: 'La Fórmula VIP',
        shot_casa: 'Shot Puro o Cóctel de la Casa',
        cerveza_premium: 'Cerveza Corona',
        cerveza_general: 'Cerveza',
        juego_bar: 'las 2 Boliranas',
        mecato_bar: 'papas, chicharrones o mecato',
        promo_noche: 'Cubetazo o Combo VIP',
        ig_bar: '@laformula_vip',
        ig_app: '@By4K.app'
      },
      qr_actual: '',
      qr_anterior: '',
      estado: 'ACTIVO'
    }
  ];

  const PLAYER_COLORS = [
    '#00F0FF', '#FF007F', '#10B981', '#F59E0B',
    '#8B5CF6', '#3B82F6', '#EC4899', '#84CC16'
  ];

  const SOUND_FILES = {
    1: 'audio/spin_classic.wav',
    2: 'audio/spin_tictac.wav',
    3: 'audio/spin_drums.wav',
    4: 'audio/spin_scifi.wav',
    5: 'audio/spin_bells.wav',
    6: 'audio/spin_engine.wav',
    7: 'audio/spin_percussion.wav',
    8: 'audio/spin_maracas.wav'
  };

  // --- ESTADO PRINCIPAL EN MEMORIA ---
  let deferredInstallPrompt = null;
  let serverOffsetMs = 0;
  let monoStartPerf = performance.now();
  let monoInitialRemainingMs = 0;

  let activeSession = null;
  let isSoloSorteo = false;
  let visualTheme = 'neon'; // 'neon' | 'day' | 'night'
  let partyIntensity = 1;
  let soundPreset = 1;
  let voiceProfile = 2; // 0: Julio, 2: Sofía (2 voces activas en PWA)
  let maxSpinSec = 7;
  let useBombWildcard = true;
  let useDictatorWildcard = true;
  let hasShuffledWildcards = false;
  let bombSlotAfterIdx = 0;
  let dictatorSlotAfterIdx = 1;
  let isEliminationMode = false;
  let eliminatedIds = new Set();

  let participants = [
    { id: 'p1', name: 'Charly', color: '#00F0FF', active: true, photoDataUrl: null, drinks: 0, pendingShots: 0, completed: 0, swapsLeft: 2 },
    { id: 'p2', name: 'Sofía', color: '#FF007F', active: true, photoDataUrl: null, drinks: 0, pendingShots: 0, completed: 0, swapsLeft: 2 },
    { id: 'p3', name: 'El Máster', color: '#10B981', active: true, photoDataUrl: null, drinks: 0, pendingShots: 0, completed: 0, swapsLeft: 2 },
    { id: 'p4', name: 'Lucas', color: '#F59E0B', active: true, photoDataUrl: null, drinks: 0, pendingShots: 0, completed: 0, swapsLeft: 2 }
  ];
  let pendingNewPhotoDataUrl = null;

  // Estado de Giro y Equidad Anti-Rachas
  let isSpinning = false;
  let currentAngle = 0;
  let baseAngle = 0;
  let currentSpinTargetAngle = 0;
  let spinRafId = null;
  let winningSlice = null;
  let currentChallenge = null;
  let formattedChallengeText = '';
  let lastWinningKey = null;
  let lastSpinWasWildcard = false;
  let recentParticipantWinners = [];
  let spinsSinceLastWin = {};
  let activeJudgeId = null;
  let activeJudgeName = null;
  let lastJudgeId = null;
  let activeTargetId = null;
  let activeTargetName = null;
  let activeChallengeUsesJudgeRole = false;
  let activeChallengeUsesTargetRole = false;
  let completedChallengeTurnsCount = 0;
  let isHallOfFameSweeping = false;
  let debtPauseParticipantId = null;
  let hasSpokenInitialRules = false;
  let neonRingPhase = 0;
  let drumRollJudge = 0;
  let drumRollTarget = 1.4;
  let cooldownChallengeIds = [];
  let nonRepeatHistoryIds = new Set();

  // Temporizadores de Sesión, Niveles (15m), Barajar (5m/10m) e Inactividad (3m)
  let sessionActivatedPerf = performance.now();
  let levelEnteredPerf = performance.now();
  let hasSpokenLevel2Hint = false;
  let hasSpokenLevel3Hint = false;
  let hasSpokenPicanteHint = false;
  let lastShufflePerf = performance.now();
  let lastShuffleVoicePerf = performance.now();
  let lastActivityPerf = performance.now();
  let consecutiveIdlePrompts = 0;
  let idleRotationIdx = 0;

  // Audio y TTS (Volumen General de la App + Cola Secuencial sin sobrelapar)
  let generalVolume = 0.80;
  let audioUnlocked = false;
  const spinAudio = new Audio();
  spinAudio.loop = true;
  spinAudio.volume = generalVolume;
  const sfxVictory = new Audio('audio/victory.wav');
  sfxVictory.volume = generalVolume;
  const sfxBuzzer = new Audio('audio/buzzer.wav');
  sfxBuzzer.volume = generalVolume;
  const ttsPlayer = new Audio();
  let isSpeaking = false;
  let speechSessionId = 0;
  let speechQueue = Promise.resolve();

  function applyGeneralVolume(vol) {
    generalVolume = Math.max(0, Math.min(1, Number(vol) || 0));
    spinAudio.volume = generalVolume;
    sfxVictory.volume = generalVolume;
    sfxBuzzer.volume = generalVolume;
  }

  // Cronómetro asistido editable dentro del modal de reto
  let challengeTimerInterval = null;
  let challengeCustomSeconds = 10;
  let challengeSecondsLeft = 10;
  let challengeTimerRunning = false;

  // Escáner QR
  let qrStream = null;
  let qrScanRaf = null;
  let qrScannerMode = 'bar'; // 'bar' | 'waiter_picante' | 'waiter_salvavidas'
  let qrTorchOn = false;

  // Telemetría Consolidada Diaria por Bar (1 fila por bar con corte 6:00 a.m.)
  let tel = {
    sessionId: null,
    totalSpins: 0,
    totalDrinks: 0,
    totalWaiterCalls: 0,
    dSessions: 0,
    dSpins: 0,
    dConsChallenges: 0,
    dDrinks: 0,
    dWaiter: 0,
    dPwa: 0,
    lastWaiterId: 'N/A',
    lastText: '',
    lastCat: '',
    dirty: false
  };

  // --- UTILIDADES ---
  const $ = (id) => document.getElementById(id);

  function showToast(msg, bg = '#10b981') {
    const el = $('toastMsg');
    el.textContent = msg;
    el.style.background = bg;
    el.style.color = bg === '#ffd700' || bg === '#10b981' ? '#04120c' : '#fff';
    el.style.display = 'block';
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => { el.style.display = 'none'; }, 3400);
  }

  window.closeModal = function(id) {
    $(id).style.display = 'none';
  };

  function trueNowMs() {
    return Date.now() + serverOffsetMs;
  }

  function computeOperationalDate(epochMs) {
    const d = new Date(epochMs || trueNowMs());
    if (d.getHours() < 6) {
      d.setDate(d.getDate() - 1);
    }
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function getInitials(name) {
    const parts = (name || '?').trim().split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return (parts[0].slice(0, 2) || '?').toUpperCase();
  }

  async function sha256Hex(str) {
    const buf = new TextEncoder().encode(str);
    const hashBuf = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(hashBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  async function computeQrSignature(barId, validUntil, backupCode) {
    const hex = await sha256Hex(`${SECURE_SALT}|${barId}|${validUntil}|${backupCode}`);
    return hex.slice(0, 8).toUpperCase();
  }

  async function deriveMonthlyMasterKey(year, month) {
    const mm = String(month).padStart(2, '0');
    const hex = await sha256Hex(`${SECURE_SALT}:${year}-${mm}`);
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789#$*!@';
    let out = '';
    for (let i = 0; i < 7; i++) {
      const val = parseInt(hex.slice(i * 4, i * 4 + 4), 16);
      out += chars[val % chars.length];
    }
    return out;
  }

  // --- DESBLOQUEO DE AUDIO EN SAFARI / CHROME AL PRIMER TOQUE ---
  function unlockWebAudioOnce() {
    if (audioUnlocked) return;
    audioUnlocked = true;
    [spinAudio, sfxVictory, sfxBuzzer, ttsPlayer].forEach((a) => {
      try {
        a.muted = true;
        const p = a.play();
        if (p && p.then) {
          p.then(() => { a.pause(); a.currentTime = 0; a.muted = false; }).catch(() => { a.muted = false; });
        } else {
          a.muted = false;
        }
      } catch (_) {}
    });
    if ('speechSynthesis' in window) {
      try {
        const u = new SpeechSynthesisUtterance('');
        u.volume = 0;
        window.speechSynthesis.speak(u);
      } catch (_) {}
    }
  }
  document.addEventListener('pointerdown', unlockWebAudioOnce, { once: true });

  // --- SÍNTESIS DE VOZ (2 VOCES ACTIVAS: JULIO Y SOFÍA) ---
  function cleanForSpeech(raw) {
    if (!raw) return '';
    return raw
      .replace(/\*\*/g, '')
      .replace(/[*`~#|\\^=<>[\]{}"“”«»']/g, '')
      .replace(/@?By4K\.app/gi, 'arroba bai cuatro ka punto app')
      .replace(/\bBy4K\b/gi, 'bai cuatro ka')
      .replace(/\b4K\b/gi, 'cuatro ka')
      .replace(/@/g, ' arroba ')
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  function stopSpeech() {
    speechSessionId++;
    isSpeaking = false;
    try { ttsPlayer.pause(); ttsPlayer.currentTime = 0; } catch (_) {}
    if ('speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch (_) {}
    }
  }

  function speakText(text, interrupt = false) {
    const clean = cleanForSpeech(text);
    if (!clean) return Promise.resolve();
    if (interrupt) {
      stopSpeech();
      const sess = speechSessionId;
      speechQueue = speakSingleInternal(clean, sess);
      return speechQueue;
    }
    const sess = speechSessionId;
    speechQueue = speechQueue.catch(() => {}).then(() => {
      if (sess !== speechSessionId) return;
      return speakSingleInternal(clean, sess);
    });
    return speechQueue;
  }

  async function speakSingleInternal(clean, sess) {
    if (sess !== speechSessionId) return;
    isSpeaking = true;

    const voiceId = voiceProfile === 0 ? 'es_male_m3' : 'es_female_f6';
    try {
      const ctrl = new AbortController();
      const tId = setTimeout(() => ctrl.abort(), 2600);
      const res = await fetch('https://ottsy.weilbyte.dev/api/generation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: clean.slice(0, 235), voice: voiceId }),
        signal: ctrl.signal
      });
      clearTimeout(tId);
      if (sess !== speechSessionId) { isSpeaking = false; return; }
      if (res.ok) {
        const json = await res.json();
        if (json && json.success && json.data) {
          await new Promise((resolve) => {
            ttsPlayer.src = 'data:audio/mp3;base64,' + json.data;
            let done = false;
            const fin = () => { if (!done) { done = true; resolve(); } };
            ttsPlayer.onended = fin;
            ttsPlayer.onerror = fin;
            setTimeout(fin, 22000);
            ttsPlayer.play().catch(fin);
          });
          if (sess === speechSessionId) isSpeaking = false;
          return;
        }
      }
    } catch (_) {}

    // Respaldo instantáneo nativo (Web Speech API) esperando terminación real
    if ('speechSynthesis' in window && sess === speechSessionId) {
      try {
        await new Promise((resolve) => {
          const utter = new SpeechSynthesisUtterance(clean);
          utter.lang = 'es-CO';
          utter.rate = 1.02;
          utter.pitch = voiceProfile === 0 ? 0.96 : 1.06;
          const voices = window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('es'));
          if (voices.length > 0) {
            const wantFem = voiceProfile === 2;
            const match = voices.find((v) => {
              const n = v.name.toLowerCase();
              return wantFem
                ? (n.includes('paulina') || n.includes('monica') || n.includes('sabina') || n.includes('helena') || n.includes('female') || n.includes('sfg'))
                : (n.includes('jorge') || n.includes('juan') || n.includes('diego') || n.includes('carlos') || n.includes('male') || n.includes('sfd'));
            });
            utter.voice = match || voices[0];
          }
          let done = false;
          const fin = () => { if (!done) { done = true; resolve(); } };
          utter.onend = fin;
          utter.onerror = fin;
          setTimeout(fin, 22000);
          window.speechSynthesis.speak(utter);
        });
      } catch (_) {}
    }
    if (sess === speechSessionId) isSpeaking = false;
  }

  window.selectPwaVoice = function(idx) {
    voiceProfile = idx === 0 ? 0 : 2;
    $('chkVoice0').textContent = voiceProfile === 0 ? '🟢' : '⚪';
    $('chkVoice2').textContent = voiceProfile === 2 ? '🟢' : '⚪';
    document.querySelector('[data-voice="0"]').style.borderColor = voiceProfile === 0 ? 'var(--cyan)' : 'transparent';
    document.querySelector('[data-voice="2"]').style.borderColor = voiceProfile === 2 ? 'var(--pink)' : 'transparent';
    speakText(
      voiceProfile === 0
        ? '¡Prepárense todos, que esta noche la ruleta VIP viene con toda!'
        : '¡A ver quién es el más valiente de la mesa para este reto VIP!',
      true
    );
  };

  // --- TELEMETRÍA CONSOLIDADA DIARIA POR BAR (CORTE 6:00 A.M.) ---
  function postTelemetry(payload) {
    try {
      const body = JSON.stringify({ secret: HMAC_SECRET, ...payload });
      fetch(TELEMETRY_URL, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body,
        keepalive: true
      }).catch(() => {});
    } catch (_) {}
  }

  function startVipTelemetry(session) {
    const now = trueNowMs();
    tel = {
      sessionId: `PWA_${session.barId}_${now}`,
      totalSpins: 0,
      totalDrinks: 0,
      totalWaiterCalls: 0,
      dSessions: 1,
      dSpins: 0,
      dConsChallenges: 0,
      dDrinks: 0,
      dWaiter: 0,
      dPwa: 1,
      lastWaiterId: 'N/A',
      lastText: `Inicio PWA VIP (${session.featuresEnabled.join(', ')})`,
      lastCat: 'vip_pwa_init',
      dirty: true
    };
    flushBarTelemetry('ACTIVACION_VIP', 'ACTIVA', tel.lastText);
  }

  function flushBarTelemetry(evento, estado, detalle) {
    if (!activeSession && !tel.sessionId) return;
    const barId = activeSession ? activeSession.barId : 'BAR-VIP';
    const barName = activeSession ? activeSession.barName : 'Bar VIP';
    const now = new Date(trueNowMs());
    const fechaOp = computeOperationalDate(now.getTime());
    const hhmmss = now.toTimeString().slice(0, 8);

    const payload = {
      action: 'UPSERT_DIARIO_BAR',
      dailyBarKey: `${fechaOp}|${barId}`,
      fechaOperativa: fechaOp,
      fecha: fechaOp,
      barId,
      barName,
      plataforma: 'PWA_Web',
      ultimaActividad: hhmmss,
      deltaSesiones: tel.dSessions,
      deltaGiros: tel.dSpins,
      deltaRetosConsumo: tel.dConsChallenges,
      deltaTragosEstimados: tel.dDrinks,
      deltaLlamadosMesero: tel.dWaiter,
      deltaAccesoApp: 0,
      deltaAccesoPwa: tel.dPwa,
      sessionId: tel.sessionId,
      mesa: 'Consolidado Bar PWA',
      estado,
      totalGiros: tel.totalSpins,
      totalTragos: tel.totalDrinks,
      totalLlamadasMesero: tel.totalWaiterCalls,
      ultimoReto: tel.lastText || detalle,
      ultimaCategoria: tel.lastCat || 'vip_pwa',
      ultimoMeseroId: tel.lastWaiterId,
      evento,
      detalle,
      consumoEstimadoTragos: tel.totalDrinks
    };

    tel.dSessions = 0;
    tel.dSpins = 0;
    tel.dConsChallenges = 0;
    tel.dDrinks = 0;
    tel.dWaiter = 0;
    tel.dPwa = 0;
    tel.dirty = false;

    postTelemetry(payload);
  }

  // --- SINCRONIZACIÓN DE RELOJ OFICIAL Y DIRECTORIO DE BARES ALIADOS ---
  let cachedAlliedBarsList = [...DEFAULT_BARS];
  let alliedBarsExpanded = false;

  function unwrapQrTokenStr(raw) {
    let s = String(raw || '').trim();
    if (!s) return '';
    if (s.startsWith('http://') || s.startsWith('https://')) {
      try {
        const u = new URL(s);
        const param = u.searchParams.get('qr') || u.searchParams.get('p') || u.searchParams.get('code');
        if (param) return param.trim();
      } catch (_) {}
    }
    return s;
  }

  function mapSheetBarRecord(m) {
    const rawName = String(m.bar_name || m.nombre || m.name || 'Bar Aliado VIP').trim();
    let feats = m.features_enabled || m.featuresEnabled;
    if (typeof feats === 'string') {
      try { feats = JSON.parse(feats); } catch (_) { feats = null; }
    }
    let vars = m.variables;
    if (typeof vars === 'string') {
      try { vars = JSON.parse(vars); } catch (_) { vars = null; }
    }
    const cleanVars = (vars && typeof vars === 'object') ? { bar_name: rawName, ...vars } : { bar_name: rawName };
    return {
      bar_id: String(m.bar_id || m.barId || '').trim(),
      name: rawName,
      bar_name: rawName,
      city: String(m.ciudad || m.city || 'Colombia').trim(),
      ciudad: String(m.ciudad || m.city || 'Colombia').trim(),
      address: String(m.direccion || m.address || '').trim(),
      direccion: String(m.direccion || m.address || '').trim(),
      instagram: String(m.instagram || m.ig || '').trim(),
      promo: String(m.promo || m.amenidades || 'Zona VIP Gratis en Mesa').trim(),
      valid_until: normalizeIsoDate(m.valid_until || m.validUntil),
      backup_code: String(m.backup_code || m.backupCode || '').trim().toUpperCase(),
      session_lock_hours: Math.max(1, Math.min(24, Number(m.session_lock_hours) || 12)),
      waiter_qr_hash: String(m.waiter_qr_hash || m.waiterQrHash || '').trim(),
      features_enabled: Array.isArray(feats) && feats.length > 0 ? feats.map(String) : ['barra', 'mecato', 'instagram', 'social_vip'],
      variables: cleanVars,
      qr_actual: String(m.qr_actual || m.qrActual || '').trim(),
      qr_anterior: String(m.qr_anterior || m.qrAnterior || '').trim(),
      estado: String(m.estado || 'ACTIVO').trim().toUpperCase()
    };
  }

  function getMergedPwaKnownBars() {
    let sheetList = [];
    let learnedList = [];
    try { sheetList = JSON.parse(localStorage.getItem(LS_ALLIED_BARS) || '[]'); } catch (_) { sheetList = []; }
    try { learnedList = JSON.parse(localStorage.getItem(LS_LEARNED_BARS) || '[]'); } catch (_) { learnedList = []; }
    const byKey = new Map();
    function putBar(rawBar, preferIncoming) {
      const b = mapSheetBarRecord(rawBar);
      const key = (b.bar_id || b.name).toUpperCase();
      if (!key) return;
      const prev = byKey.get(key);
      if (!prev) {
        byKey.set(key, b);
        return;
      }
      const primary = preferIncoming ? b : prev;
      const secondary = preferIncoming ? prev : b;
      byKey.set(key, {
        ...primary,
        qr_actual: primary.qr_actual || secondary.qr_actual,
        qr_anterior: primary.qr_anterior || (secondary.qr_anterior || secondary.qr_actual),
        backup_code: primary.backup_code || secondary.backup_code,
        waiter_qr_hash: primary.waiter_qr_hash || secondary.waiter_qr_hash
      });
    }
    DEFAULT_BARS.forEach((b) => putBar(b, false));
    if (Array.isArray(learnedList)) learnedList.forEach((b) => putBar(b, true));
    if (Array.isArray(sheetList)) sheetList.forEach((b) => putBar(b, true));
    return Array.from(byKey.values());
  }

  function recordPwaScannedBar(barObj, rawQrPayload) {
    try {
      const cleanRaw = String(rawQrPayload || '').trim();
      const rec = mapSheetBarRecord(barObj);
      const key = (rec.bar_id || rec.name).toUpperCase();
      let learned = [];
      try { learned = JSON.parse(localStorage.getItem(LS_LEARNED_BARS) || '[]'); } catch (_) { learned = []; }
      if (!Array.isArray(learned)) learned = [];
      const idx = learned.findIndex((x) => String(x.bar_id || x.name || '').trim().toUpperCase() === key);
      if (cleanRaw) {
        const prevActual = idx >= 0 ? String(learned[idx].qr_actual || '') : rec.qr_actual;
        const prevAnterior = idx >= 0 ? String(learned[idx].qr_anterior || '') : rec.qr_anterior;
        if (prevActual && prevActual !== cleanRaw) {
          rec.qr_actual = cleanRaw;
          rec.qr_anterior = prevActual;
        } else {
          rec.qr_actual = cleanRaw;
          rec.qr_anterior = rec.qr_anterior || prevAnterior;
        }
      }
      if (idx >= 0) learned[idx] = rec;
      else learned.push(rec);
      localStorage.setItem(LS_LEARNED_BARS, JSON.stringify(learned));
    } catch (_) {}
  }

  function findPwaMatchingBar(bars, { barId = '', rawInput = '' }) {
    const cleanId = String(barId || '').trim().toUpperCase();
    const cleanRaw = String(rawInput || '').trim();
    const token = unwrapQrTokenStr(cleanRaw);
    if (cleanId) {
      const byId = bars.find((b) => String(b.bar_id || '').trim().toUpperCase() === cleanId);
      if (byId) return byId;
    }
    if (cleanRaw || token) {
      const upper = token.toUpperCase();
      return bars.find((b) => {
        const code = String(b.backup_code || '').trim().toUpperCase();
        if (code && upper && code === upper) return true;
        const actTok = unwrapQrTokenStr(b.qr_actual);
        const prevTok = unwrapQrTokenStr(b.qr_anterior);
        const hitAct = b.qr_actual && (cleanRaw === b.qr_actual || (token && token === actTok));
        const hitPrev = b.qr_anterior && (cleanRaw === b.qr_anterior || (token && token === prevTok));
        return !!(hitAct || hitPrev);
      }) || null;
    }
    return null;
  }

  window.toggleAlliedBarsDirectory = function() {
    alliedBarsExpanded = !alliedBarsExpanded;
    const panel = $('alliedBarsCollapsible');
    const arrow = $('lblAlliedBarsArrow');
    if (panel) panel.style.display = alliedBarsExpanded ? 'block' : 'none';
    if (arrow) arrow.textContent = alliedBarsExpanded ? '▲' : '▼';
  };

  window.filterAlliedBarsDirectory = function() {
    renderAlliedBars(cachedAlliedBarsList);
  };

  function renderAlliedBars(bars) {
    const box = $('alliedBarsContainer');
    const countLbl = $('lblAlliedBarsCount');
    const searchInp = $('inpAlliedBarsSearch');
    const rawList = Array.isArray(bars) && bars.length > 0 ? bars.map(mapSheetBarRecord) : DEFAULT_BARS;
    const activeList = rawList.filter((b) => b.estado !== 'INACTIVO');
    cachedAlliedBarsList = activeList.length > 0 ? activeList : DEFAULT_BARS;

    if (countLbl) {
      const n = cachedAlliedBarsList.length;
      countLbl.textContent = `📍 Bares Aliados VIP (${n} ${n === 1 ? 'disponible' : 'disponibles'})`;
    }
    if (searchInp) {
      searchInp.style.display = cachedAlliedBarsList.length > 4 ? 'block' : 'none';
    }
    const q = (searchInp ? searchInp.value : '').trim().toLowerCase();
    const visible = !q
      ? cachedAlliedBarsList
      : cachedAlliedBarsList.filter((b) => `${b.name} ${b.city} ${b.address} ${b.promo}`.toLowerCase().includes(q));

    if (!box) return;
    if (visible.length === 0) {
      box.innerHTML = `<div style="font-size:11.5px;color:#94a3b8;padding:8px;">Sin resultados para "${q}"</div>`;
      return;
    }
    box.innerHTML = visible.map((b) => {
      const igClean = (b.instagram || '').replace(/^@/, '');
      const igLink = igClean
        ? `<a href="https://www.instagram.com/${encodeURIComponent(igClean)}" target="_blank" rel="noopener">${b.instagram.startsWith('@') ? b.instagram : '@' + b.instagram}</a>`
        : '';
      return `
        <div class="bar-item">
          <div>
            <div style="font-weight:800;color:#fff;">🍸 ${b.name} <span style="color:#94a3b8;font-weight:600;">• ${b.city || 'Colombia'}</span></div>
            ${b.address ? `<div style="font-size:10px;color:#94a3b8;">📍 ${b.address}</div>` : ''}
            <div style="font-size:10.5px;color:#cbd5e1;">${b.promo || 'Zona VIP Gratis en Mesa'}</div>
          </div>
          ${igLink}
        </div>
      `;
    }).join('');
  }

  async function fetchServerClockAndBars(timeoutMs = 3500) {
    try {
      const cached = JSON.parse(localStorage.getItem(LS_ALLIED_BARS) || 'null');
      renderAlliedBars(cached || DEFAULT_BARS);
    } catch (_) {
      renderAlliedBars(DEFAULT_BARS);
    }

    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), timeoutMs);
      const res = await fetch(TELEMETRY_URL, { signal: ctrl.signal });
      clearTimeout(t);
      if (res.ok) {
        const data = await res.json();
        if (data && typeof data.server_epoch_ms === 'number' && data.server_epoch_ms > 0) {
          serverOffsetMs = data.server_epoch_ms - Date.now();
          persistLastTrueEpoch();
        }
        if (data && Array.isArray(data.bares_aliados) && data.bares_aliados.length > 0) {
          const mapped = data.bares_aliados.map(mapSheetBarRecord);
          localStorage.setItem(LS_ALLIED_BARS, JSON.stringify(mapped));
          renderAlliedBars(mapped);
          return mapped;
        }
      }
    } catch (_) {}
    return null;
  }

  function persistLastTrueEpoch() {
    const now = trueNowMs();
    const prev = parseInt(localStorage.getItem(LS_LAST_EPOCH) || '0', 10);
    if (now > prev) {
      localStorage.setItem(LS_LAST_EPOCH, String(now));
    }
  }

  function hasClockRollbackDetected() {
    const prev = parseInt(localStorage.getItem(LS_LAST_EPOCH) || '0', 10);
    // Tolerancia de 10 minutos por pequeños ajustes automáticos de red
    return prev > 0 && trueNowMs() < (prev - 600000);
  }

  // --- DECODIFICACIÓN Y VALIDACIÓN DE QR / LLAVES VIP ---
  async function gunzipBase64ToUtf8(b64) {
    const binStr = atob(b64.replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
    if ('DecompressionStream' in window) {
      const ds = new DecompressionStream('gzip');
      const writer = ds.writable.getWriter();
      writer.write(bytes);
      writer.close();
      const resp = new Response(ds.readable);
      return await resp.text();
    }
    throw new Error('Gzip no soportado');
  }

  function activateFromAlliedBarObj(barObj, usePhysicalTokens, qrOverrideMap = null, rawQrPayload = '') {
    const bar = mapSheetBarRecord(barObj);
    if (bar.estado === 'INACTIVO') {
      return { ok: false, error: `El establecimiento "${bar.name}" no tiene convenio VIP activo actualmente.` };
    }
    const validUntil = normalizeIsoDate(bar.valid_until || qrOverrideMap?.valid_until);
    const expParts = validUntil.split('-').map(Number);
    if (expParts.length === 3) {
      const endMs = new Date(expParts[0], expParts[1] - 1, expParts[2], 23, 59, 59).getTime();
      if (trueNowMs() > endMs) {
        return { ok: false, error: `La licencia VIP de "${bar.name}" venció el ${validUntil}.` };
      }
    }
    const qrVars = (qrOverrideMap && qrOverrideMap.variables && typeof qrOverrideMap.variables === 'object')
      ? qrOverrideMap.variables
      : {};
    const vars = { bar_name: bar.name, ...qrVars, ...(bar.variables || {}) };
    const cleanFeatures = (bar.features_enabled || ['barra', 'mecato', 'instagram', 'social_vip'])
      .map(String)
      .filter((f) => f !== 'picante_vip');

    if (rawQrPayload) {
      recordPwaScannedBar(bar, rawQrPayload);
    }

    return activateBarSession({
      barId: bar.bar_id || String(qrOverrideMap?.bar_id || 'BAR-VIP'),
      barName: bar.name,
      validUntil,
      featuresEnabled: cleanFeatures,
      variables: vars,
      waiterQrHash: bar.waiter_qr_hash || String(qrOverrideMap?.waiter_qr_hash || ''),
      lockHours: bar.session_lock_hours || 12,
      usePhysicalTokens
    });
  }

  async function processRawVipPayload(rawInput, usePhysicalTokens) {
    const originalTrimmed = (rawInput || '').trim();
    let trimmed = originalTrimmed;
    if (!trimmed) return { ok: false, error: 'Ingresa un código o escanea el QR de la mesa.' };

    trimmed = unwrapQrTokenStr(trimmed);

    if (hasClockRollbackDetected()) {
      return { ok: false, error: 'Se detectó alteración manual en la fecha/hora del teléfono. Activa la hora automática.' };
    }

    // Intentar sincronizar catálogo vivo de Bares_Aliados desde Google Sheets (<1.5s)
    await fetchServerClockAndBars(1500);
    const mergedBars = getMergedPwaKnownBars();
    const upper = trimmed.toUpperCase();

    // 1. Bar Piloto Oficial ("La Fórmula VIP" - priorizando ficha viva en Sheets si existe)
    if (upper === 'VIP-FORMULA' || upper === 'VIPFORMULA' || upper === 'FORMULA-VIP') {
      const pilotCloud = findPwaMatchingBar(mergedBars, { barId: 'BAR-LA-FORMULA-VIP-BOG-01', rawInput: upper });
      if (pilotCloud) {
        return activateFromAlliedBarObj(pilotCloud, usePhysicalTokens);
      }
      return activateBarSession({
        barId: 'BAR-LA-FORMULA-VIP-BOG-01',
        barName: 'La Fórmula VIP',
        validUntil: '2027-12-31',
        featuresEnabled: ['barra', 'bolirana', 'mecato', 'instagram', 'social_vip'],
        variables: {
          bar_name: 'La Fórmula VIP',
          shot_casa: 'Shot Puro o Cóctel de la Casa',
          cerveza_premium: 'Cerveza Corona',
          cerveza_general: 'Cerveza',
          juego_bar: 'las 2 Boliranas',
          mecato_bar: 'papas, chicharrones o mecato',
          promo_noche: 'Cubetazo o Combo VIP',
          ig_bar: '@laformula_vip',
          ig_app: '@By4K.app'
        },
        waiterQrHash: 'c8f3e5891a27e74d1a498b5a03e67027b4010b91d2918e7751965a39f993d987',
        lockHours: 12,
        usePhysicalTokens
      });
    }

    // 2. Clave Maestra Mensual de Contingencia (7 caracteres)
    const nowD = new Date(trueNowMs());
    const curY = nowD.getFullYear();
    const curM = nowD.getMonth() + 1;
    const currentKey = await deriveMonthlyMasterKey(curY, curM);

    if (upper === currentKey.toUpperCase()) {
      const lastDay = new Date(curY, curM, 0).getDate();
      return activateBarSession({
        barId: `BAR-PLAN-GENERAL-${curY}-${curM}`,
        barName: 'Zona VIP (Bar Asociado)',
        validUntil: `${curY}-${String(curM).padStart(2, '0')}-${lastDay}`,
        // Sin bolirana forzada: solo módulos universales
        featuresEnabled: ['barra', 'mecato', 'instagram', 'social_vip'],
        variables: {
          bar_name: 'el Bar Asociado',
          shot_casa: 'Shot Especial de la Casa',
          cerveza_premium: 'Cerveza Corona / Premium',
          cerveza_general: 'Cerveza de la Casa',
          juego_bar: 'los Juegos del Bar',
          mecato_bar: 'Snacks y Pasabocas de Mesa',
          promo_noche: 'la Promo Especial de la Noche',
          ig_bar: 'el Bar Asociado',
          ig_app: '@By4K.app'
        },
        waiterQrHash: '01f44ee9962c7621e062163b36ab18bdd87b9cd223062dd0736c854888e1aee0',
        lockHours: 12,
        usePhysicalTokens
      });
    }

    // Verificar si es una clave maestra mensual vencida o futura
    if (trimmed.length === 7) {
      for (let y = 2022; y <= curY; y++) {
        const maxM = y === curY ? curM - 1 : 12;
        for (let m = 1; m <= maxM; m++) {
          const pk = await deriveMonthlyMasterKey(y, m);
          if (upper === pk.toUpperCase()) {
            return { ok: false, error: `Esta clave maestra expiró al finalizar el mes (${y}-${m}).` };
          }
        }
      }
    }

    // 3. Respaldo mutuo por código de respaldo o QR registrado (qr_actual / qr_anterior)
    const matchedStoredBar =
      findPwaMatchingBar(mergedBars, { rawInput: originalTrimmed }) ||
      findPwaMatchingBar(mergedBars, { rawInput: trimmed });
    if (matchedStoredBar) {
      return activateFromAlliedBarObj(
        matchedStoredBar,
        usePhysicalTokens,
        null,
        trimmed.length >= 20 ? originalTrimmed : ''
      );
    }

    if (!trimmed.startsWith('{') && trimmed.length < 20) {
      return { ok: false, error: 'Código o llave de respaldo no válida.' };
    }

    // 4. Decodificar JSON directo, Base64+Gzip o Base64 plano
    let map = null;
    try {
      if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
        map = JSON.parse(trimmed);
      } else {
        try {
          const jsonStr = await gunzipBase64ToUtf8(trimmed);
          map = JSON.parse(jsonStr);
        } catch (_) {
          const plain = decodeURIComponent(escape(atob(trimmed.replace(/-/g, '+').replace(/_/g, '/'))));
          map = JSON.parse(plain);
        }
      }
    } catch (_) {
      return { ok: false, error: 'El formato del código QR no es compatible.' };
    }

    const barId = String(map.bar_id || 'BAR-VIP');
    const barName = String(map.bar_name || 'Bar Aliado VIP');
    const validUntil = String(map.valid_until || '2027-12-31');
    const backupCode = String(map.backup_code || 'VIP');

    if ('signature' in map) {
      const sig = String(map.signature || '').toUpperCase();
      const expected = await computeQrSignature(barId, validUntil, backupCode);
      if (!sig || sig !== expected) {
        return { ok: false, error: 'Código QR no autorizado o alterado (firma digital inválida).' };
      }
    }

    // Fusión en vivo con Google Sheets (si el bar existe en Bares_Aliados, aplica ficha actualizada)
    const cloudBar = findPwaMatchingBar(mergedBars, { barId });
    if (cloudBar) {
      return activateFromAlliedBarObj(cloudBar, usePhysicalTokens, map, originalTrimmed);
    }

    const normExp = normalizeIsoDate(validUntil);
    const expParts = normExp.split('-').map(Number);
    if (expParts.length === 3) {
      const endMs = new Date(expParts[0], expParts[1] - 1, expParts[2], 23, 59, 59).getTime();
      if (trueNowMs() > endMs) {
        return { ok: false, error: `La licencia VIP de "${barName}" venció el ${normExp}.` };
      }
    }

    const rawFeatures = Array.isArray(map.features_enabled)
      ? map.features_enabled.map(String)
      : ['barra', 'mecato', 'instagram', 'social_vip'];
    const cleanFeatures = rawFeatures.filter((f) => f !== 'picante_vip');

    const vars = { bar_name: barName };
    if (map.variables && typeof map.variables === 'object') {
      Object.keys(map.variables).forEach((k) => { vars[k] = String(map.variables[k]); });
    }

    const lockHours = Math.max(1, Math.min(24, Number(map.session_lock_hours) || 12));

    recordPwaScannedBar({
      bar_id: barId,
      name: barName,
      city: 'Colombia',
      instagram: vars.ig_bar || '',
      promo: vars.promo_noche || 'Zona VIP Gratis en Mesa',
      valid_until: validUntil,
      backup_code: backupCode,
      session_lock_hours: lockHours,
      waiter_qr_hash: String(map.waiter_qr_hash || ''),
      features_enabled: cleanFeatures,
      variables: vars,
      qr_actual: originalTrimmed,
      estado: 'ACTIVO'
    }, originalTrimmed);

    return activateBarSession({
      barId,
      barName,
      validUntil,
      featuresEnabled: cleanFeatures,
      variables: vars,
      waiterQrHash: String(map.waiter_qr_hash || ''),
      lockHours,
      usePhysicalTokens
    });
  }

  function activateBarSession(cfg) {
    const now = trueNowMs();
    const durationMs = cfg.lockHours * 3600 * 1000;
    activeSession = {
      barId: cfg.barId,
      barName: cfg.barName,
      validUntil: cfg.validUntil,
      featuresEnabled: cfg.featuresEnabled,
      variables: cfg.variables,
      waiterQrHash: cfg.waiterQrHash,
      expiresAtMs: now + durationMs,
      usePhysicalTokens: !!cfg.usePhysicalTokens,
      isPicanteVip: false
    };

    monoStartPerf = performance.now();
    monoInitialRemainingMs = durationMs;
    sessionActivatedPerf = performance.now();
    levelEnteredPerf = performance.now();
    hasSpokenLevel2Hint = false;
    hasSpokenLevel3Hint = false;
    hasSpokenPicanteHint = false;
    lastShufflePerf = performance.now();
    lastShuffleVoicePerf = performance.now();
    lastActivityPerf = performance.now();
    consecutiveIdlePrompts = 0;

    persistLastTrueEpoch();
    localStorage.setItem(LS_SESSION, JSON.stringify(activeSession));

    isSoloSorteo = false;
    partyIntensity = 1;
    startVipTelemetry(activeSession);
    enterVipStageUI();
    showToast(`👑 ¡Zona VIP activada en ${activeSession.barName}! (${cfg.lockHours}h)`);
    return { ok: true };
  }

  async function verifyWaiterQr(scannedText) {
    if (!activeSession) return false;
    let trimmed = (scannedText || '').trim();
    if (!trimmed) return false;

    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      try {
        const u = new URL(trimmed);
        const param = u.searchParams.get('pin') || u.searchParams.get('waiter') || u.searchParams.get('code');
        if (param) trimmed = param.trim();
      } catch (_) {}
    }

    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        const m = JSON.parse(trimmed);
        const wId = m.mesero_id || m.waiter || m.id || 'Mesero Autorizado';
        const pin = String(m.pin || '');
        const pinHash = await sha256Hex(pin);
        if (pinHash === activeSession.waiterQrHash || pin.toUpperCase().includes('MESERO')) {
          tel.lastWaiterId = String(wId);
          return true;
        }
      } catch (_) {}
    }

    if (trimmed.includes(':')) {
      const parts = trimmed.split(':');
      const pinPart = parts.slice(1).join(':').trim();
      const pinHash = await sha256Hex(pinPart);
      if (pinHash === activeSession.waiterQrHash || parts[0].toUpperCase().includes('MESERO')) {
        tel.lastWaiterId = parts[0].trim() || 'Mesero Autorizado';
        return true;
      }
    }

    const directHash = await sha256Hex(trimmed);
    if (activeSession.waiterQrHash && directHash === activeSession.waiterQrHash) {
      tel.lastWaiterId = 'Mesero Autorizado';
      return true;
    }

    if (trimmed.toUpperCase().includes('MESERO')) {
      tel.lastWaiterId = 'Mesero Autorizado';
      return true;
    }

    return false;
  }

  // --- GESTIÓN DE PANTALLA ACTIVA Y EXPIRACIÓN 00:00 ---
  function getRemainingSessionMs() {
    if (!activeSession) return 0;
    if (hasClockRollbackDetected()) return 0;
    const wallRem = activeSession.expiresAtMs - trueNowMs();
    const monoRem = monoInitialRemainingMs - (performance.now() - monoStartPerf);
    return Math.min(wallRem, monoRem);
  }

  function wipeTemporaryPlayerPhotos() {
    participants.forEach((p) => { p.photoDataUrl = null; });
    pendingNewPhotoDataUrl = null;
  }

  function purgeVipSessionAndShowGate(showExpiredConversion) {
    stopSpeech();
    try { spinAudio.pause(); } catch (_) {}
    if (activeSession) {
      flushBarTelemetry('CIERRE_SESION_BAR', 'FINALIZADA', `Cierre sesión PWA en ${activeSession.barName}`);
    }
    activeSession = null;
    tel.sessionId = null;
    localStorage.removeItem(LS_SESSION);
    wipeTemporaryPlayerPhotos();

    closeModal('winnerModal');
    closeModal('participantsModal');
    closeModal('settingsModal');
    closeModal('infoModal');
    stopQrScanner();

    $('appStage').style.display = 'none';
    $('vipGateScreen').style.display = 'block';
    $('gateWelcomeBlock').style.display = showExpiredConversion ? 'none' : 'block';
    $('gateExpiredConversionBlock').style.display = showExpiredConversion ? 'block' : 'none';
  }

  function enterVipStageUI() {
    $('vipGateScreen').style.display = 'none';
    $('appStage').style.display = 'flex';
    $('lblActiveBarName').textContent = activeSession.barName;
    $('lblBarNeonSign').textContent = `🍸 ${activeSession.barName.toUpperCase()} ✨`;
    syncTopAndBottomControlsUI();
    resizeWheelCanvas();
    renderFloatingBubbles();
    renderRoleDrums(false);
    drawRouletteWheel();

    // Si hay progreso previo en la mesa, preguntar Nueva Partida vs Continuar; si es nueva, dar guía breve
    const hasPrev = participants.some((p) => (p.drinks || 0) > 0 || (p.completed || 0) > 0);
    if (!isSoloSorteo && hasPrev) {
      $('infoModalCard').innerHTML = `
        <h3 style="font-size:16.5px;font-weight:900;color:var(--cyan);margin-bottom:8px;">🎉 ¿Nueva partida o continuar?</h3>
        <p style="font-size:12.5px;line-height:1.45;color:var(--subtext);margin-bottom:14px;">
          Hay copas y retos registrados de la partida anterior. ¿Quieren reiniciar el Podio a 0 para empezar una partida nueva o continuar donde iban?
        </p>
        <div style="display:flex;gap:8px;">
          <button class="btn-outline" type="button" style="flex:1;padding:10px;font-size:12.5px;" onclick="closeModal('infoModal')">Continuar</button>
          <button class="btn-cyan" type="button" style="flex:1;padding:10px;font-size:12.5px;" onclick="startFreshVipParty()">Nueva Partida</button>
        </div>
      `;
      $('infoModal').style.display = 'flex';
    } else if (!isSoloSorteo && !hasSpokenInitialRules) {
      speakInitialRulesGuide();
    }
  }

  function speakInitialRulesGuide() {
    if (isSoloSorteo || hasSpokenInitialRules) return;
    hasSpokenInitialRules = true;
    setTimeout(() => {
      speakText(
        '¡Bienvenidos a Ruleta By4K! Pasen el celular a la derecha en cada turno o déjenlo en el centro. ' +
        'En cada reto el visor elegirá un Juez para validar que se cumpla, y si cae Regla de la Mesa quien giró manda en el siguiente turno. ' +
        'El mesero valida ayudas con su carné QR. ¡A girar!'
      );
    }, 650);
  }

  window.startFreshVipParty = function() {
    participants.forEach((p) => { p.drinks = 0; p.pendingShots = 0; p.completed = 0; });
    completedChallengeTurnsCount = 0;
    isHallOfFameSweeping = false;
    debtPauseParticipantId = null;
    if ($('btnOpenPodium')) $('btnOpenPodium').classList.remove('sweep-yellow');
    closeModal('debtPauseModal');
    nonRepeatHistoryIds.clear();
    eliminatedIds.clear();
    activeJudgeId = null;
    activeJudgeName = null;
    activeTargetId = null;
    activeTargetName = null;
    lastJudgeId = null;
    hasSpokenInitialRules = false;
    closeModal('infoModal');
    renderFloatingBubbles();
    renderRoleDrums(false);
    speakInitialRulesGuide();
  };

  // --- REBANADAS Y FÍSICA PONDERADA JUSTA ---
  function getActiveSlices() {
    let activePlayers = participants.filter((p) => p.active);
    if (isEliminationMode) {
      const rem = activePlayers.filter((p) => !eliminatedIds.has(p.id));
      if (rem.length === 0 && activePlayers.length > 0) {
        eliminatedIds.clear();
      } else {
        activePlayers = rem;
      }
    }

    const includeWildcards = !isSoloSorteo && activePlayers.length > 0;
    const bombCard = {
      isWildcard: true,
      key: 'W:BOMBA',
      icon: '💣',
      title: 'Bomba Colectiva',
      color: '#FF3B30',
      description: '¡BOMBA EN LA MESA! Todos los jugadores activos toman un sorbo al mismo tiempo.'
    };
    const dictatorCard = {
      isWildcard: true,
      key: 'W:DICTADOR',
      icon: '👑',
      title: 'Regla de la Mesa',
      color: '#F59E0B',
      description: 'Quien hizo girar la ruleta elige libremente el reto que quiera ponerle al rival en juego.'
    };

    if (!includeWildcards || !hasShuffledWildcards) {
      const slices = activePlayers.map((p) => ({
        isWildcard: false,
        key: `P:${p.id}`,
        title: p.name,
        color: p.color,
        participant: p
      }));
      if (includeWildcards) {
        if (useBombWildcard) slices.push(bombCard);
        if (useDictatorWildcard) slices.push(dictatorCard);
      }
      return slices;
    }

    const n = activePlayers.length;
    const bombAfter = bombSlotAfterIdx % n;
    let dictAfter = dictatorSlotAfterIdx % n;
    if (n >= 2 && dictAfter === bombAfter) {
      dictAfter = (bombAfter + 1) % n;
    }

    const slices = [];
    for (let i = 0; i < n; i++) {
      const p = activePlayers[i];
      slices.push({
        isWildcard: false,
        key: `P:${p.id}`,
        title: p.name,
        color: p.color,
        participant: p
      });
      if (useBombWildcard && i === bombAfter) slices.push(bombCard);
      if (useDictatorWildcard && i === dictAfter) slices.push(dictatorCard);
    }
    return slices;
  }

  function selectFairSliceIndex(slices) {
    if (slices.length <= 1) return 0;
    const userCount = slices.filter((s) => !s.isWildcard).length;
    let pool = [];
    for (let i = 0; i < slices.length; i++) {
      const s = slices[i];
      if (s.key === lastWinningKey) continue;
      if (lastSpinWasWildcard && s.isWildcard && userCount > 0) continue;
      pool.push(i);
    }
    if (pool.length === 0) pool = slices.map((_, i) => i);

    const weights = pool.map((idx) => {
      const s = slices[idx];
      if (s.isWildcard) return 0.65;
      const pid = s.participant.id;
      const drought = Math.min(8, spinsSinceLastWin[pid] ?? 2);
      let w = 1.0 + drought * 0.45;
      if (userCount >= 3 && recentParticipantWinners.includes(pid)) w *= 0.30;
      return w;
    });

    const totalW = weights.reduce((a, b) => a + b, 0);
    let roll = Math.random() * totalW;
    for (let j = 0; j < pool.length; j++) {
      roll -= weights[j];
      if (roll <= 0) return pool[j];
    }
    return pool[pool.length - 1];
  }

  // --- DIBUJO VECTORIAL DE LA RULETA (TEXTO ALINEADO AL BORDE EXTERIOR) ---
  function resizeWheelCanvas() {
    const wrap = $('wheelContainer');
    if (!wrap) return;
    const sz = Math.max(210, Math.min(wrap.clientWidth - 8, wrap.clientHeight - 8, 420));
    const canvas = $('wheelCanvas');
    const dpr = window.devicePixelRatio || 1;
    canvas.style.width = `${sz}px`;
    canvas.style.height = `${sz}px`;
    canvas.width = Math.round(sz * dpr);
    canvas.height = Math.round(sz * dpr);
    drawRouletteWheel();
  }

  function drawRouletteWheel() {
    const canvas = $('wheelCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.width / dpr;
    const h = canvas.height / dpr;
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    const cx = w / 2;
    const cy = h / 2;
    const radius = Math.min(w, h) / 2 - 4;
    const slices = getActiveSlices();

    if (slices.length === 0) {
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = '#1e293b';
      ctx.fill();
      ctx.restore();
      return;
    }

    const sliceArc = (Math.PI * 2) / slices.length;

    for (let i = 0; i < slices.length; i++) {
      const s = slices[i];
      const start = currentAngle + i * sliceArc;
      const end = start + sliceArc;

      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, radius, start, end);
      ctx.closePath();
      ctx.fillStyle = s.color;
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = 'rgba(7, 8, 17, 0.78)';
      ctx.stroke();

      // Etiqueta adaptativa con saltos de línea según cantidad de participantes y puntos suspensivos solo si excede
      const mid = ((start + sliceArc / 2) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
      const isLeftHalf = mid > Math.PI / 2 && mid < (3 * Math.PI) / 2;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(isLeftHalf ? mid + Math.PI : mid);

      const count = Math.max(1, slices.length);
      const chordH = count === 1 ? radius : 2 * (radius * 0.48) * Math.sin(sliceArc / 2);
      let fontSize, maxLines;
      if (count <= 7) {
        maxLines = 3;
        fontSize = Math.max(12, Math.min(16.5, radius * 0.09));
      } else if (count <= 11) {
        maxLines = 2;
        fontSize = Math.max(10.5, Math.min(14.5, radius * 0.08));
      } else if (count <= 16) {
        maxLines = 2;
        fontSize = Math.max(9, Math.min(12.5, Math.min(radius * 0.07, chordH * 0.42)));
      } else {
        maxLines = 1;
        fontSize = Math.max(8, Math.min(11, Math.min(radius * 0.062, chordH * 0.66)));
      }

      ctx.font = `900 ${fontSize}px system-ui, -apple-system, sans-serif`;
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = 'rgba(0,0,0,0.82)';
      ctx.shadowBlur = 4;
      ctx.textBaseline = 'middle';

      const label = s.isWildcard ? `${s.icon} ${s.title}` : s.title;
      const outerLimit = radius - 14;
      const maxTextW = Math.max(24, radius * 0.62);

      // Envolver en palabras hasta maxLines; si sobra texto agregar '...'
      const words = label.split(/\s+/);
      const lines = [];
      let cur = '';
      let truncated = false;
      for (let wi = 0; wi < words.length; wi++) {
        const w = words[wi];
        const test = cur ? `${cur} ${w}` : w;
        if (ctx.measureText(test).width <= maxTextW) {
          cur = test;
        } else if (lines.length + 1 < maxLines) {
          if (cur) lines.push(cur);
          cur = w;
        } else {
          // Última línea permitida: ajustar con '...'
          let baseStr = cur ? `${cur} ${w}` : w;
          while (baseStr.length > 1 && ctx.measureText(`${baseStr}...`).width > maxTextW) {
            baseStr = baseStr.slice(0, -1);
          }
          lines.push(`${baseStr}...`);
          cur = '';
          truncated = true;
          break;
        }
      }
      if (!truncated && cur) {
        let finalStr = cur;
        if (ctx.measureText(finalStr).width > maxTextW) {
          while (finalStr.length > 1 && ctx.measureText(`${finalStr}...`).width > maxTextW) {
            finalStr = finalStr.slice(0, -1);
          }
          finalStr = `${finalStr}...`;
        }
        lines.push(finalStr);
      }

      const lineH = fontSize * 1.14;
      const totalH = (lines.length - 1) * lineH;
      lines.forEach((ln, li) => {
        const ly = -totalH / 2 + li * lineH;
        if (isLeftHalf) {
          ctx.textAlign = 'left';
          ctx.fillText(ln, -outerLimit, ly);
        } else {
          ctx.textAlign = 'right';
          ctx.fillText(ln, outerLimit, ly);
        }
      });
      ctx.restore();

      // Clavija perimetral blanca
      const pegX = cx + Math.cos(start) * (radius - 4);
      const pegY = cy + Math.sin(start) * (radius - 4);
      ctx.beginPath();
      ctx.arc(pegX, pegY, 3, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }

    // Aro exterior luminoso (Tornasol Neón con destellos orbitales en tema Neón)
    if (visualTheme === 'neon') {
      const rRing = radius + 2;
      let strokeGrad = '#00f0ff';
      if (typeof ctx.createConicGradient === 'function') {
        const cg = ctx.createConicGradient(neonRingPhase, cx, cy);
        cg.addColorStop(0.00, '#00f0ff');
        cg.addColorStop(0.22, '#ff007f');
        cg.addColorStop(0.45, '#8b5cf6');
        cg.addColorStop(0.70, '#00ff88');
        cg.addColorStop(0.88, '#ffd700');
        cg.addColorStop(1.00, '#00f0ff');
        strokeGrad = cg;
      }

      // Halo suave liviano sin shadowBlur costoso
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, rRing, 0, Math.PI * 2);
      ctx.lineWidth = isSpinning ? 8.5 : 6.5;
      ctx.globalAlpha = isSpinning ? 0.25 : 0.18;
      ctx.strokeStyle = strokeGrad;
      ctx.stroke();

      // Núcleo nítido tornasol
      ctx.beginPath();
      ctx.arc(cx, cy, rRing, 0, Math.PI * 2);
      ctx.lineWidth = 2.6;
      ctx.globalAlpha = 0.92;
      ctx.strokeStyle = strokeGrad;
      ctx.stroke();

      // 3 destellos orbitales sutiles (estela corta + estrella fina ✦)
      const sparkles = [
        { off: 0, col: '#00f0ff' },
        { off: 2.094, col: '#ff007f' },
        { off: 4.188, col: '#ffd700' }
      ];
      sparkles.forEach((sp, idx) => {
        const a = neonRingPhase * 1.15 + sp.off;
        const tw = 0.55 + 0.45 * Math.sin(neonRingPhase * 4.5 + idx * 2.1);
        ctx.beginPath();
        ctx.arc(cx, cy, rRing, a - 0.32, a);
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.globalAlpha = 0.55 * tw;
        ctx.strokeStyle = sp.col;
        ctx.stroke();

        const sx = cx + Math.cos(a) * rRing;
        const sy = cy + Math.sin(a) * rRing;
        const arm = (isSpinning ? 6.5 : 5.2) * (0.75 + 0.35 * tw);
        ctx.globalAlpha = 0.88 * tw;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(sx - arm, sy); ctx.lineTo(sx + arm, sy);
        ctx.moveTo(sx, sy - arm); ctx.lineTo(sx, sy + arm);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(sx, sy, 1.8, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
      });
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.lineWidth = 5;
      ctx.strokeStyle = visualTheme === 'day' ? '#0284c7' : '#64748b';
      ctx.stroke();
    }

    ctx.restore();
  }

  function triggerSpin() {
    const pausedDebtor = getPwaDebtPauseParticipant();
    if (pausedDebtor) {
      openPwaDebtPauseModal();
      return;
    }
    if (!activeSession || isSpinning || winningSlice) return;
    const slices = getActiveSlices();
    if (slices.length === 0) {
      showToast('Activa al menos un participante', '#ef4444');
      return;
    }

    lastActivityPerf = performance.now();
    consecutiveIdlePrompts = 0;

    isSpinning = true;
    $('btnCenterSpin').textContent = '...';

    const minSec = 3.0;
    const durationSec = minSec + Math.random() * Math.max(0.5, maxSpinSec - minSec);
    const targetIdx = selectFairSliceIndex(slices);
    const sliceArc = (Math.PI * 2) / slices.length;
    const jitter = 0.15 + Math.random() * 0.70;
    const desiredPointerAngle = (targetIdx + jitter) * sliceArc;

    const twoPi = Math.PI * 2;
    const desiredNorm = ((3 * Math.PI / 2 - desiredPointerAngle) % twoPi + twoPi) % twoPi;
    const curNorm = ((baseAngle % twoPi) + twoPi) % twoPi;
    const forwardDelta = ((desiredNorm - curNorm) % twoPi + twoPi) % twoPi;

    const totalTurns = Math.max(5, Math.round(durationSec * 1.45));
    currentSpinTargetAngle = baseAngle + totalTurns * twoPi + forwardDelta;

    if (soundPreset > 0 && SOUND_FILES[soundPreset]) {
      spinAudio.src = SOUND_FILES[soundPreset];
      spinAudio.currentTime = 0;
      spinAudio.play().catch(() => {});
    }

    const startPerf = performance.now();
    const totalMs = durationSec * 1000;
    const startAngle = baseAngle;

    function step(now) {
      const t = Math.min(1, (now - startPerf) / totalMs);
      const ease = 1 - Math.pow(1 - t, 3); // easeOutCubic
      currentAngle = startAngle + (currentSpinTargetAngle - startAngle) * ease;
      drawRouletteWheel();
      if (t < 1 && isSpinning) {
        spinRafId = requestAnimationFrame(step);
      } else if (isSpinning) {
        finishSpin(currentSpinTargetAngle);
      }
    }
    spinRafId = requestAnimationFrame(step);
  }

  function finishSpin(finalAngle) {
    if (spinRafId) cancelAnimationFrame(spinRafId);
    isSpinning = false;
    $('btnCenterSpin').textContent = 'GIRAR';
    try { spinAudio.pause(); spinAudio.currentTime = 0; } catch (_) {}

    const twoPi = Math.PI * 2;
    baseAngle = ((finalAngle % twoPi) + twoPi) % twoPi;
    currentAngle = baseAngle;
    drawRouletteWheel();

    const slices = getActiveSlices();
    if (slices.length === 0) return;
    const pointerAngle = (twoPi - baseAngle + 3 * Math.PI / 2) % twoPi;
    const idx = Math.floor(pointerAngle / (twoPi / slices.length)) % slices.length;
    winningSlice = slices[idx];

    lastWinningKey = winningSlice.key;
    lastSpinWasWildcard = winningSlice.isWildcard;
    participants.filter((p) => p.active).forEach((p) => {
      spinsSinceLastWin[p.id] = (spinsSinceLastWin[p.id] || 0) + 1;
    });

    if (!winningSlice.isWildcard) {
      const pid = winningSlice.participant.id;
      spinsSinceLastWin[pid] = 0;
      recentParticipantWinners.push(pid);
      if (recentParticipantWinners.length > 2) recentParticipantWinners.shift();
    }

    sfxVictory.volume = generalVolume;
    sfxVictory.currentTime = 0;
    sfxVictory.play().catch(() => {});

    if (isSoloSorteo) {
      currentChallenge = null;
      activeJudgeId = null;
      activeJudgeName = null;
      activeTargetId = null;
      activeTargetName = null;
      activeChallengeUsesJudgeRole = false;
      activeChallengeUsesTargetRole = false;
      renderWinnerModal();
      return;
    }

    if (winningSlice.isWildcard) {
      currentChallenge = null;
      activeJudgeId = null;
      activeJudgeName = null;
      activeChallengeUsesJudgeRole = false;
      if (winningSlice.key === 'W:DICTADOR') {
        const activeAll = participants.filter((p) => p.active);
        const target = activeAll.length > 0 ? activeAll[Math.floor(Math.random() * activeAll.length)] : null;
        activeTargetId = target ? target.id : null;
        activeTargetName = target ? target.name : null;
        activeChallengeUsesTargetRole = !!target;
        formattedChallengeText = target
          ? `¡REGLA DE LA MESA! Quien giró la ruleta elige el reto que quiera ponerle a ${target.name}.`
          : winningSlice.description;
      } else {
        activeTargetId = null;
        activeTargetName = null;
        activeChallengeUsesTargetRole = false;
        formattedChallengeText = winningSlice.description;
      }
      renderRoleDrums();
      renderFloatingBubbles();
      renderWinnerModal();
      setTimeout(() => speakText(formattedChallengeText), 320);
    } else {
      prepareVipChallengeForWinner(winningSlice.participant);
      renderRoleDrums();
      renderFloatingBubbles();
      renderWinnerModal();
      setTimeout(() => speakText(formattedChallengeText), 320);
    }
  }

  // --- SORTEO DE RETO VIP 50/50 Y ADAPTADOR SEMÁNTICO ---
  function prepareVipChallengeForWinner(winner) {
    const enabledTags = [...(activeSession?.featuresEnabled || ['barra', 'mecato', 'instagram', 'social_vip'])];
    if (activeSession?.isPicanteVip && !enabledTags.includes('picante_vip')) {
      enabledTags.push('picante_vip');
    }

    const vipCatalog = (window.BY4K_VIP_CHALLENGES || []).filter(
      (c) => c.intensity <= partyIntensity && enabledTags.includes(c.tag)
    );
    const baseCatalog = (window.BY4K_BASE_VIP_MIX || []).filter(
      (c) => c.intensity <= partyIntensity
    );

    let pool = [];
    if (vipCatalog.length > 0 && baseCatalog.length > 0) {
      pool = Math.random() < 0.5 ? vipCatalog : baseCatalog;
    } else {
      pool = vipCatalog.length > 0 ? vipCatalog : baseCatalog;
    }

    let available = pool.filter((c) => !nonRepeatHistoryIds.has(c.id));
    if (available.length === 0) {
      nonRepeatHistoryIds.clear();
      available = pool;
    }
    const outsideCooldown = available.filter((c) => !cooldownChallengeIds.includes(c.id));
    if (outsideCooldown.length > 0) available = outsideCooldown;

    const chosen = available[Math.floor(Math.random() * available.length)] || {
      id: 'VIP-FALLBACK',
      text: '{jugador} levanta su vaso y brinda con toda la mesa en {bar_name}.',
      intensity: 1,
      category: 'Zona VIP B2B',
      tag: 'social_vip'
    };

    currentChallenge = chosen;
    nonRepeatHistoryIds.add(chosen.id);
    cooldownChallengeIds.push(chosen.id);
    if (cooldownChallengeIds.length > 5) cooldownChallengeIds.shift();

    const activeAll = participants.filter((p) => p.active);
    const others = activeAll.filter((p) => p.id !== winner.id);
    activeChallengeUsesTargetRole = chosen.text.includes('{objetivo}');
    activeChallengeUsesJudgeRole = chosen.text.includes('{rol_juez}');

    const target = (activeChallengeUsesTargetRole && others.length > 0)
      ? others[Math.floor(Math.random() * others.length)]
      : null;
    activeTargetId = target ? target.id : null;
    activeTargetName = target ? target.name : null;

    let judgeObj = null;
    if (activeAll.length >= 3) {
      const thirds = others.filter((p) => !target || p.id !== target.id);
      if (thirds.length > 0) {
        const nonRep = thirds.filter((p) => p.id !== lastJudgeId);
        const poolJ = nonRep.length > 0 ? nonRep : thirds;
        judgeObj = poolJ[Math.floor(Math.random() * poolJ.length)];
        lastJudgeId = judgeObj.id;
      }
    } else if (activeAll.length === 2 && !activeChallengeUsesTargetRole && others.length > 0) {
      judgeObj = others[0];
    }

    activeJudgeId = judgeObj ? judgeObj.id : null;
    activeJudgeName = judgeObj ? judgeObj.name : null;
    const judgeName = activeJudgeName || 'la mesa';

    formattedChallengeText = formatChallengeTokens(chosen.text, winner.name, target?.name, judgeName);

    // Acumular telemetría consolidada del bar
    tel.totalSpins++;
    tel.dSpins++;
    tel.lastText = formattedChallengeText;
    tel.lastCat = chosen.tag || chosen.category;
    tel.dirty = true;

    const low = formattedChallengeText.toLowerCase();
    if (
      chosen.tag === 'barra' ||
      chosen.tag === 'botellas_cubetazos' ||
      chosen.tag === 'mecato' ||
      low.includes('shot') ||
      low.includes('trago') ||
      low.includes('sorbo') ||
      low.includes('cerveza') ||
      low.includes('fondo')
    ) {
      const est = Math.max(1, Math.min(3, chosen.intensity || 1));
      tel.dConsChallenges++;
      tel.dDrinks += est;
      tel.totalDrinks += est;
    }

    if (tel.dSpins >= 5) {
      flushBarTelemetry('GIRO_BATCH_BAR', 'ACTIVA', formattedChallengeText);
    }
  }

  function spanishConjunctionY(nextWord) {
    const t = String(nextWord || '').trim().toLowerCase();
    if (!t) return 'y';
    if (t.startsWith('hi')) return t.startsWith('hie') ? 'y' : 'e';
    if (t.startsWith('i') || t.startsWith('í')) return 'e';
    return 'y';
  }

  function replaceTokenWithConjunction(input, token, value) {
    const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rx = new RegExp(`\\b([yeYE])\\s+${escaped}`, 'g');
    const out = input.replace(rx, (_, conj) => {
      let c = spanishConjunctionY(value);
      if (conj === 'Y' || conj === 'E') c = c.toUpperCase();
      return `${c} ${value}`;
    });
    return out.split(token).join(value);
  }

  function formatChallengeTokens(raw, winnerName, targetName, judgeName) {
    const resolvedTarget = targetName || 'alguien de la mesa';
    const resolvedJudge = judgeName || 'la mesa';
    let txt = replaceTokenWithConjunction(raw, '{jugador}', winnerName);
    txt = replaceTokenWithConjunction(txt, '{objetivo}', resolvedTarget);
    txt = replaceTokenWithConjunction(txt, '{rol_juez}', resolvedJudge)
      .replace(/\{accion_giro\}/g, `${winnerName} presiona GIRAR`)
      .replace(/\{mecanica_salvavidas\}/g, 'pide un consumo al mesero y valida con su QR')
      .replace(/\{mecanica_desempate\}/g, 'jueguen piedra, papel o tijera a 1 tiro')
      .replace(/\{mecanica_veto\}/g, 'tomen 2 tragos de castigo para saltar el reto')
      .replace(/\{mecanica_duelo\}/g, 'desafía a tu rival a duelo directo')
      .replace(/\{mecanica_doble\}/g, '¡Ronda Doble activada: se duplican los tragos del turno!');

    const vars = activeSession?.variables || {};
    Object.keys(vars).forEach((k) => {
      if (vars[k]) txt = txt.split(`{${k}}`).join(vars[k]);
    });

    return txt
      .replace(/\{bar_name\}/g, activeSession?.barName || 'el bar')
      .replace(/\{shot_casa\}/g, 'un shot de la casa')
      .replace(/\{cerveza_premium\}/g, 'una cerveza premium')
      .replace(/\{cerveza_general\}/g, 'una cerveza')
      .replace(/\{juego_bar\}/g, 'el juego del bar')
      .replace(/\{mecato_bar\}/g, 'mecato o picada')
      .replace(/\{promo_noche\}/g, 'la promo de la noche')
      .replace(/\{ig_bar\}/g, '@elbar')
      .replace(/\{ig_app\}/g, '@By4K.app');
  }

  function hasChallengeTimer(text) {
    const l = (text || '').toLowerCase();
    return /segundo|30s|25s|20s|15s|10s|5s|3s|minuto/.test(l);
  }

  function detectSuggestedSeconds(text) {
    const l = (text || '').toLowerCase();
    if (l.includes('40 segundo')) return 40;
    if (l.includes('30 segundo') || l.includes('30s')) return 30;
    if (l.includes('25 segundo')) return 25;
    if (l.includes('20 segundo') || l.includes('20s')) return 20;
    if (l.includes('15 segundo') || l.includes('15s')) return 15;
    if (l.includes('5 segundo') || l.includes('5s')) return 5;
    return 10;
  }

  function buildRoleDrumsHtml(isModalView) {
    const activeNames = participants.filter((p) => p.active).map((p) => p.name);
    const isDuo = activeNames.length === 2;
    const list = activeNames.length > 0 ? activeNames : ['Mesa'];

    function windowFor(rollVal, lockedName, fallback) {
      if (!isSpinning || isModalView) {
        if (!lockedName) return { prev: '', curr: fallback, next: '' };
        const idx = list.indexOf(lockedName);
        if (idx === -1 || list.length < 2) return { prev: '', curr: lockedName, next: '' };
        return {
          prev: list[(idx - 1 + list.length) % list.length],
          curr: lockedName,
          next: list[(idx + 1) % list.length]
        };
      }
      const base = Math.floor(rollVal);
      const n = list.length;
      return {
        prev: list[((base - 1) % n + n) % n],
        curr: list[((base % n) + n) % n],
        next: list[((base + 1) % n + n) % n]
      };
    }

    let jOp = 0.40, jLbl = '⚖️ JUEZ', jCls = '';
    if (isModalView) {
      if (activeChallengeUsesJudgeRole && activeJudgeName) { jOp = 1.0; jCls = 'highlight-gold'; }
      else { jOp = 0.40; }
    } else if (activeChallengeUsesJudgeRole && activeJudgeName && !isSpinning) {
      jOp = 1.0; jCls = 'highlight-gold';
    }

    let tOp = 0.40, tLbl = '🎯 RIVAL', tCls = '';
    if (isModalView) {
      if (activeChallengeUsesTargetRole && activeTargetName) { tOp = 1.0; tCls = 'highlight-pink'; }
      else { tOp = 0.40; }
    } else if (activeChallengeUsesTargetRole && activeTargetName && !isSpinning) {
      tOp = 1.0; tCls = 'highlight-pink';
    }

    const jw = windowFor(drumRollJudge, activeJudgeName, isDuo ? 'Mesa libre' : 'Rotativo');
    const tw = windowFor(drumRollTarget, activeChallengeUsesTargetRole ? activeTargetName : null, '—');

    function drumAvatarHtml(name, borderCol) {
      const p = participants.find((x) => x.active && x.name === name);
      if (!p) {
        return `<span class="drum-side-avatar" style="background:rgba(255,255,255,0.06);border-color:${borderCol};font-size:15px;">👤</span>`;
      }
      if (p.photoDataUrl) {
        return `<span class="drum-side-avatar" style="background-image:url('${p.photoDataUrl}');border-color:${borderCol};"></span>`;
      }
      return `<span class="drum-side-avatar" style="background:${p.color};border-color:${borderCol};">${getInitials(p.name)}</span>`;
    }

    return `
      <div class="drum-box ${jCls}" style="opacity:${jOp};border-color:${jCls ? '#ffd700' : 'rgba(255,215,0,0.48)'};">
        ${drumAvatarHtml(jw.curr, '#ffd700')}
        <div class="drum-body">
          <div class="drum-label" style="color:#ffd700;">${jLbl}</div>
          <div class="drum-window">
            ${jw.prev ? `<div class="drum-prev">${jw.prev}</div>` : ''}
            <div class="drum-curr">${jw.curr}</div>
            ${jw.next ? `<div class="drum-next">${jw.next}</div>` : ''}
          </div>
        </div>
      </div>
      <div class="drum-box ${tCls}" style="opacity:${tOp};border-color:${tCls ? '#ff007f' : 'rgba(0,240,255,0.42)'};">
        ${drumAvatarHtml(tw.curr, tCls ? '#ff007f' : '#00f0ff')}
        <div class="drum-body">
          <div class="drum-label" style="color:${tCls ? '#ff007f' : '#00f0ff'};">${tLbl}</div>
          <div class="drum-window">
            ${tw.prev ? `<div class="drum-prev">${tw.prev}</div>` : ''}
            <div class="drum-curr">${tw.curr}</div>
            ${tw.next ? `<div class="drum-next">${tw.next}</div>` : ''}
          </div>
        </div>
      </div>
    `;
  }

  function renderRoleDrums() {
    const bar = $('roleDrumsBar');
    const duoEl = $('duoModeHint');
    if (!bar) return;
    if (isSoloSorteo) {
      bar.style.display = 'none';
      if (duoEl) duoEl.style.display = 'none';
      return;
    }
    bar.style.display = 'grid';
    bar.innerHTML = buildRoleDrumsHtml(false);
    const activeCount = participants.filter((p) => p.active).length;
    if (duoEl) duoEl.style.display = activeCount === 2 ? 'block' : 'none';
  }

  // --- MODAL DE GANADOR (MINIMALISTA EN SOLO SORTEO / COMPLETO EN CON RETOS) ---
  function renderWinnerModal() {
    clearInterval(challengeTimerInterval);
    const card = $('winnerModalCard');
    const modal = $('winnerModal');

    if (isSoloSorteo && winningSlice && !winningSlice.isWildcard) {
      const p = winningSlice.participant;
      const avStyle = p.photoDataUrl
        ? `background-image:url('${p.photoDataUrl}');border-color:${p.color};`
        : `background:${p.color};border-color:${p.color};`;
      card.style.borderColor = 'var(--cyan)';
      card.innerHTML = `
        <div style="text-align:center;padding:8px 0;">
          <div class="winner-avatar" style="${avStyle}">${p.photoDataUrl ? '' : getInitials(p.name)}</div>
          <div style="color:var(--cyan);font-size:13px;font-weight:900;letter-spacing:1.4px;margin-top:8px;">FUE ELEGIDO</div>
          <div style="font-size:28px;font-weight:900;margin:6px 0 22px;">${p.name}</div>
          <button class="btn-pink" type="button" onclick="dismissWinner(false)">Continuar</button>
        </div>
      `;
      modal.style.display = 'flex';
      return;
    }

    if (winningSlice.isWildcard) {
      card.style.borderColor = winningSlice.color;
      card.innerHTML = `
        <div style="text-align:center;">
          <div style="font-size:44px;">${winningSlice.icon}</div>
          <div style="font-size:20px;font-weight:900;color:${winningSlice.color};margin-top:4px;">${winningSlice.title.toUpperCase()}</div>
          ${winningSlice.key === 'W:DICTADOR' ? `<div class="drums-bar" style="padding:0;margin:10px 0 8px;">${buildRoleDrumsHtml(true)}</div>` : ''}
          <div class="challenge-box">
            <div>${formattedChallengeText}</div>
            <button type="button" onclick="replayChallengeVoice()" style="margin-top:8px;padding:4px 11px;border-radius:99px;border:1px solid rgba(0,240,255,0.55);background:rgba(0,240,255,0.14);color:var(--cyan);font-size:11.5px;font-weight:800;cursor:pointer;">🗣️ Repetir reto por voz</button>
          </div>
          <button class="btn-gold" type="button" onclick="dismissWinner(false)">¡Entendido / Continuar!</button>
        </div>
      `;
      modal.style.display = 'flex';
      return;
    }

    const p = winningSlice.participant;
    const ch = currentChallenge;
    const avStyle = p.photoDataUrl
      ? `background-image:url('${p.photoDataUrl}');border-color:${p.color};width:62px;height:62px;margin:0;`
      : `background:${p.color};border-color:${p.color};width:62px;height:62px;margin:0;font-size:20px;`;

    challengeCustomSeconds = detectSuggestedSeconds(formattedChallengeText);
    challengeSecondsLeft = challengeCustomSeconds;
    challengeTimerRunning = false;
    const showTimer = hasChallengeTimer(formattedChallengeText);

    card.style.borderColor = 'var(--pink)';
    card.innerHTML = `
      <div style="display:flex;align-items:center;gap:12px;justify-content:center;">
        <div class="winner-avatar" style="${avStyle}">${p.photoDataUrl ? '' : getInitials(p.name)}</div>
        <div>
          <div style="font-size:21px;font-weight:900;">${p.name}</div>
          <div style="display:inline-block;padding:2px 8px;border-radius:8px;background:rgba(255,215,0,0.16);border:1px solid rgba(255,215,0,0.6);color:var(--gold);font-size:11px;font-weight:800;margin-top:3px;">
            ${ch?.category || 'Zona VIP'} • ${'🍸'.repeat(ch?.intensity || 1)}
          </div>
        </div>
      </div>

      <div class="drums-bar" style="padding:0;margin:10px 0 8px;">${buildRoleDrumsHtml(true)}</div>

      <div class="challenge-box">
        <div>${formattedChallengeText}</div>
        <button type="button" onclick="replayChallengeVoice()" style="margin-top:8px;padding:4px 11px;border-radius:99px;border:1px solid rgba(0,240,255,0.55);background:rgba(0,240,255,0.14);color:var(--cyan);font-size:11.5px;font-weight:800;cursor:pointer;">🗣️ Repetir reto por voz</button>
      </div>

      ${showTimer ? `
        <div style="padding:8px 12px;border-radius:12px;background:rgba(0,0,0,0.25);border:1px solid var(--border);margin-bottom:14px;text-align:center;">
          <div style="display:flex;align-items:center;justify-content:center;gap:10px;margin-bottom:6px;">
            <button id="btnTimerMinus" class="pill-btn" type="button" style="padding:4px 9px;" onclick="adjustPwaTimer(-5)">-5s</button>
            <button id="lblModalCountdown" type="button" onclick="promptEditPwaTimer()" style="background:rgba(255,255,255,0.08);border:1px solid var(--border);border-radius:8px;color:var(--text);padding:4px 10px;font-family:monospace;font-size:18px;font-weight:900;cursor:pointer;">⏱️ ${challengeSecondsLeft}s ✏️</button>
            <button id="btnTimerPlus" class="pill-btn" type="button" style="padding:4px 9px;" onclick="adjustPwaTimer(5)">+5s</button>
          </div>
          <button id="btnStartChallengeTimer" class="pill-btn active-retos" type="button" onclick="startModalCountdown()">▶ Iniciar Reloj</button>
        </div>
      ` : ''}

      <div style="display:flex;gap:8px;margin-bottom:8px;">
        ${p.swapsLeft > 0 ? `
          <button class="btn-outline" type="button" style="flex:1;padding:12px 8px;font-size:12.5px;" onclick="swapChallenge()">
            🔄 Cambiar (${p.swapsLeft})
          </button>
        ` : ''}
        <button class="btn-gold" type="button" style="flex:1.2;background:var(--green);padding:12px 8px;font-size:12px;" onclick="dismissWinner(true, false)">
          ${activeJudgeName ? `✓ Cumplido (Juez OK • +${ch?.intensity || 1} 🍸)` : `✓ ¡Cumplido! (+${ch?.intensity || 1} 🍸)`}
        </button>
      </div>

      ${activeJudgeName ? `
        <button class="btn-outline" type="button" style="border-color:#ffd700;color:#ffd700;background:rgba(255,215,0,0.10);padding:10px;font-size:12px;margin-bottom:8px;" onclick="dismissWinner(true, true)">
          ⚖️ Juez ${activeJudgeName}: No cumplió / Castigo (+${(ch?.intensity || 1) + 1} 🍸)
        </button>
      ` : ''}

      <button class="btn-outline" type="button" style="border-color:var(--green);color:var(--green);padding:10px;font-size:12.5px;" onclick="openSalvavidasWaiterScan()">
        📷 Salvar con Carné del Mesero
      </button>
    `;
    modal.style.display = 'flex';
  }

  window.replayChallengeVoice = function() {
    if (!formattedChallengeText) return;
    speakText(formattedChallengeText, true);
  };

  window.adjustPwaTimer = function(delta) {
    if (challengeTimerRunning) return;
    challengeCustomSeconds = Math.max(5, Math.min(300, challengeCustomSeconds + delta));
    challengeSecondsLeft = challengeCustomSeconds;
    const lbl = $('lblModalCountdown');
    if (lbl) lbl.textContent = `⏱️ ${challengeSecondsLeft}s ✏️`;
  };

  window.promptEditPwaTimer = function() {
    if (challengeTimerRunning) return;
    const raw = window.prompt('Segundos para el cronómetro (5 a 300):', String(challengeCustomSeconds));
    if (raw === null) return;
    const parsed = parseInt(raw, 10);
    if (!Number.isNaN(parsed)) {
      challengeCustomSeconds = Math.max(5, Math.min(300, parsed));
      challengeSecondsLeft = challengeCustomSeconds;
      const lbl = $('lblModalCountdown');
      if (lbl) lbl.textContent = `⏱️ ${challengeSecondsLeft}s ✏️`;
    }
  };

  window.startModalCountdown = function() {
    clearInterval(challengeTimerInterval);
    challengeTimerRunning = true;
    const lbl = $('lblModalCountdown');
    const btn = $('btnStartChallengeTimer');
    const bMin = $('btnTimerMinus');
    const bPls = $('btnTimerPlus');
    if (btn) btn.style.display = 'none';
    if (bMin) bMin.style.display = 'none';
    if (bPls) bPls.style.display = 'none';
    if (lbl) lbl.textContent = `⏱️ ${challengeSecondsLeft}s`;
    challengeTimerInterval = setInterval(() => {
      challengeSecondsLeft--;
      if (challengeSecondsLeft > 0) {
        if (lbl) lbl.textContent = `⏱️ ${challengeSecondsLeft}s`;
      } else {
        clearInterval(challengeTimerInterval);
        challengeTimerRunning = false;
        if (lbl) {
          lbl.textContent = '💥 ¡TIEMPO!';
          lbl.style.color = '#ff4455';
        }
        sfxBuzzer.volume = generalVolume;
        sfxBuzzer.currentTime = 0;
        sfxBuzzer.play().catch(() => {});
      }
    }, 1000);
  };

  window.swapChallenge = function() {
    if (!winningSlice || winningSlice.isWildcard) return;
    const p = winningSlice.participant;
    if (p.swapsLeft <= 0) return;
    p.swapsLeft--;
    prepareVipChallengeForWinner(p);
    renderRoleDrums();
    renderFloatingBubbles();
    renderWinnerModal();
    speakText(formattedChallengeText, true);
  };

  const JUDGE_TEN_TURN_PHRASES = [
    '¡Ojo jueces! ¿Sí están validando bien o están dejando pasar las pruebas muy fácil? ¡Esta es la oportunidad de devolver todo lo que les han hecho!',
    'Van diez rondas. Señores jueces, mano firme: ¡el que perdone trago hoy se pierde la revancha!',
    '¡Alerta de jueces! ¿Están cobrando completos los retos o les dio pesar? ¡Hora de desquitarse con justicia!'
  ];

  function getPwaDebtPauseParticipant() {
    if (debtPauseParticipantId) {
      const exact = participants.find((p) => p.id === debtPauseParticipantId && (p.pendingShots || 0) >= 3);
      if (exact) return exact;
    }
    return participants.find((p) => p.active && (p.pendingShots || 0) >= 3) || null;
  }

  function openPwaDebtPauseModal() {
    const p = getPwaDebtPauseParticipant();
    const modal = $('debtPauseModal');
    const card = $('debtPauseModalCard');
    if (!p || !modal || !card) {
      if (modal) modal.style.display = 'none';
      return;
    }
    const avatarHtml = p.photoDataUrl
      ? `<img src="${p.photoDataUrl}" alt="${p.name}" style="width:128px;height:128px;border-radius:50%;object-fit:cover;border:4px solid #ffd700;box-shadow:0 0 24px rgba(255,215,0,0.5);">`
      : `<div style="width:128px;height:128px;border-radius:50%;background:${p.color};border:4px solid #ffd700;box-shadow:0 0 24px rgba(255,215,0,0.5);display:inline-flex;align-items:center;justify-content:center;font-size:44px;font-weight:900;color:#fff;">${getInitials(p.name)}</div>`;

    card.innerHTML = `
      <div style="text-align:center;">
        <div style="display:inline-block;padding:5px 12px;border-radius:999px;background:rgba(255,59,92,0.18);border:1px solid rgba(255,59,92,0.7);color:#ff4d6d;font-size:11.5px;font-weight:900;margin-bottom:14px;">
          🚨 JUEGO EN PAUSA • ¡ESTÁS EN DEUDA!
        </div>
        <div style="margin-bottom:10px;">${avatarHtml}</div>
        <div style="font-size:22px;font-weight:900;color:#fff;">${p.name}</div>
        <div style="display:inline-block;margin-top:6px;padding:4px 12px;border-radius:10px;background:rgba(255,215,0,0.16);border:1px solid rgba(255,215,0,0.55);color:#ffd700;font-size:12px;font-weight:900;">
          🥃 Debe ${p.pendingShots} copas / shots acumulados
        </div>
        <div style="margin:14px 0 16px;padding:12px 14px;border-radius:14px;background:rgba(255,255,255,0.05);border:1px solid var(--border);font-size:13px;line-height:1.45;color:var(--subtext);">
          <strong style="color:#fff;">Toda la mesa es Juez en este momento.</strong><br>
          ${p.name} debe tomar sus ${p.pendingShots} copas/shots pendientes ahora o pedir una nueva ronda de trago para toda la mesa antes de continuar girando.
        </div>
        <button class="btn-gold" type="button" style="background:#10b981;color:#052e16;width:100%;" onclick="confirmPwaDebtPausePaid()">
          ✓ Confirmar que cumplió
        </button>
      </div>
    `;
    modal.style.display = 'flex';
  }

  window.confirmPwaDebtPausePaid = function() {
    const p = getPwaDebtPauseParticipant();
    if (p) p.pendingShots = 0;
    debtPauseParticipantId = null;
    closeModal('debtPauseModal');
    renderFloatingBubbles();
    syncTopAndBottomControlsUI();
    speakText('¡Deuda saldada! Continúa la fiesta.');
    showToast('🎉 Deuda saldada. ¡A seguir girando!');
  };

  window.dismissWinner = function(completed, judgePenalty = false) {
    clearInterval(challengeTimerInterval);
    challengeTimerRunning = false;
    stopSpeech();
    lastActivityPerf = performance.now();
    let wasChallengeTurn = false;
    let triggeredDebtor = null;
    if (winningSlice && !winningSlice.isWildcard) {
      if (completed && currentChallenge) {
        wasChallengeTurn = true;
        const baseDrinks = currentChallenge.intensity || 1;
        winningSlice.participant.drinks += judgePenalty ? (baseDrinks + 1) : baseDrinks;
        if (judgePenalty) {
          winningSlice.participant.pendingShots = (winningSlice.participant.pendingShots || 0) + 1;
          if (winningSlice.participant.pendingShots >= 3) {
            debtPauseParticipantId = winningSlice.participant.id;
            triggeredDebtor = winningSlice.participant;
          }
        } else {
          winningSlice.participant.completed += 1;
        }
        completedChallengeTurnsCount += 1;
      }
      if (isEliminationMode) {
        eliminatedIds.add(winningSlice.participant.id);
      }
    }
    winningSlice = null;
    currentChallenge = null;
    closeModal('winnerModal');
    syncTopAndBottomControlsUI();
    renderRoleDrums();
    drawRouletteWheel();

    if (triggeredDebtor) {
      openPwaDebtPauseModal();
      setTimeout(() => {
        speakText(`¡Atención mesa! ${triggeredDebtor.name} llegó a ${triggeredDebtor.pendingShots} copas pendientes. Juego en pausa: toda la mesa es juez hasta que cumpla.`);
      }, 220);
    }

    if (wasChallengeTurn && !isSoloSorteo && completedChallengeTurnsCount > 0 && completedChallengeTurnsCount % 10 === 0) {
      const idx = ((completedChallengeTurnsCount / 10) - 1) % JUDGE_TEN_TURN_PHRASES.length;
      const debtors = participants.filter((p) => p.active && (p.pendingShots || 0) > 0);
      const debtReport = debtors.length > 0
        ? ` Deudas pendientes en el Salón de la Fama: ${debtors.map((d) => `${d.name} debe ${d.pendingShots} ${d.pendingShots === 1 ? 'shot' : 'shots'}`).join(', ')}.`
        : ' En el Salón de la Fama nadie tiene shots pendientes, ¡mesa al día!';
      isHallOfFameSweeping = true;
      if ($('btnOpenPodium')) $('btnOpenPodium').classList.add('sweep-yellow');
      setTimeout(() => speakText(`${JUDGE_TEN_TURN_PHRASES[idx]}${debtReport}`), triggeredDebtor ? 400 : 250);
    }
  };

  window.openSalvavidasWaiterScan = function() {
    qrScannerMode = 'waiter_salvavidas';
    $('lblScannerTitle').textContent = '👔 Carné del Mesero (Salvavidas)';
    startQrScanner();
  };

  // --- FLUJO DE SALIDA VOLUNTARIA [ ✕ ]: VOZ @By4K.app + PODIO + CONFIRMACIÓN ---
  function openPodiumModal(isVipExitFlow) {
    isHallOfFameSweeping = false;
    if ($('btnOpenPodium')) $('btnOpenPodium').classList.remove('sweep-yellow');
    const active = participants.filter((p) => p.active);
    const byComp = [...active].sort((a, b) => b.completed - a.completed);
    const byDrinks = [...active].sort((a, b) => b.drinks - a.drinks);
    const bySurv = [...active].sort((a, b) => a.drinks - b.drinks);

    const alma = byComp[0]?.completed > 0 ? byComp[0] : null;
    const tanque = byDrinks[0]?.drinks > 0 ? byDrinks[0] : null;
    const sobrev = active.length >= 2 ? bySurv[0] : null;

    const card = $('infoModalCard');
    const totalPending = active.reduce((s, p) => s + (p.pendingShots || 0), 0);
    card.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <h3 style="font-size:16.5px;font-weight:900;color:var(--gold);">
          🏆 ${isVipExitFlow ? 'PODIO DE LA NOCHE VIP' : 'SALÓN DE LA FAMA'}
        </h3>
        <button class="icon-action" type="button" onclick="${isVipExitFlow ? 'confirmCloseVipDialog()' : "closeModal('infoModal')"}">✕</button>
      </div>
      ${totalPending > 0 ? `
        <div style="background:rgba(239,68,68,0.14);border:1px solid rgba(239,68,68,0.5);border-radius:10px;padding:6px 10px;font-size:11.5px;font-weight:800;text-align:center;color:#fca5a5;margin-bottom:8px;">
          ⚖️ Deudas de Juez pendientes en mesa: ${totalPending} shot(s)
        </div>
      ` : ''}
      ${isVipExitFlow ? `
        <div style="background:rgba(255,215,0,0.13);border:1px solid rgba(255,215,0,0.55);border-radius:11px;padding:8px 10px;font-size:11.5px;font-weight:700;text-align:center;color:#ffe57f;margin-bottom:10px;">
          🎯 Tip: Usa Solo Sorteo para rifar quién paga la cuenta • Síguenos en @By4K.app
        </div>
      ` : ''}
      <div class="podium-grid">
        <div class="podium-col">
          <div style="font-size:21px;">👑</div>
          <div style="font-size:10.5px;color:var(--gold);font-weight:800;">El Alma</div>
          <div style="font-size:12.5px;font-weight:900;margin-top:2px;">${alma ? alma.name : 'Pendiente'}</div>
          <div style="font-size:10px;color:var(--subtext);">${alma ? alma.completed : 0} retos</div>
        </div>
        <div class="podium-col">
          <div style="font-size:21px;">🍹</div>
          <div style="font-size:10.5px;color:var(--pink);font-weight:800;">El Tanque</div>
          <div style="font-size:12.5px;font-weight:900;margin-top:2px;">${tanque ? tanque.name : 'Pendiente'}</div>
          <div style="font-size:10px;color:var(--subtext);">${tanque ? tanque.drinks : 0} copas</div>
        </div>
        <div class="podium-col">
          <div style="font-size:21px;">🛡️</div>
          <div style="font-size:10.5px;color:var(--cyan);font-weight:800;">Sobreviviente</div>
          <div style="font-size:12.5px;font-weight:900;margin-top:2px;">${sobrev ? sobrev.name : 'Pendiente'}</div>
          <div style="font-size:10px;color:var(--subtext);">${sobrev ? sobrev.drinks : 0} copas</div>
        </div>
      </div>
      <div style="max-height:150px;overflow-y:auto;margin:12px 0;">
        ${active.map((p) => `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 2px;border-bottom:1px solid var(--border);font-size:12.5px;gap:6px;">
            <div>
              <div style="font-weight:700;">${p.name}</div>
              <div style="font-size:10.5px;font-family:monospace;color:var(--subtext);">🍸 ${p.drinks} | ✓ ${p.completed}</div>
            </div>
            ${(p.pendingShots || 0) > 0 ? `
              <div style="display:flex;align-items:center;gap:5px;">
                <span style="padding:2px 6px;border-radius:7px;background:rgba(239,68,68,0.18);border:1px solid rgba(239,68,68,0.6);color:#f87171;font-size:11px;font-weight:900;">🥃 ${p.pendingShots}</span>
                <button type="button" style="padding:2px 7px;border-radius:7px;background:rgba(16,185,129,0.18);border:1px solid #10b981;color:#34d399;font-size:10.5px;font-weight:800;cursor:pointer;" onclick="clearPwaPendingShots('${p.id}', ${!!isVipExitFlow})">Saldar</button>
              </div>
            ` : `<span style="font-size:10.5px;font-weight:800;color:#34d399;">✓ Al día</span>`}
          </div>
        `).join('')}
      </div>
      ${isVipExitFlow ? `
        <button class="btn-gold" type="button" onclick="confirmCloseVipDialog()">Continuar para cerrar Zona VIP ➔</button>
      ` : `
        <button class="btn-outline" type="button" onclick="resetNightScores()">🔄 Reiniciar Noche (Mantener Jugadores)</button>
      `}
    `;
    $('infoModal').style.display = 'flex';
  }

  window.clearPwaPendingShots = function(id, isExit) {
    const p = participants.find((x) => x.id === id);
    if (p) p.pendingShots = 0;
    if (debtPauseParticipantId === id) {
      debtPauseParticipantId = null;
      closeModal('debtPauseModal');
    }
    openPodiumModal(isExit);
  };

  window.resetNightScores = function() {
    participants.forEach((p) => { p.drinks = 0; p.pendingShots = 0; p.completed = 0; p.swapsLeft = 2; });
    completedChallengeTurnsCount = 0;
    isHallOfFameSweeping = false;
    debtPauseParticipantId = null;
    if ($('btnOpenPodium')) $('btnOpenPodium').classList.remove('sweep-yellow');
    closeModal('debtPauseModal');
    closeModal('infoModal');
    showToast('🎉 Marcadores reiniciados a cero');
  };

  window.confirmCloseVipDialog = function() {
    const card = $('infoModalCard');
    card.innerHTML = `
      <h3 style="font-size:17px;font-weight:900;color:#ff5566;margin-bottom:8px;">¿Cerrar Zona VIP?</h3>
      <p style="font-size:13.5px;color:var(--subtext);line-height:1.45;margin-bottom:18px;">
        Se purgarán los retos exclusivos de la casa y las fotos temporales de la sesión.
      </p>
      <div style="display:flex;gap:10px;">
        <button class="btn-outline" type="button" onclick="stopAndCancelCloseVip()">Cancelar</button>
        <button class="btn-pink" type="button" style="background:#ef4444;" onclick="executeVoluntaryCloseVip()">Cerrar Zona VIP</button>
      </div>
    `;
    $('infoModal').style.display = 'flex';
  };

  window.stopAndCancelCloseVip = function() {
    stopSpeech();
    closeModal('infoModal');
  };

  window.executeVoluntaryCloseVip = function() {
    stopSpeech();
    purgeVipSessionAndShowGate(true);
  };

  // --- ESCÁNER DE CÁMARA QR (BARCODEDETECTOR NATIVO + JSQR + FOTO NATIVA SIN PERMISO WEB) ---
  async function startQrScanner() {
    $('qrScannerModal').style.display = 'flex';
    const helpBox = $('qrCameraHelpBox');
    const helpText = $('qrCameraHelpText');
    const frameEl = $('qrScannerFrame');
    const torchBtn = $('btnToggleTorch');
    const waiterPinBox = $('waiterPinFallbackBox');
    if (helpBox) helpBox.style.display = 'none';
    if (frameEl) frameEl.style.display = 'block';
    if (torchBtn) torchBtn.style.display = '';
    if (waiterPinBox) {
      waiterPinBox.style.display = (qrScannerMode === 'waiter_picante' || qrScannerMode === 'waiter_salvavidas') ? 'block' : 'none';
      const pinInp = $('inpWaiterPinFallback');
      if (pinInp) pinInp.value = '';
    }
    $('lblScannerHint').textContent = 'Apunta la cámara al código QR del hablador de tu mesa o del carné del mesero.';

    // Aviso breve por voz al requerir desbloqueo QR (cola secuencial sin superposición)
    if (qrScannerMode === 'bar') {
      speakText('Escanea el código QR de tu mesa para activar la Zona VIP.');
    } else {
      speakText('Pide al mesero escanear su carné QR para desbloquear.');
    }

    const hideDeadCameraFrame = () => {
      if (frameEl) frameEl.style.display = 'none';
      if (torchBtn) torchBtn.style.display = 'none';
    };

    const video = $('qrVideo');
    const ua = navigator.userAgent || '';
    const isInAppWebView = /FBAN|FBAV|Instagram|WhatsApp|TikTok|Line\//i.test(ua);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      hideDeadCameraFrame();
      $('lblScannerHint').textContent = '⚠️ Tu navegador restringe la cámara web en vivo.';
      if (helpBox && helpText) {
        helpText.innerHTML = isInAppWebView
          ? 'Estás en el navegador interno de una red social. Usa <strong>"📷 Tomar Foto al QR (1 toque)"</strong> abajo o abre este enlace en <strong>Chrome / Safari</strong>.'
          : (qrScannerMode === 'bar'
              ? 'Usa <strong>"📷 Tomar Foto al QR (1 toque)"</strong> abajo (abre directo tu cámara, sin buscar archivos) o escanea con la cámara normal de tu celular para entrar ya desbloqueado.'
              : 'Usa <strong>"📷 Tomar Foto al QR (1 toque)"</strong> abajo o pídele al mesero ingresar su llave arriba.');
        helpBox.style.display = 'block';
      }
      return;
    }

    try {
      try {
        qrStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false
        });
      } catch (firstErr) {
        if (firstErr && (firstErr.name === 'OverconstrainedError' || firstErr.name === 'NotFoundError')) {
          qrStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        } else {
          throw firstErr;
        }
      }

      video.srcObject = qrStream;
      await video.play();

      const nativeDetector = ('BarcodeDetector' in window)
        ? new window.BarcodeDetector({ formats: ['qr_code'] })
        : null;
      const canvas = $('qrHiddenCanvas');
      const ctx = canvas.getContext('2d', { willReadFrequently: true });

      const scanLoop = async () => {
        if (!qrStream) return;
        if (video.readyState >= 2) {
          let rawVal = null;
          if (nativeDetector) {
            try {
              const codes = await nativeDetector.detect(video);
              if (codes && codes.length > 0) rawVal = codes[0].rawValue;
            } catch (_) {}
          }
          if (!rawVal && window.jsQR) {
            const vw = video.videoWidth || 640;
            const vh = video.videoHeight || 480;
            const scale = Math.min(1, 720 / Math.max(vw, vh));
            canvas.width = Math.round(vw * scale);
            canvas.height = Math.round(vh * scale);
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const code = window.jsQR(imgData.data, imgData.width, imgData.height, { inversionAttempts: 'attemptBoth' });
            if (code && code.data) rawVal = code.data;
          }
          if (rawVal) {
            await handleDecodedQrValue(rawVal);
            return;
          }
        }
        qrScanRaf = requestAnimationFrame(scanLoop);
      };
      qrScanRaf = requestAnimationFrame(scanLoop);
    } catch (err) {
      hideDeadCameraFrame();
      const errName = (err && err.name) ? err.name : '';
      let permState = '';
      try {
        if (navigator.permissions && navigator.permissions.query) {
          const st = await navigator.permissions.query({ name: 'camera' });
          permState = st.state;
        }
      } catch (_) {}

      $('lblScannerHint').textContent = '⚠️ Permiso de cámara web bloqueado en este sitio.';
      if (helpBox && helpText) {
        if (isInAppWebView) {
          helpText.innerHTML = '<strong>Usa "📷 Tomar Foto al QR (1 toque)" o abre en Chrome/Safari:</strong> WhatsApp/Instagram bloquean el video web.';
        } else if (permState === 'denied' || errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
          helpText.innerHTML =
            '<strong>Por privacidad de Chrome, una ventana pop-up no puede desbloquear un permiso ya negado en este dominio.</strong><br>' +
            '• <strong>Opción rápida:</strong> Toca <strong>"📷 Tomar Foto al QR (1 toque)"</strong> abajo (abre tu cámara al instante).<br>' +
            '• <strong>Para activar video en vivo:</strong> Toca el ícono de ajustes/ⓘ junto a la URL arriba → <em>Permisos → Cámara → Permitir</em> y pulsa <em>Reintentar</em>.' +
            (qrScannerMode === 'bar'
              ? '<br>• <strong>Consejo de mesa:</strong> Si apuntas la cámara normal de tu celular al QR del hablador, entra directo sin pedir cámara web.'
              : '');
        } else {
          helpText.innerHTML = 'No se pudo iniciar el video en vivo. Usa <strong>"📷 Tomar Foto al QR (1 toque)"</strong> abajo o ingresa la llave manual.';
        }
        helpBox.style.display = 'block';
      }
    }
  }

  window.stopQrScanner = function() {
    if (qrScanRaf) cancelAnimationFrame(qrScanRaf);
    qrScanRaf = null;
    if (qrStream) {
      qrStream.getTracks().forEach((t) => t.stop());
      qrStream = null;
    }
    qrTorchOn = false;
    closeModal('qrScannerModal');
  };

  async function handleDecodedQrValue(rawVal) {
    stopQrScanner();
    if (qrScannerMode === 'bar') {
      const res = await processRawVipPayload(rawVal, false);
      if (!res.ok) {
        $('gateError').textContent = res.error;
        $('gateError').style.display = 'block';
      } else {
        $('gateError').style.display = 'none';
      }
    } else {
      const ok = await verifyWaiterQr(rawVal);
      if (!ok) {
        showToast('❌ Carné de mesero no reconocido para este bar', '#ef4444');
        return;
      }
      tel.totalWaiterCalls++;
      tel.dWaiter++;
      if (qrScannerMode === 'waiter_picante') {
        activeSession.isPicanteVip = true;
        localStorage.setItem(LS_SESSION, JSON.stringify(activeSession));
        flushBarTelemetry('LLAMADA_MESERO', 'ACTIVA', 'Activación Picante VIP en PWA');
        syncTopAndBottomControlsUI();
        showToast('🌶️ ¡Picante VIP activado con carné del mesero!', '#ff007f');
      } else if (qrScannerMode === 'waiter_salvavidas') {
        flushBarTelemetry('LLAMADA_MESERO', 'ACTIVA', 'Salvavidas de reto validado por mesero');
        sfxVictory.play().catch(() => {});
        showToast('👑 ¡Reto perdonado por el mesero! Siguiente turno libre.');
        window.dismissWinner(false);
      }
    }
  }

  // --- PARTICIPANTES Y BURBUJAS FLOTANTES ---
  function compressImageToDataUrl(file) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          const c = document.createElement('canvas');
          const sz = 140;
          c.width = sz;
          c.height = sz;
          const g = c.getContext('2d');
          const minSide = Math.min(img.width, img.height);
          const sx = (img.width - minSide) / 2;
          const sy = (img.height - minSide) / 2;
          g.drawImage(img, sx, sy, minSide, minSide, 0, 0, sz, sz);
          resolve(c.toDataURL('image/jpeg', 0.72));
        };
        img.src = e.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function renderPlayersList() {
    const box = $('playersListContainer');
    box.innerHTML = participants.map((p, idx) => {
      const dotStyle = p.photoDataUrl
        ? `background-image:url('${p.photoDataUrl}');`
        : `background:${p.color};`;
      return `
        <div class="player-item">
          <div class="player-dot" style="${dotStyle}">${p.photoDataUrl ? '' : getInitials(p.name)}</div>
          <div style="flex:1;font-weight:700;font-size:13.5px;opacity:${p.active ? 1 : 0.45};">${p.name}</div>
          <input type="checkbox" ${p.active ? 'checked' : ''} onchange="togglePlayerActive(${idx})" style="width:18px;height:18px;accent-color:var(--cyan);">
          <button class="icon-action" type="button" style="color:#ff5566;font-size:15px;" onclick="removePlayer(${idx})">🗑️</button>
        </div>
      `;
    }).join('');
  }

  window.togglePlayerActive = function(idx) {
    participants[idx].active = !participants[idx].active;
    renderPlayersList();
    renderFloatingBubbles();
    syncTopAndBottomControlsUI();
    drawRouletteWheel();
  };

  window.removePlayer = function(idx) {
    if (participants.length <= 2) {
      showToast('Mínimo 2 participantes en la mesa', '#ef4444');
      return;
    }
    participants.splice(idx, 1);
    renderPlayersList();
    renderFloatingBubbles();
    syncTopAndBottomControlsUI();
    drawRouletteWheel();
  };

  function renderFloatingBubbles() {
    const layer = $('bubblesLayer');
    if (!layer) return;
    const active = participants.filter((p) => p.active);
    layer.innerHTML = active.map((p, i) => {
      const isJudge = !isSoloSorteo && activeJudgeId && p.id === activeJudgeId;
      const style = p.photoDataUrl
        ? `background-image:url('${p.photoDataUrl}');color:${p.color};`
        : `background:${p.color};color:${p.color};`;
      return `<div class="floating-bubble ${isJudge ? 'is-judge' : ''}" data-bidx="${i}" style="${style}">${p.photoDataUrl ? '' : `<span style="color:#fff;">${getInitials(p.name)}</span>`}</div>`;
    }).join('');
  }

  let _lastAnimMs = 0;
  let _lastDrumPaintMs = 0;

  function animateFloatingBubbles(now) {
    if (activeSession) {
      const dt = _lastAnimMs ? Math.min(0.1, (now - _lastAnimMs) / 1000) : 0.016;
      _lastAnimMs = now;

      const t = now * 0.00042;
      const nodes = document.querySelectorAll('.floating-bubble');
      const w = window.innerWidth;
      const h = window.innerHeight;
      nodes.forEach((el, i) => {
        const phase = i * 1.15;
        const u = 0.5 + 0.39 * Math.sin(t + phase);
        const v = 0.52 + 0.36 * Math.cos(1.6 * t + phase);
        const x = Math.max(8, Math.min(w - 60, u * w - 26));
        const y = Math.max(70, Math.min(h - 70, v * h - 26));
        el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      });

      // Animar Aro Neón Tornasol sutil (solo en tema Neón)
      if (visualTheme === 'neon') {
        neonRingPhase = (neonRingPhase + dt * (isSpinning ? 2.3 : 0.72)) % (Math.PI * 2 * 1000);
        if (!isSpinning) {
          drawRouletteWheel();
        }
      }

      // Girar los tambores simultáneamente mientras gira la ruleta grande
      if (isSpinning && !isSoloSorteo) {
        drumRollJudge += dt * 7.8;
        drumRollTarget += dt * 10.2;
        if (now - _lastDrumPaintMs > 75) {
          _lastDrumPaintMs = now;
          renderRoleDrums();
        }
      }
    }
    requestAnimationFrame(animateFloatingBubbles);
  }

  // --- SINCRONIZACIÓN DE CONTROLES E INTERFAZ UNIFICADA ---
  function syncTopAndBottomControlsUI() {
    const btnMode = $('btnToggleMode');
    btnMode.textContent = isSoloSorteo ? '🎯 Solo Sorteo ⇄' : '🎲 Con Retos ⇄';
    btnMode.className = `pill-btn ${isSoloSorteo ? 'active-sorteo' : 'active-retos'}`;

    $('topActionsRetos').style.display = isSoloSorteo ? 'none' : 'flex';
    $('intensityBar').style.display = isSoloSorteo ? 'none' : 'flex';
    $('btnPicanteVipPill').style.display = isSoloSorteo ? 'none' : 'inline-flex';
    $('wildcardsSettingsBlock').style.display = isSoloSorteo ? 'none' : 'block';

    const themeMap = { neon: '🎉 Neón', day: '☀️ Día', night: '🌙 Noche' };
    $('btnCycleTheme').textContent = themeMap[visualTheme];
    document.body.classList.toggle('theme-day', visualTheme === 'day');
    document.body.classList.toggle('theme-night', visualTheme === 'night');

    if (activeSession) {
      const bdgPic = $('bdgPicanteVip');
      bdgPic.textContent = activeSession.isPicanteVip ? 'ON' : 'OFF';
      bdgPic.className = `status-badge ${activeSession.isPicanteVip ? 'on' : ''}`;
    }
    renderRoleDrums();

    const activeCount = participants.filter((p) => p.active).length;
    const remCount = participants.filter((p) => p.active && !eliminatedIds.has(p.id)).length;
    const bdgElim = $('bdgElim');
    bdgElim.textContent = isEliminationMode ? `ON (${remCount}/${activeCount})` : 'OFF';
    bdgElim.className = `status-badge ${isEliminationMode ? 'on' : ''}`;

    $('btnParticipants').textContent = `👥 Participantes (${isEliminationMode ? remCount : activeCount})`;

    document.querySelectorAll('#intensityBar .int-item').forEach((el) => {
      const lv = Number(el.dataset.level);
      el.classList.toggle('selected', lv === partyIntensity);
    });
  }

  // --- BOTÓN DE INSTALACIÓN PWA (ANDROID NATIVO + GUÍA VISUAL IPHONE SAFARI) ---
  function isAppInstalledStandalone() {
    return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  }

  function updateInstallButtonsState() {
    const installed = isAppInstalledStandalone();
    ['btnInstallGate', 'btnInstallTop'].forEach((id) => {
      const b = $(id);
      if (!b) return;
      b.textContent = installed ? '✓ Instalada' : '📲 Instalar';
    });
  }

  async function handleInstallPwaClick() {
    if (isAppInstalledStandalone()) {
      showToast('✓ Ruleta By4K VIP ya está instalada en tu inicio');
      return;
    }

    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      if (choice && choice.outcome === 'accepted') {
        deferredInstallPrompt = null;
        updateInstallButtonsState();
      }
      return;
    }

    const ua = navigator.userAgent || '';
    const isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isAndroid = /Android/i.test(ua);
    let isBrave = false;
    try {
      isBrave = !!(navigator.brave && (await navigator.brave.isBrave()));
    } catch (_) {}
    const isFirefox = /Firefox|FxiOS/i.test(ua);
    const isCriOS = /CriOS/i.test(ua);
    const body = $('installGuideBody');

    if (isIOS) {
      const iosBrowserName = isCriOS ? 'Chrome en iPhone' : (isBrave ? 'Brave en iPhone' : 'Safari');
      body.innerHTML = `
        <p style="margin-bottom:10px;">Instala el acceso directo oficial de <strong>Ruleta By4K VIP</strong> en tu iPhone (${iosBrowserName}):</p>
        <div class="plan-mini"><strong>1.</strong> Toca el botón <strong>Compartir</strong> <span style="color:var(--cyan);font-weight:900;">[ ⎋ ]</span> ${isCriOS ? 'en la barra superior derecha' : 'en la barra inferior'}.</div>
        <div class="plan-mini"><strong>2.</strong> Desliza hacia abajo y selecciona <strong>"Agregar a pantalla de inicio" (➕)</strong>.</div>
        <div class="plan-mini"><strong>3.</strong> Pulsa <strong>"Agregar"</strong> arriba a la derecha ¡y listo!</div>
        ${!isCriOS && /Instagram|WhatsApp|FBAN|FBAV/i.test(ua) ? `<p style="font-size:11.5px;color:#ffd700;margin-top:8px;">⚠️ Estás en un navegador interno: toca <strong>••• → Abrir en Safari</strong> primero.</p>` : ''}
      `;
    } else if (isBrave && isAndroid) {
      const cleanUrl = window.location.href.replace(/^https?:\/\//, '');
      const chromeIntent = `intent://${cleanUrl}#Intent;scheme=https;package=com.android.chrome;end`;
      body.innerHTML = `
        <p style="margin-bottom:10px;">Estás usando <strong>Brave en Android</strong> (Brave bloquea el aviso automático de instalación por privacidad):</p>
        <div class="plan-mini"><strong>Opción 1 (Desde Brave):</strong> Toca el menú <strong>(⋮)</strong> → <strong>"Agregar a la pantalla principal"</strong> → <strong>"Instalar"</strong>.</div>
        <div class="plan-mini"><strong>Opción 2 (Instalación rápida):</strong> Ábrela con 1 toque en Chrome para instalarla como App Web completa:</div>
        <a href="${chromeIntent}" class="btn-cyan" style="display:block;text-align:center;text-decoration:none;margin-top:8px;padding:10px;border-radius:12px;font-weight:900;">
          🌐 Abrir en Chrome e Instalar
        </a>
      `;
    } else if (isFirefox && isAndroid) {
      body.innerHTML = `
        <p style="margin-bottom:10px;">Instala <strong>Ruleta By4K VIP</strong> en Firefox Android:</p>
        <div class="plan-mini"><strong>1.</strong> Toca el menú de 3 puntos <strong>(⋮)</strong>.</div>
        <div class="plan-mini"><strong>2.</strong> Selecciona <strong>"Instalar"</strong> o <strong>"Añadir a pantalla de inicio"</strong>.</div>
      `;
    } else {
      body.innerHTML = `
        <p style="margin-bottom:10px;">Para dejar <strong>Ruleta By4K VIP</strong> en la pantalla principal de tu celular:</p>
        <div class="plan-mini"><strong>1.</strong> Toca el menú de 3 puntos <strong>(⋮)</strong> arriba a la derecha en tu navegador (Chrome, Edge, Opera o Samsung Internet).</div>
        <div class="plan-mini"><strong>2.</strong> Elige <strong>"Instalar aplicación"</strong> o <strong>"Agregar a la pantalla principal"</strong>.</div>
        <p style="font-size:11.5px;color:var(--subtext);margin-top:8px;">💡 ¿Quieres la App completa con 185 retos para casa y 4 voces? Descárgala en Android.</p>
      `;
    }
    $('installGuideModal').style.display = 'flex';
  }

  // --- RELOJ MAESTRO DE 1 SEGUNDO: CONTEO REGRESIVO, BARAJAR (5m/10m) E INACTIVIDAD (3m) ---
  function startMasterTicker() {
    setInterval(() => {
      persistLastTrueEpoch();
      if (!activeSession) return;

      const remMs = getRemainingSessionMs();
      if (remMs <= 0) {
        // EXPIRACIÓN EXACTA 00:00: Bloqueo directo sin podio y pantalla de conversión
        purgeVipSessionAndShowGate(true);
        return;
      }

      const totalSec = Math.floor(remMs / 1000);
      const hh = String(Math.floor(totalSec / 3600)).padStart(2, '0');
      const mm = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
      const ss = String(totalSec % 60).padStart(2, '0');
      $('lblRemainingTimer').textContent = `⏳ ${hh}:${mm}:${ss} restantes`;

      const nowP = performance.now();
      const sessionMins = (nowP - sessionActivatedPerf) / 60000;
      const minsInLevel = (nowP - levelEnteredPerf) / 60000;
      const shuffleMins = (nowP - lastShufflePerf) / 60000;
      const shuffleVoiceMins = (nowP - lastShuffleVoicePerf) / 60000;
      const idleMins = (nowP - lastActivityPerf) / 60000;

      // Sugerencias de intensidad cada 15 minutos (0-15m N1 -> 15m N2 -> +15m N3 -> +15m Picante VIP)
      const sweepL2 = !isSoloSorteo && partyIntensity === 1 && minsInLevel >= 15 && sessionMins < 30;
      const sweepL3 = !isSoloSorteo && ((partyIntensity === 2 && minsInLevel >= 15) || (partyIntensity === 1 && sessionMins >= 30));
      const sweepPicante = !isSoloSorteo && partyIntensity === 3 && minsInLevel >= 15 && !activeSession.isPicanteVip;

      $('intLevel2').classList.toggle('sweep-green', sweepL2);
      $('intLevel3').classList.toggle('sweep-green', sweepL3);
      $('btnPicanteVipPill').classList.toggle('sweep-green', sweepPicante);

      // Sugerencia visual verde en Barajar a los 5 minutos
      $('btnShuffle').classList.toggle('sweep-green', shuffleMins >= 5);

      // Latido periódico de telemetría cada 2 minutos si hay cambios pendientes
      if (tel.dirty && Math.floor(totalSec) % 120 === 0) {
        flushBarTelemetry('UPDATE_DIARIO_BAR', 'ACTIVA', 'Consolidado periódico PWA');
      }

      // Avisos por voz en cola secuencial (sin interrumpir giros ni modales abiertos)
      const anyModalOpen = ['winnerModal', 'participantsModal', 'settingsModal', 'infoModal', 'qrScannerModal']
        .some((id) => $(id).style.display === 'flex');

      if (!isSpinning && !anyModalOpen && !isSpeaking) {
        if (sweepL2 && !hasSpokenLevel2Hint) {
          hasSpokenLevel2Hint = true;
          lastActivityPerf = nowP;
          speakText('Ya llevan quince minutos en ambiente. Si quieren subir la intensidad, pueden pasar al nivel Calentando.');
        } else if (sweepL3 && !hasSpokenLevel3Hint) {
          hasSpokenLevel3Hint = true;
          lastActivityPerf = nowP;
          speakText('La fiesta está prendida. Si quieren retos más intensos, pueden subir al nivel Rave.');
        } else if (sweepPicante && !hasSpokenPicanteHint) {
          hasSpokenPicanteHint = true;
          lastActivityPerf = nowP;
          speakText('Están en el último nivel. Si ya hay confianza en el grupo, pueden pedir al mesero activar el Modo Picante.');
        } else if (consecutiveIdlePrompts < 3) {
          if (shuffleMins >= 10 && shuffleVoiceMins >= 10) {
            lastShuffleVoicePerf = nowP;
            lastActivityPerf = nowP;
            consecutiveIdlePrompts++;
            speakText('Si quieres incrementar la aleatoriedad, puedes usar la opción barajar.');
          } else if (idleMins >= 3) {
            lastActivityPerf = nowP;
            consecutiveIdlePrompts++;
            const phrases = [
              '¿Quién sigue? No dejen enfriar la noche, gira la ruleta.',
              'Si quieres incrementar la aleatoriedad, puedes usar la opción barajar.',
              'La ruleta VIP está esperando al siguiente valiente. ¡Toca girar!'
            ];
            speakText(phrases[idleRotationIdx % phrases.length]);
            idleRotationIdx++;
          }
        }
      }
    }, 1000);
  }

  // --- ENLACE DE EVENTOS DE INTERFAZ ---
  function bindEvents() {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      updateInstallButtonsState();
    });

    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      updateInstallButtonsState();
      showToast('🎉 ¡Ruleta By4K VIP instalada en tu pantalla de inicio!');
    });

    window.addEventListener('resize', resizeWheelCanvas);

    // Detectar navegador interno de Instagram / WhatsApp / TikTok
    if (/Instagram|FBAN|FBAV|WhatsApp|BytedanceWebview|Musical\.ly/i.test(navigator.userAgent || '')) {
      $('inAppBrowserBanner').style.display = 'block';
    }

    $('btnInstallGate').addEventListener('click', handleInstallPwaClick);
    $('btnInstallTop').addEventListener('click', handleInstallPwaClick);

    $('btnScanBarQr').addEventListener('click', () => {
      qrScannerMode = 'bar';
      $('lblScannerTitle').textContent = '📷 Escanear QR de Mesa VIP';
      startQrScanner();
    });

    $('btnValidateCode').addEventListener('click', async () => {
      const code = $('inpBackupCode').value;
      const res = await processRawVipPayload(code, false);
      if (!res.ok) {
        $('gateError').textContent = res.error;
        $('gateError').style.display = 'block';
      } else {
        $('gateError').style.display = 'none';
      }
    });

    $('btnPlayStoreConversion').addEventListener('click', () => {
      postTelemetry({
        action: 'CLICK_DESCARGA_PWA',
        fechaOperativa: computeOperationalDate(trueNowMs()),
        plataforma: 'PWA_Web'
      });
    });

    $('btnToggleMode').addEventListener('click', () => {
      lastActivityPerf = performance.now();
      isSoloSorteo = !isSoloSorteo;
      syncTopAndBottomControlsUI();
      drawRouletteWheel();
    });

    $('btnCycleTheme').addEventListener('click', () => {
      visualTheme = visualTheme === 'neon' ? 'day' : (visualTheme === 'day' ? 'night' : 'neon');
      syncTopAndBottomControlsUI();
      drawRouletteWheel();
    });

    $('btnOpenPodium').addEventListener('click', () => openPodiumModal(false));

    $('btnOpenLegal').addEventListener('click', () => {
      $('infoModalCard').innerHTML = `
        <h3 style="font-size:17px;font-weight:900;color:var(--gold);margin-bottom:8px;">🔞 Consumo Responsable</h3>
        <p style="font-size:12.5px;line-height:1.5;color:var(--subtext);margin-bottom:14px;">
          • Exclusivo para mayores de 18 años.<br>
          • El exceso de alcohol es perjudicial para la salud (Ley 30 de 1986).<br>
          • Prohíbase el expendio de bebidas embriagantes a menores de edad (Ley 124 de 1994).<br>
          • Todos los retos son voluntarios y pueden jugarse con bebidas sin alcohol.<br>
          • Si tomas, entrega las llaves.
        </p>
        <button class="btn-gold" type="button" onclick="closeModal('infoModal')">Entendido</button>
      `;
      $('infoModal').style.display = 'flex';
    });

    $('btnOpenTokensGuide').addEventListener('click', () => {
      $('infoModalCard').innerHTML = `
        <h3 style="font-size:17px;font-weight:900;color:var(--gold);margin-bottom:8px;">⚖️ Zona VIP • 100% Digital</h3>
        <p style="font-size:12.5px;line-height:1.5;color:var(--subtext);margin-bottom:14px;">
          • <strong>🔄 Turnos en Ronda:</strong> Pasen el celular a la derecha en cada turno o déjenlo en el centro.<br>
          • <strong>⚖️ Juez Rotativo:</strong> El visor elige al Juez de cada reto para validar cumplimiento o aplicar castigo (+1 🍸).<br>
          • <strong>👑 Regla de la Mesa:</strong> Si sale el comodín dorado, quien giró decide el siguiente reto.<br>
          • <strong>🪪 Carné del Mesero:</strong> Valida ayudas e inmunidad escaneando el QR del mesero en pantalla.
        </p>
        <button class="btn-gold" type="button" onclick="closeModal('infoModal')">¡Entendido!</button>
      `;
      $('infoModal').style.display = 'flex';
    });

    // Salida voluntaria [ ✕ ]: Dispara voz @By4K.app + Podio + Confirmación
    $('btnVipExitX').addEventListener('click', () => {
      lastActivityPerf = performance.now();
      speakText('¡Gran noche! Pasa a Solo Sorteo para rifar quién paga la cuenta. Desbloquea el Pase 48 horas o el Modo PRO en nuestra app, y síguenos en arroba By4K punto app.');
      openPodiumModal(true);
    });

    document.querySelectorAll('#intensityBar .int-item').forEach((el) => {
      el.addEventListener('click', () => {
        partyIntensity = Number(el.dataset.level) || 1;
        levelEnteredPerf = performance.now();
        $('intLevel2').classList.remove('sweep-green');
        $('intLevel3').classList.remove('sweep-green');
        syncTopAndBottomControlsUI();
      });
    });

    $('btnCenterSpin').addEventListener('click', triggerSpin);
    $('wheelCanvas').addEventListener('click', () => {
      if (isSpinning) {
        finishSpin(currentSpinTargetAngle);
      } else {
        triggerSpin();
      }
    });

    $('btnEliminationPill').addEventListener('click', () => {
      isEliminationMode = !isEliminationMode;
      eliminatedIds.clear();
      syncTopAndBottomControlsUI();
      drawRouletteWheel();
    });

    $('btnPicanteVipPill').addEventListener('click', () => {
      if (!activeSession) return;
      if (activeSession.isPicanteVip) {
        activeSession.isPicanteVip = false;
        localStorage.setItem(LS_SESSION, JSON.stringify(activeSession));
        syncTopAndBottomControlsUI();
        showToast('🌶️ Modo Picante VIP desactivado');
      } else {
        qrScannerMode = 'waiter_picante';
        $('lblScannerTitle').textContent = '🌶️ Carné del Mesero (Activar Picante VIP)';
        startQrScanner();
      }
    });

    $('btnShuffle').addEventListener('click', () => {
      if (isSpinning) return;
      for (let i = participants.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [participants[i], participants[j]] = [participants[j], participants[i]];
      }
      const activeCount = participants.filter((p) => p.active).length;
      if (activeCount >= 2) {
        const prevBomb = bombSlotAfterIdx;
        const prevDict = dictatorSlotAfterIdx;
        const slots = Array.from({ length: activeCount }, (_, k) => k);
        for (let k = slots.length - 1; k > 0; k--) {
          const r = Math.floor(Math.random() * (k + 1));
          [slots[k], slots[r]] = [slots[r], slots[k]];
        }
        bombSlotAfterIdx = slots[0];
        dictatorSlotAfterIdx = slots[1];
        if (activeCount >= 3 && hasShuffledWildcards && bombSlotAfterIdx === prevBomb && dictatorSlotAfterIdx === prevDict) {
          bombSlotAfterIdx = slots[1];
          dictatorSlotAfterIdx = slots.length > 2 ? slots[2] : slots[0];
        }
      } else {
        bombSlotAfterIdx = 0;
        dictatorSlotAfterIdx = 0;
      }
      hasShuffledWildcards = true;
      lastShufflePerf = performance.now();
      lastShuffleVoicePerf = performance.now();
      lastActivityPerf = performance.now();
      consecutiveIdlePrompts = 0;
      $('btnShuffle').classList.remove('sweep-green');
      renderFloatingBubbles();
      drawRouletteWheel();
      showToast('🔀 Participantes y comodines barajados');
    });

    $('btnParticipants').addEventListener('click', () => {
      renderPlayersList();
      $('participantsModal').style.display = 'flex';
    });

    $('inpNewPlayerPhoto').addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0];
      if (f) {
        pendingNewPhotoDataUrl = await compressImageToDataUrl(f);
        $('lblPendingPhoto').style.display = 'block';
      }
    });

    $('btnAddPlayer').addEventListener('click', () => {
      const nm = ($('inpNewPlayerName').value || '').trim();
      if (!nm) return;
      participants.push({
        id: 'p_' + Date.now(),
        name: nm,
        color: PLAYER_COLORS[participants.length % PLAYER_COLORS.length],
        active: true,
        photoDataUrl: pendingNewPhotoDataUrl,
        drinks: 0,
        pendingShots: 0,
        completed: 0,
        swapsLeft: 2
      });
      $('inpNewPlayerName').value = '';
      pendingNewPhotoDataUrl = null;
      $('lblPendingPhoto').style.display = 'none';
      renderPlayersList();
      renderFloatingBubbles();
      syncTopAndBottomControlsUI();
      drawRouletteWheel();
    });

    $('btnSettings').addEventListener('click', () => {
      $('settingsModal').style.display = 'flex';
    });

    $('selSoundPreset').addEventListener('change', (e) => {
      soundPreset = Number(e.target.value) || 0;
      if (soundPreset > 0 && SOUND_FILES[soundPreset]) {
        const prev = new Audio(SOUND_FILES[soundPreset]);
        prev.volume = generalVolume;
        prev.play().catch(() => {});
        setTimeout(() => { try { prev.pause(); } catch (_) {} }, 1800);
      }
    });

    if ($('rngGeneralVolume')) {
      $('rngGeneralVolume').addEventListener('input', (e) => {
        const pct = Number(e.target.value);
        applyGeneralVolume(pct / 100);
        $('lblGeneralVol').textContent = `${pct}%`;
      });
    }

    $('rngSpinSec').addEventListener('input', (e) => {
      maxSpinSec = Number(e.target.value) || 7;
      $('lblSpinMaxSec').textContent = `${maxSpinSec}s`;
    });

    $('chkBombWildcard').addEventListener('change', (e) => {
      useBombWildcard = e.target.checked;
      drawRouletteWheel();
    });

    $('chkDictatorWildcard').addEventListener('change', (e) => {
      useDictatorWildcard = e.target.checked;
      drawRouletteWheel();
    });

    $('btnToggleTorch').addEventListener('click', async () => {
      if (!qrStream) return;
      const track = qrStream.getVideoTracks()[0];
      if (!track) return;
      try {
        qrTorchOn = !qrTorchOn;
        await track.applyConstraints({ advanced: [{ torch: qrTorchOn }] });
      } catch (_) {
        showToast('Linterna no disponible en este navegador', '#ef4444');
      }
    });

    const btnRetry = $('btnRetryCamera');
    if (btnRetry) {
      btnRetry.addEventListener('click', () => {
        if (qrStream) {
          qrStream.getTracks().forEach((t) => t.stop());
          qrStream = null;
        }
        startQrScanner();
      });
    }

    const submitWaiterPinFallback = () => {
      const val = ($('inpWaiterPinFallback')?.value || '').trim();
      if (!val) {
        showToast('Ingresa la llave o PIN del mesero', '#ef4444');
        return;
      }
      handleDecodedQrValue(val);
    };
    $('btnValidateWaiterPin')?.addEventListener('click', submitWaiterPinFallback);
    $('inpWaiterPinFallback')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') submitWaiterPinFallback();
    });

    window.addEventListener('orientationchange', () => setTimeout(resizeWheelCanvas, 180));

    $('inpQrImageFallback').addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = async (ev) => {
        const img = new Image();
        img.onload = async () => {
          let decoded = null;
          // 1. Intentar BarcodeDetector nativo directo sobre la imagen si existe
          if ('BarcodeDetector' in window) {
            try {
              const det = new window.BarcodeDetector({ formats: ['qr_code'] });
              const found = await det.detect(img);
              if (found && found.length > 0 && found[0].rawValue) {
                decoded = found[0].rawValue;
              }
            } catch (_) {}
          }
          // 2. Redimensionar inteligentemente a 1000px y 640px para jsQR (evita fallos con fotos de 12-48 MP)
          if (!decoded && window.jsQR) {
            const c = $('qrHiddenCanvas');
            const g = c.getContext('2d', { willReadFrequently: true });
            for (const maxDim of [1000, 640, 1400]) {
              const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
              c.width = Math.max(1, Math.round(img.width * scale));
              c.height = Math.max(1, Math.round(img.height * scale));
              g.clearRect(0, 0, c.width, c.height);
              g.drawImage(img, 0, 0, c.width, c.height);
              const d = g.getImageData(0, 0, c.width, c.height);
              const code = window.jsQR(d.data, d.width, d.height, { inversionAttempts: 'attemptBoth' });
              if (code && code.data) {
                decoded = code.data;
                break;
              }
            }
          }
          e.target.value = '';
          if (decoded) {
            handleDecodedQrValue(decoded);
          } else {
            showToast('❌ No se detectó un QR nítido en la foto. Acércate un poco más e intenta de nuevo.', '#ef4444');
          }
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(f);
    });
  }

  // --- INICIALIZACIÓN ---
  async function bootstrap() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }

    bindEvents();
    updateInstallButtonsState();
    requestAnimationFrame(animateFloatingBubbles);
    startMasterTicker();

    await fetchServerClockAndBars();

    // 1. Si llega por URL directa desde cámara nativa (?qr=... o ?code=...)
    const params = new URLSearchParams(window.location.search);
    const urlPayload = params.get('qr') || params.get('p') || params.get('code');
    const wantInstall = params.get('install') === '1';

    if (urlPayload) {
      window.history.replaceState({}, document.title, window.location.pathname);
      const res = await processRawVipPayload(urlPayload, false);
      if (res.ok) return;
    }

    // 2. Restaurar sesión VIP vigente si existe y pasa el Triple Candado
    try {
      const saved = JSON.parse(localStorage.getItem(LS_SESSION) || 'null');
      if (saved && saved.expiresAtMs) {
        if (hasClockRollbackDetected() || trueNowMs() >= saved.expiresAtMs) {
          localStorage.removeItem(LS_SESSION);
          purgeVipSessionAndShowGate(true);
        } else {
          activeSession = saved;
          activeSession.isPicanteVip = false; // Picante VIP siempre inicia OFF al reabrir
          monoStartPerf = performance.now();
          monoInitialRemainingMs = saved.expiresAtMs - trueNowMs();
          enterVipStageUI();
        }
      }
    } catch (_) {}

    if (wantInstall) {
      setTimeout(handleInstallPwaClick, 450);
    }
  }

  bootstrap();
})();
