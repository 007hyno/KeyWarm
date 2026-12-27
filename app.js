(function () {
 'use strict';
 var ALPHABET = 'abcdefghijklmnopqrstuvwxyz';
 var MAX_SESSION_MS = 150000; // 2.5 minutes (LETTERS)
 var MAX_WORDS_SESSION_MS = 240000; // 4 minutes (WORDS)
 var IDLE_PAUSE_MS = 5000;
 var TICK_MS = 100;
 var RANDOM_BATCH_SIZE = 28;
 var STORAGE_KEY = 'keywarm_stats_v1';
 var STORAGE_ARCADE_KEY = 'keywarm_arcade_v1';
 var STORAGE_MUTE_KEY = 'keywarm_muted_v1';
 var HISTORY_DECAY = 0.7;
 var FOCUS_KEY_COUNT = 3;
 var FOCUS_WORD_PROB = 0.6;
 var WORDS_MIN_PER_LINE = 8;
 var WORDS_MAX_PER_LINE = 10;
 var IGNORED_KEYS = {
  Shift: true,
  Control: true,
  Alt: true,
  Meta: true
 };
 var FIXED_BLOCKS = [
  { round: 1, label: 'ROUND 1: A\u2013Z IN ORDER', text: ALPHABET },
  { round: 2, label: 'ROUND 2: HOME ROW', text: 'asdfghjkl' + 'lkjhgfdsa' },
  { round: 2, label: 'ROUND 2: TOP ROW', text: 'qwertyuiop' + 'poiuytrewq' },
  { round: 2, label: 'ROUND 2: BOTTOM ROW', text: 'zxcvbnm' + 'mnbvcxz' }
 ];
 var elTopMeta = document.getElementById('topbar-meta');
 var viewStart = document.getElementById('view-start');
 var viewLetters = document.getElementById('view-letters');
 var viewDone = document.getElementById('view-done');
 var btnMute = document.getElementById('btn-mute');
 var btnLetters = document.getElementById('btn-letters');
 var btnWords = document.getElementById('btn-words');
 var btnContinueWords = document.getElementById('btn-continue-words');
 var btnRestart = document.getElementById('btn-restart');
 var btnHome = document.getElementById('btn-home');
 var elWpm = document.getElementById('stat-wpm');
 var elAcc = document.getElementById('stat-acc');
 var elTime = document.getElementById('stat-time');
 var elScore = document.getElementById('stat-score');
 var elMult = document.getElementById('stat-mult');
 var elRoundLabel = document.getElementById('stat-round-label');
 var elRound = document.getElementById('stat-round');
 var elWarmCold = document.getElementById('warmup-cold');
 var elWarmWarm = document.getElementById('warmup-warm');
 var elWarmHot = document.getElementById('warmup-hot');
 var elWarmFill = document.getElementById('warmup-fill');
 var elRoundTitle = document.getElementById('round-title');
 var elFocusKeys = document.getElementById('focus-keys');
 var elBadgeCaps = document.getElementById('badge-caps');
 var elBadgeStatus = document.getElementById('badge-status');
 var elCharDisplay = document.getElementById('char-display');
 var elWordsDisplay = document.getElementById('words-display');
 var elWordLineCurrent = document.getElementById('word-line-current');
 var elWordLineNext = document.getElementById('word-line-next');
 var elSessionHint = document.getElementById('session-hint');
 var elDoneTitle = document.getElementById('done-title');
 var elSumScore = document.getElementById('sum-score');
 var elSumWpm = document.getElementById('sum-wpm');
 var elSumAcc = document.getElementById('sum-acc');
 var elSumCombo = document.getElementById('sum-combo');
 var elSumRank = document.getElementById('sum-rank');
 var elSumBest = document.getElementById('sum-best');
 var elSumStreak = document.getElementById('sum-streak');
 var elSumTime = document.getElementById('sum-time');
 var elSumWeak = document.getElementById('sum-weak');
 var elSumKeys = document.getElementById('sum-keys');
 var elKeyStatsBody = document.getElementById('key-stats-body');
 var screen = 'start';
 var activeMode = 'letters';
 var maxSessionMs = MAX_SESSION_MS;
 var timerState = 'ready';
 var pauseReason = '';
 var activeMs = 0;
 var lastTickTs = 0;
 var lastInputTs = 0;
 var charStartActiveMs = 0;
 var skipNextRt = true;
 var tickHandle = null;
 var blockIndex = 0;
 var currentRound = 1;
 var currentText = '';
 var cursorIndex = 0;
 var lastRandomChar = '';
 var charSpans = [];
 var wordLineNumber = 1;
 var currentLine = null;
 var nextLine = null;
 var focusKeys = [];
 var lastWordPicked = '';
 var savedHistory = createEmptyKeyStats();
 var correctChars = 0;
 var totalKeypresses = 0;
 var keyStats = createEmptyKeyStats();
 var score = 0;
 var combo = 0;
 var maxCombo = 0;
 var multiplier = 1;
 var audioCtx = null;
 var isMuted = loadMutePref();
 function loadMutePref() {
  try {
   return window.localStorage.getItem(STORAGE_MUTE_KEY) === '1';
  } catch (e) {
   return false;
  }
 }
 function renderMuteBtn() {
  btnMute.textContent = isMuted ? 'SFX: OFF [M]' : 'SFX: ON [M]';
  btnMute.setAttribute('aria-pressed', isMuted ? 'true' : 'false');
  btnMute.className = isMuted ? 'mute-btn is-muted' : 'mute-btn';
 }
 function toggleMute() {
  isMuted = !isMuted;
  try {
   window.localStorage.setItem(STORAGE_MUTE_KEY, isMuted ? '1' : '0');
  } catch (e) {}
  renderMuteBtn();
  btnMute.blur();
 }
 function playTone(ctx, freq, startOffset, dur, type, vol) {
  var osc = ctx.createOscillator();
  var gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);
  gain.gain.setValueAtTime(vol, ctx.currentTime + startOffset);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + startOffset + dur);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(ctx.currentTime + startOffset);
  osc.stop(ctx.currentTime + startOffset + dur);
 }
 function playBeep(kind) {
  if (isMuted) return;
  var Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  try {
   if (!audioCtx) audioCtx = new Ctx();
   if (audioCtx.state === 'suspended') audioCtx.resume();
   if (kind === 'error') {
    playTone(audioCtx, 150, 0, 0.08, 'square', 0.05);
   } else if (kind === 'combo') {
    playTone(audioCtx, 520, 0, 0.06, 'triangle', 0.05);
    playTone(audioCtx, 780, 0.05, 0.08, 'triangle', 0.05);
   } else if (kind === 'finish') {
    playTone(audioCtx, 440, 0, 0.09, 'triangle', 0.06);
    playTone(audioCtx, 554, 0.08, 0.09, 'triangle', 0.06);
    playTone(audioCtx, 659, 0.16, 0.14, 'triangle', 0.06);
   }
  } catch (e) {}
 }
 function getLocalDateKey(offsetDays) {
  var d = new Date();
  if (offsetDays) d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + offsetDays);
  var m = d.getMonth() + 1;
  var day = d.getDate();
  return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
 }
 function updateArcadeStats() {
  var data = { bestScore: 0, streak: 0, lastDate: '' };
  try {
   var raw = window.localStorage.getItem(STORAGE_ARCADE_KEY);
   var p = raw ? JSON.parse(raw) : null;
   if (p && typeof p === 'object') {
    if (isValidNonNegNum(p.bestScore)) data.bestScore = p.bestScore;
    if (isValidNonNegNum(p.streak)) data.streak = Math.floor(p.streak);
    if (typeof p.lastDate === 'string') data.lastDate = p.lastDate;
   }
  } catch (e) {}
  if (totalKeypresses > 0) {
   var today = getLocalDateKey(0);
   var yesterday = getLocalDateKey(-1);
   if (data.lastDate === today) {
    if (data.streak < 1) data.streak = 1;
   } else if (data.lastDate === yesterday) {
    data.streak += 1;
   } else {
    data.streak = 1;
   }
   data.lastDate = today;
   if (score > data.bestScore) data.bestScore = score;
   try {
    window.localStorage.setItem(STORAGE_ARCADE_KEY, JSON.stringify(data));
   } catch (e) {}
  }
  return data;
 }
 function getRank(rawAcc) {
  if (rawAcc > 96) return { label: 'GOLD', cls: 'rank-gold' };
  if (rawAcc >= 90) return { label: 'SILVER', cls: 'rank-silver' };
  return { label: 'BRONZE', cls: 'rank-bronze' };
 }
 function resetArcadeState() {
  score = 0;
  combo = 0;
  maxCombo = 0;
  multiplier = 1;
 }
 function createEmptyKeyStats() {
  var map = {};
  for (var i = 0; i < ALPHABET.length; i++) {
   map[ALPHABET[i]] = { attempts: 0, errors: 0, rtTotalMs: 0, rtCount: 0 };
  }
  return map;
 }
 function isValidNonNegNum(val) {
  return typeof val === 'number' && isFinite(val) && val >= 0;
 }
 function loadSavedStats() {
  var empty = createEmptyKeyStats();
  var raw = null;
  try {
   raw = window.localStorage.getItem(STORAGE_KEY);
  } catch (e) {
   return empty;
  }
  if (!raw) {
   return empty;
  }
  var parsed;
  try {
   parsed = JSON.parse(raw);
  } catch (e) {
   return empty;
  }
  if (!parsed || typeof parsed !== 'object' || parsed.version !== 1) {
   return empty;
  }
  if (!parsed.keys || typeof parsed.keys !== 'object') {
   return empty;
  }
  for (var i = 0; i < ALPHABET.length; i++) {
   var ch = ALPHABET[i];
   var src = parsed.keys[ch];
   if (!src || typeof src !== 'object') {
    continue;
   }
   var attempts = isValidNonNegNum(src.attempts) ? src.attempts : 0;
   var errors = isValidNonNegNum(src.errors) ? src.errors : 0;
   var rtTotalMs = isValidNonNegNum(src.rtTotalMs) ? src.rtTotalMs : 0;
   var rtCount = isValidNonNegNum(src.rtCount) ? src.rtCount : 0;
   if (errors > attempts) {
    errors = attempts;
   }
   if (rtCount > attempts) {
    rtCount = attempts;
    rtTotalMs = 0;
   }
   empty[ch] = {
    attempts: attempts,
    errors: errors,
    rtTotalMs: rtTotalMs,
    rtCount: rtCount
   };
  }
  return empty;
 }
 function mergeStatsWeighted(older, newer) {
  var merged = createEmptyKeyStats();
  for (var i = 0; i < ALPHABET.length; i++) {
   var ch = ALPHABET[i];
   var a = older[ch];
   var b = newer[ch];
   merged[ch] = {
    attempts: a.attempts * HISTORY_DECAY + b.attempts,
    errors: a.errors * HISTORY_DECAY + b.errors,
    rtTotalMs: a.rtTotalMs * HISTORY_DECAY + b.rtTotalMs,
    rtCount: a.rtCount * HISTORY_DECAY + b.rtCount
   };
  }
  return merged;
 }
 function saveSessionStats(sessionStats) {
  if (totalKeypresses === 0) {
   return;
  }
  var prev = loadSavedStats();
  var merged = mergeStatsWeighted(prev, sessionStats);
  try {
   window.localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ version: 1, keys: merged })
   );
  } catch (e) {
  }
 }
 function computeFocusKeys(statsMap) {
  var totalRt = 0;
  var rtKeys = 0;
  var i;
  var ch;
  var s;
  for (i = 0; i < ALPHABET.length; i++) {
   s = statsMap[ALPHABET[i]];
   if (s.rtCount > 0) {
    totalRt += s.rtTotalMs / s.rtCount;
    rtKeys += 1;
   }
  }
  var meanRt = rtKeys > 0 ? totalRt / rtKeys : 0;
  var candidates = [];
  for (i = 0; i < ALPHABET.length; i++) {
   ch = ALPHABET[i];
   s = statsMap[ch];
   if (s.attempts <= 0) {
    continue;
   }
   var errRate = s.errors / s.attempts;
   var slowRatio = 0;
   if (meanRt > 0 && s.rtCount > 0) {
    var avgRt = s.rtTotalMs / s.rtCount;
    if (avgRt > meanRt) {
     slowRatio = (avgRt - meanRt) / meanRt;
    }
   }
   candidates.push({
    ch: ch,
    score: errRate * 3 + Math.min(slowRatio, 2),
    errors: s.errors
   });
  }
  if (candidates.length === 0) {
   return [];
  }
  candidates.sort(function (a, b) {
   if (b.score !== a.score) {
    return b.score - a.score;
   }
   if (b.errors !== a.errors) {
    return b.errors - a.errors;
   }
   return a.ch < b.ch ? -1 : 1;
  });
  var out = [];
  var limit = Math.min(FOCUS_KEY_COUNT, candidates.length);
  for (i = 0; i < limit; i++) {
   out.push(candidates[i].ch);
  }
  return out;
 }
 function getWordList() {
  if (Array.isArray(window.WORD_LIST) && window.WORD_LIST.length > 0) {
   return window.WORD_LIST;
  }
  return ['word'];
 }
 function pickWordFrom(pool) {
  var pick = pool[Math.floor(Math.random() * pool.length)];
  if (pool.length > 1 && pick === lastWordPicked) {
   pick = pool[Math.floor(Math.random() * pool.length)];
  }
  lastWordPicked = pick;
  return pick;
 }
 function generateWordsLine(keys) {
  var allWords = getWordList();
  var count =
   WORDS_MIN_PER_LINE +
   Math.floor(Math.random() * (WORDS_MAX_PER_LINE - WORDS_MIN_PER_LINE + 1));
  var focusPool = [];
  if (keys.length > 0) {
   for (var i = 0; i < allWords.length; i++) {
    var w = allWords[i];
    for (var k = 0; k < keys.length; k++) {
     if (w.indexOf(keys[k]) !== -1) {
      focusPool.push(w);
      break;
     }
    }
   }
  }
  var words = [];
  for (var n = 0; n < count; n++) {
   if (focusPool.length > 0 && Math.random() < FOCUS_WORD_PROB) {
    words.push(pickWordFrom(focusPool));
   } else {
    words.push(pickWordFrom(allWords));
   }
  }
  return {
   words: words,
   text: words.join(' ')
  };
 }
 function renderFocusKeys() {
  elFocusKeys.textContent = '';
  var label = document.createElement('span');
  if (focusKeys.length === 0) {
   label.textContent = 'FOCUS: RANDOM (NO HISTORY)';
   elFocusKeys.appendChild(label);
   return;
  }
  label.textContent = 'FOCUS:';
  elFocusKeys.appendChild(label);
  for (var i = 0; i < focusKeys.length; i++) {
   var chip = document.createElement('span');
   chip.className = 'focus-chip';
   chip.textContent = focusKeys[i];
   elFocusKeys.appendChild(chip);
  }
 }
 function renderWordsView() {
  currentText = currentLine.text;
  cursorIndex = 0;
  charSpans = [];
  elWordLineCurrent.textContent = '';
  var words = currentLine.words;
  var globalIdx = 0;
  for (var w = 0; w < words.length; w++) {
   var word = words[w];
   var unit = document.createElement('span');
   unit.className = 'word-unit';
   for (var c = 0; c < word.length; c++) {
    var span = document.createElement('span');
    span.className = globalIdx === 0 ? 'wch ch-current' : 'wch';
    span.textContent = word[c];
    unit.appendChild(span);
    charSpans.push(span);
    globalIdx += 1;
   }
   if (w < words.length - 1) {
    var sp = document.createElement('span');
    sp.className = 'wch wch-space';
    sp.textContent = ' ';
    unit.appendChild(sp);
    charSpans.push(sp);
    globalIdx += 1;
   }
   elWordLineCurrent.appendChild(unit);
  }
  elWordLineNext.textContent = '';
  var previewWords = nextLine.words;
  for (var p = 0; p < previewWords.length; p++) {
   var pw = document.createElement('span');
   pw.textContent = previewWords[p];
   elWordLineNext.appendChild(pw);
  }
 }
 function showView(name) {
  screen = name;
  viewStart.hidden = name !== 'start';
  viewLetters.hidden = name !== 'letters';
  viewDone.hidden = name !== 'done';
  if (name === 'start') {
   elTopMeta.textContent = 'MORNING DRILL';
  } else if (name === 'letters') {
   elTopMeta.textContent = activeMode === 'words' ? 'MODE: WORDS' : 'MODE: LETTERS';
  } else {
   elTopMeta.textContent = 'SESSION SUMMARY';
  }
 }
 function startTickLoop() {
  stopTickLoop();
  tickHandle = window.setInterval(onTick, TICK_MS);
 }
 function stopTickLoop() {
  if (tickHandle !== null) {
   window.clearInterval(tickHandle);
   tickHandle = null;
  }
 }
 function flushActiveTime(now) {
  if (timerState !== 'running') {
   return;
  }
  var delta = now - lastTickTs;
  if (delta > 0) {
   activeMs += delta;
  }
  lastTickTs = now;
  if (activeMs >= maxSessionMs) {
   activeMs = maxSessionMs;
   finishSession();
  }
 }
 function pauseTimer(reason, now) {
  if (timerState !== 'running') {
   return;
  }
  flushActiveTime(now);
  if (screen !== 'letters') {
   return;
  }
  timerState = 'paused';
  pauseReason = reason;
  skipNextRt = true;
  renderHud();
 }
 function onTick() {
  if (screen !== 'letters' || timerState !== 'running') {
   return;
  }
  var now = performance.now();
  if (now - lastInputTs >= IDLE_PAUSE_MS) {
   pauseTimer('idle', now);
   return;
  }
  flushActiveTime(now);
  renderHud();
 }
 function formatTime(ms) {
  var totalSeconds = Math.ceil(Math.max(0, ms) / 1000);
  var mins = Math.floor(totalSeconds / 60);
  var secs = totalSeconds % 60;
  return mins + ':' + (secs < 10 ? '0' : '') + secs;
 }
 function calcWpm() {
  if (activeMs <= 0) {
   return 0;
  }
  var activeMinutes = activeMs / 60000;
  return Math.round((correctChars / 5) / activeMinutes);
 }
 function calcAccuracy() {
  if (totalKeypresses === 0) {
   return null;
  }
  return Math.round((correctChars / totalKeypresses) * 100);
 }
 function renderHud() {
  elWpm.textContent = String(calcWpm());
  var acc = calcAccuracy();
  elAcc.textContent = acc === null ? '\u2014' : acc + '%';
  elTime.textContent = formatTime(maxSessionMs - activeMs);
  elScore.textContent = String(score);
  elMult.textContent = 'x' + multiplier;
  var pct = Math.min(100, (activeMs / maxSessionMs) * 100);
  elWarmFill.style.width = pct.toFixed(1) + '%';
  var warm = pct >= 33.3 && pct < 66.6;
  var hot = pct >= 66.6;
  elWarmFill.className = hot ? 'warmup-fill is-hot' : (warm ? 'warmup-fill is-warm' : 'warmup-fill');
  elWarmCold.className = !warm && !hot ? 'is-lit' : '';
  elWarmWarm.className = warm ? 'is-lit' : '';
  elWarmHot.className = hot ? 'is-lit' : '';
  if (activeMode === 'words') {
   elRoundLabel.textContent = 'LINE';
   elRound.textContent = String(wordLineNumber);
  } else {
   elRoundLabel.textContent = 'ROUND';
   elRound.textContent = currentRound + '/3';
  }
  elBadgeStatus.className = 'badge';
  if (timerState === 'ready') {
   elBadgeStatus.textContent = 'PRESS FIRST KEY';
  } else if (timerState === 'running') {
   elBadgeStatus.textContent = 'ACTIVE';
   elBadgeStatus.className = 'badge badge-active';
  } else {
   elBadgeStatus.textContent =
    pauseReason === 'blur' ? 'PAUSED (BLUR) \u2014 TYPE TO RESUME' : 'PAUSED (IDLE) \u2014 TYPE TO RESUME';
   elBadgeStatus.className = 'badge badge-paused';
  }
 }
 function buildWeightedRandomBatch(length) {
  var weights = [];
  var totalRt = 0;
  var rtKeys = 0;
  var i;
  for (i = 0; i < ALPHABET.length; i++) {
   var st = keyStats[ALPHABET[i]];
   if (st.rtCount > 0) {
    totalRt += st.rtTotalMs / st.rtCount;
    rtKeys += 1;
   }
  }
  var meanRt = rtKeys > 0 ? totalRt / rtKeys : 0;
  var totalWeight = 0;
  for (i = 0; i < ALPHABET.length; i++) {
   var ch = ALPHABET[i];
   var s = keyStats[ch];
   var w = 1;
   if (s.attempts > 0 && s.errors > 0) {
    var errRate = s.errors / s.attempts;
    w += errRate * 6;
   }
   if (meanRt > 0 && s.rtCount > 0) {
    var avgRt = s.rtTotalMs / s.rtCount;
    if (avgRt > meanRt) {
     w += Math.min(4, ((avgRt - meanRt) / meanRt) * 4);
    }
   }
   weights.push(w);
   totalWeight += w;
  }
  var out = '';
  for (var n = 0; n < length; n++) {
   var pick = pickWeightedChar(weights, totalWeight);
   if (pick === lastRandomChar) {
    pick = pickWeightedChar(weights, totalWeight);
   }
   out += pick;
   lastRandomChar = pick;
  }
  return out;
 }
 function pickWeightedChar(weights, totalWeight) {
  var r = Math.random() * totalWeight;
  var acc = 0;
  for (var i = 0; i < ALPHABET.length; i++) {
   acc += weights[i];
   if (r <= acc) {
    return ALPHABET[i];
   }
  }
  return ALPHABET[ALPHABET.length - 1];
 }
 function renderBlock(round, label, text) {
  currentRound = round;
  currentText = text;
  cursorIndex = 0;
  elRoundTitle.textContent = label;
  elCharDisplay.textContent = '';
  charSpans = [];
  for (var i = 0; i < text.length; i++) {
   var span = document.createElement('span');
   span.className = i === 0 ? 'ch ch-current' : 'ch';
   span.textContent = text[i];
   elCharDisplay.appendChild(span);
   charSpans.push(span);
  }
 }
 function advanceBlock() {
  blockIndex += 1;
  if (blockIndex < FIXED_BLOCKS.length) {
   var block = FIXED_BLOCKS[blockIndex];
   renderBlock(block.round, block.label, block.text);
  } else {
   renderBlock(
    3,
    'ROUND 3: WEIGHTED RANDOM',
    buildWeightedRandomBatch(RANDOM_BATCH_SIZE)
   );
  }
 }
 function flashError() {
  var span = charSpans[cursorIndex];
  if (!span) {
   return;
  }
  span.classList.remove('ch-error');
  void span.offsetWidth;
  span.classList.add('ch-error');
 }
 function startLettersSession() {
  activeMode = 'letters';
  maxSessionMs = MAX_SESSION_MS;
  activeMs = 0;
  lastTickTs = 0;
  lastInputTs = 0;
  charStartActiveMs = 0;
  skipNextRt = true;
  timerState = 'ready';
  pauseReason = '';
  blockIndex = 0;
  lastRandomChar = '';
  correctChars = 0;
  totalKeypresses = 0;
  keyStats = createEmptyKeyStats();
  resetArcadeState();
  elBadgeCaps.hidden = true;
  elRoundTitle.hidden = false;
  elFocusKeys.hidden = true;
  elCharDisplay.hidden = false;
  elWordsDisplay.hidden = true;
  elSessionHint.innerHTML = 'Letters only (no spaces). <kbd>Esc</kbd> returns to start.';
  var first = FIXED_BLOCKS[0];
  renderBlock(first.round, first.label, first.text);
  showView('letters');
  renderHud();
  startTickLoop();
 }
 function startWordsSession() {
  activeMode = 'words';
  maxSessionMs = MAX_WORDS_SESSION_MS;
  activeMs = 0;
  lastTickTs = 0;
  lastInputTs = 0;
  charStartActiveMs = 0;
  skipNextRt = true;
  timerState = 'ready';
  pauseReason = '';
  wordLineNumber = 1;
  lastWordPicked = '';
  correctChars = 0;
  totalKeypresses = 0;
  keyStats = createEmptyKeyStats();
  resetArcadeState();
  savedHistory = loadSavedStats();
  focusKeys = computeFocusKeys(savedHistory);
  currentLine = generateWordsLine(focusKeys);
  nextLine = generateWordsLine(focusKeys);
  elBadgeCaps.hidden = true;
  elRoundTitle.hidden = true;
  elFocusKeys.hidden = false;
  elCharDisplay.hidden = true;
  elWordsDisplay.hidden = false;
  elSessionHint.innerHTML = 'Space between words. <kbd>Esc</kbd> returns to start.';
  renderFocusKeys();
  renderWordsView();
  showView('letters');
  renderHud();
  startTickLoop();
 }
 function returnToStart() {
  stopTickLoop();
  timerState = 'ready';
  pauseReason = '';
  showView('start');
  btnLetters.focus();
 }
 function finishSession() {
  stopTickLoop();
  timerState = 'paused';
  saveSessionStats(keyStats);
  var arcade = updateArcadeStats();
  playBeep('finish');
  if (activeMode === 'words') {
   elDoneTitle.textContent = '> WORDS COMPLETE';
   btnContinueWords.hidden = true;
   btnRestart.textContent = '[2] Restart WORDS';
  } else {
   elDoneTitle.textContent = '> LETTERS COMPLETE';
   btnContinueWords.hidden = false;
   btnRestart.textContent = '[1] Restart LETTERS';
  }
  var rawAcc = totalKeypresses > 0 ? (correctChars / totalKeypresses) * 100 : 0;
  var rank = getRank(rawAcc);
  elSumScore.textContent = String(score);
  elSumWpm.textContent = String(calcWpm());
  var acc = calcAccuracy();
  elSumAcc.textContent = acc === null ? '\u2014' : acc + '%';
  elSumCombo.textContent = String(maxCombo);
  elSumRank.textContent = rank.label;
  elSumRank.className = 'hud-value ' + rank.cls;
  elSumBest.textContent = String(arcade.bestScore);
  elSumStreak.textContent = arcade.streak + 'd';
  elSumTime.textContent = formatTime(activeMs);
  elSumKeys.textContent = correctChars + '/' + totalKeypresses;
  var weak = computeFocusKeys(keyStats);
  elSumWeak.textContent = '';
  if (weak.length === 0) {
   elSumWeak.textContent = '\u2014';
  } else {
   for (var w = 0; w < weak.length; w++) {
    var chip = document.createElement('span');
    chip.className = 'focus-chip';
    chip.textContent = weak[w];
    elSumWeak.appendChild(chip);
   }
  }
  renderKeyStatsTable();
  showView('done');
 }
 function renderKeyStatsTable() {
  var rows = [];
  for (var i = 0; i < ALPHABET.length; i++) {
   var ch = ALPHABET[i];
   var s = keyStats[ch];
   if (s.attempts === 0) {
    continue;
   }
   var avgRt = s.rtCount > 0 ? s.rtTotalMs / s.rtCount : null;
   rows.push({
    ch: ch,
    attempts: s.attempts,
    errors: s.errors,
    avgRt: avgRt
   });
  }
  rows.sort(function (a, b) {
   if (b.errors !== a.errors) {
    return b.errors - a.errors;
   }
   var ra = a.avgRt === null ? -1 : a.avgRt;
   var rb = b.avgRt === null ? -1 : b.avgRt;
   if (rb !== ra) {
    return rb - ra;
   }
   return a.ch < b.ch ? -1 : 1;
  });
  elKeyStatsBody.textContent = '';
  if (rows.length === 0) {
   var emptyRow = document.createElement('tr');
   var emptyCell = document.createElement('td');
   emptyCell.colSpan = 4;
   emptyCell.textContent = 'No keys recorded.';
   emptyRow.appendChild(emptyCell);
   elKeyStatsBody.appendChild(emptyRow);
   return;
  }
  for (var j = 0; j < rows.length; j++) {
   var r = rows[j];
   var tr = document.createElement('tr');
   var tdKey = document.createElement('td');
   tdKey.textContent = r.ch;
   var tdAtt = document.createElement('td');
   tdAtt.textContent = String(r.attempts);
   var tdErr = document.createElement('td');
   tdErr.textContent = String(r.errors);
   if (r.errors > 0) {
    tdErr.className = 'has-err';
   }
   var tdRt = document.createElement('td');
   tdRt.textContent = r.avgRt === null ? '\u2014' : Math.round(r.avgRt) + ' ms';
   tr.appendChild(tdKey);
   tr.appendChild(tdAtt);
   tr.appendChild(tdErr);
   tr.appendChild(tdRt);
   elKeyStatsBody.appendChild(tr);
  }
 }
 function handleTypingKey(e) {
  if (e.key === 'Escape') {
   returnToStart();
   return;
  }
  if (typeof e.getModifierState === 'function') {
   elBadgeCaps.hidden = !e.getModifierState('CapsLock');
  }
  if (e.repeat || IGNORED_KEYS[e.key] || e.ctrlKey || e.metaKey || e.altKey) {
   return;
  }
  if (e.key.length !== 1) {
   return;
  }
  var now = performance.now();
  if (e.key === ' ') {
   e.preventDefault();
  }
  if (timerState === 'ready') {
   timerState = 'running';
   pauseReason = '';
   lastTickTs = now;
   lastInputTs = now;
   charStartActiveMs = activeMs;
   skipNextRt = true;
  } else if (timerState === 'paused') {
   timerState = 'running';
   pauseReason = '';
   lastTickTs = now;
   lastInputTs = now;
   skipNextRt = true;
  } else {
   flushActiveTime(now);
   if (screen !== 'letters') {
    return;
   }
   lastInputTs = now;
  }
  var expected = currentText[cursorIndex];
  var stat = keyStats[expected];
  totalKeypresses += 1;
  if (stat) {
   stat.attempts += 1;
  }
  if (e.key === expected) {
   correctChars += 1;
   combo += 1;
   if (combo > maxCombo) maxCombo = combo;
   var newMult = Math.min(4, 1 + Math.floor(combo / 10));
   if (newMult > multiplier) {
    multiplier = newMult;
    playBeep('combo');
   }
   score += 10 * multiplier;
   if (stat && !skipNextRt) {
    var rt = activeMs - charStartActiveMs;
    if (rt >= 0) {
     stat.rtTotalMs += rt;
     stat.rtCount += 1;
    }
   }
   skipNextRt = false;
   var prevSpan = charSpans[cursorIndex];
   prevSpan.classList.remove('ch-current', 'ch-error');
   prevSpan.classList.add('ch-done');
   cursorIndex += 1;
   if (cursorIndex >= currentText.length) {
    if (activeMode === 'words') {
     wordLineNumber += 1;
     currentLine = nextLine;
     focusKeys = computeFocusKeys(mergeStatsWeighted(savedHistory, keyStats));
     nextLine = generateWordsLine(focusKeys);
     renderFocusKeys();
     renderWordsView();
    } else {
     advanceBlock();
    }
   } else {
    charSpans[cursorIndex].classList.add('ch-current');
   }
   charStartActiveMs = activeMs;
  } else {
   combo = 0;
   multiplier = 1;
   playBeep('error');
   if (stat) {
    stat.errors += 1;
   }
   flashError();
  }
  renderHud();
 }
 function onKeyDown(e) {
  if (screen === 'start') {
   if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || IGNORED_KEYS[e.key]) {
    return;
   }
   if (e.key === 'm' || e.key === 'M') {
    toggleMute();
   } else if (e.key === '1') {
    e.preventDefault();
    startLettersSession();
   } else if (e.key === '2') {
    e.preventDefault();
    startWordsSession();
   }
   return;
  }
  if (screen === 'letters') {
   handleTypingKey(e);
   return;
  }
  if (screen === 'done') {
   if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || IGNORED_KEYS[e.key]) {
    return;
   }
   if (e.key === 'Escape') {
    returnToStart();
   } else if (e.key === 'm' || e.key === 'M') {
    toggleMute();
   } else if (e.key === '1') {
    e.preventDefault();
    startLettersSession();
   } else if (e.key === '2') {
    e.preventDefault();
    startWordsSession();
   } else if (e.key === 'Enter' && (!e.target || e.target.tagName !== 'BUTTON')) {
    e.preventDefault();
    startWordsSession();
   }
  }
 }
 function onBlur() {
  if (screen === 'letters' && timerState === 'running') {
   pauseTimer('blur', performance.now());
  }
 }
 function onVisibilityChange() {
  if (document.hidden && screen === 'letters' && timerState === 'running') {
   pauseTimer('blur', performance.now());
  }
 }
 function restartActiveMode() {
  if (activeMode === 'words') {
   startWordsSession();
  } else {
   startLettersSession();
  }
 }
 btnMute.addEventListener('click', toggleMute);
 btnLetters.addEventListener('click', startLettersSession);
 btnWords.addEventListener('click', startWordsSession);
 btnContinueWords.addEventListener('click', startWordsSession);
 btnRestart.addEventListener('click', restartActiveMode);
 btnHome.addEventListener('click', returnToStart);
 window.addEventListener('keydown', onKeyDown);
 window.addEventListener('blur', onBlur);
 document.addEventListener('visibilitychange', onVisibilityChange);
 renderMuteBtn();
 showView('start');
})();
