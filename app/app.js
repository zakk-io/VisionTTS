const { createApp, ref, onMounted, onUnmounted } = Vue;

// ── CONFIG ──────────────────────────────────────────────────────────────────
const VLM_ENDPOINT         = "https://6402-2c0f-eb68-209-5e00-6966-94f7-86ad-dbdb.ngrok-free.app";
//const TTS_ENDPOINT         = "https://tts.umuganda.digital/generate_audio/";
const TTS_ENDPOINT         = "https://legal-windows-dress.loca.lt/tts";
const TRANSLATION_ENDPOINT = "https://pm59cq.instatunnel.my";

const VLM_MODEL   = 'qwen3-vl:2b-instruct-q4_K_M';
const IMG_W_SCENE = 320;  // px – enough for VLMs
const IMG_W_READ  = 480;  // px – needs more detail for OCR

// ── APP ──────────────────────────────────────────────────────────────────────
createApp({
  setup() {
    const videoEl     = ref(null);
    const mode        = ref('scene');    // 'scene' | 'read'
    const ctaState    = ref('idle');     // idle | pressed | loading | success | error
    const cameraState = ref('loading'); // loading | ready | denied

    // FIX #7: declare mediaStream with let (was implicit global)
    let mediaStream = null;
    let activeAudio = null;  // currently playing Audio object

    // ── INSTANT TAP BEEP ───────────────────────────────────────────────────
    // CHANGE #1: Replace speak(HINTS.processing) with a client-side Web Audio
    // beep. The old approach sent a TTS request to a threaded=False Flask server
    // before the result TTS request — forcing result to queue behind hint synthesis
    // (~4-8s wasted). This beep is instant (0ms, no network) and completely
    // frees the TTS server for the result.
    function beep() {
      try {
        const ctx  = new (window.AudioContext || window.webkitAudioContext)();
        const osc  = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.frequency.value = 880;
        gain.gain.setValueAtTime(0.15, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
        osc.start(ctx.currentTime);
        osc.stop(ctx.currentTime + 0.18);
      } catch (_) {}
    }

    // ── TTS: FETCH ONLY (no play) ──────────────────────────────────────────
    // Separated from playback so the pipeline can pre-fetch the next sentence's
    // audio blob while the current sentence is still playing.
    async function fetchTTSBlob(text) {
      if (!text?.trim()) return null;
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 10000);
        const res = await fetch(TTS_ENDPOINT, {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type':          'application/json',
            'bypass-tunnel-reminder': '1'
          },
          body: JSON.stringify({ text }),
        });
        clearTimeout(timer);
        if (!res.ok) return null;
        return await res.blob();
      } catch (e) {
        if (e.name !== 'AbortError') console.warn('TTS fetch failed:', e.message);
        return null;
      }
    }

    // ── PLAY A PRE-FETCHED BLOB ────────────────────────────────────────────
    // FIX #5: returns a Promise that resolves when audio ENDS (not when it
    // starts). audio.play() resolves on playback start — awaiting it in a
    // pipeline would let sentences overlap immediately. We need onended.
    function playBlob(blob) {
      return new Promise((resolve) => {
        if (!blob) { resolve(); return; }
        if (activeAudio) { activeAudio.pause(); activeAudio = null; }

        const url   = URL.createObjectURL(blob);
        const audio = new Audio(url);
        activeAudio = audio;

        const cleanup = () => {
          URL.revokeObjectURL(url);
          if (activeAudio === audio) activeAudio = null;
          resolve();
        };
        audio.onended = cleanup;
        audio.onerror = cleanup;
        audio.play().catch(cleanup);
      });
    }

    // ── AUDIO PLAYBACK QUEUE ───────────────────────────────────────────────
    // Sequential playback chain. Blob fetching is started immediately (parallel
    // with previous audio playing); actual play() waits for previous to end.
    // This lets translate+TTS of sentence N+1 overlap with playback of sentence N.
    let playbackChain = Promise.resolve();

    function resetPlaybackChain() {
      if (activeAudio) { activeAudio.pause(); activeAudio = null; }
      playbackChain = Promise.resolve();
    }

    // Takes a Promise<Blob> — starts pre-fetching immediately, plays in order.
    function enqueueBlob(blobPromise) {
      playbackChain = playbackChain
        .then(() => blobPromise)   // await the blob (usually already resolved)
        .then(blob => playBlob(blob))
        .catch(() => {});          // skip failed sentences, keep queue moving
    }

    // ── TRANSLATION ────────────────────────────────────────────────────────
    async function callTranslate(text) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const res = await fetch(`${TRANSLATION_ENDPOINT}/api/translate`, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type':          'application/json'
        },
        // CHANGE #3 (backend): sending beam_size=1 (greedy decoding).
        // Requires one-line backend change (see patch below).
        // For 1-2 sentence outputs beam_size=4 adds ~3-5s with negligible
        // quality gain. Greedy is ~4× faster on CPU.
        body: JSON.stringify({ text, beam_size: 1 }),
      });
      clearTimeout(timer);
      if (!res.ok) throw new Error(`Translate failed: ${res.status}`);
      const data = await res.json();
      return (data.translation ?? '').trim() || text; // fallback to English
    }

    // ── SENTENCE PIPELINE CALLBACK ─────────────────────────────────────────
    // Called once per sentence as the VLM stream arrives.
    // Translate and TTS-fetch start immediately and run in parallel with
    // playback of the previous sentence.
    function onSentence(sentence) {
      if (!sentence.trim()) return;
    
      let blobPromise;
    
      if (mode.value === 'read') {
        // 🚀 OCR MODE: skip translation completely
        blobPromise = fetchTTSBlob(sentence);
      } else {
        // 🌍 SCENE MODE: keep translation
        blobPromise = callTranslate(sentence)
          .then(translated => fetchTTSBlob(translated))
          .catch(() => fetchTTSBlob(sentence));
      }
    
      enqueueBlob(blobPromise);
    }

    // ── STREAMING VLM CALL ─────────────────────────────────────────────────
    // CHANGE #2: streams tokens via SSE instead of waiting for the full
    // response. Calls onSentence() at each sentence boundary so translate+TTS
    // can start ~20s earlier than the non-streaming approach.
    // Requires backend patch (see /api/scan/stream below).
    async function callScanStream(imageB64, prompt) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 45000);

      const res = await fetch(`${VLM_ENDPOINT}/api/scan/stream`, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type':             'application/json',
          'ngrok-skip-browser-warning': 'true',
        },
        body: JSON.stringify({
          model:  VLM_MODEL,
          prompt,
          images: [imageB64],
          options: {
            num_predict: mode.value === 'read' ? 200 : 80,
            temperature: 0.1,
            num_ctx:     512,
          },
        }),
      });
      clearTimeout(timer);
      if (!res.ok) throw new Error(`Stream failed: ${res.status}`);

      const reader  = res.body.getReader();
      const decoder = new TextDecoder();
      let tokenBuf    = '';   // accumulates tokens until a sentence boundary
      let fullText    = '';   // complete response (for logging / fallback)
      let inThink     = false; // inside a <think>…</think> block

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        // SSE lines: "data: {...}\n\n"
        const lines = decoder.decode(value, { stream: true }).split('\n');
        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          const payload = line.slice(6).trim();
          if (payload === '[DONE]') continue;

          let token;
          try { token = JSON.parse(payload).token; } catch { continue; }
          if (!token) continue;

          // ── Strip <think> blocks inline ──────────────────────────────────
          // qwen3 thinking tokens arrive as part of the stream. Skipping them
          // here means they never reach translate or TTS, saving translation
          // time proportional to how many think-tokens the model emits.
          if (token.includes('<think>'))  { inThink = true;  continue; }
          if (token.includes('</think>')) { inThink = false; continue; }
          if (inThink) continue;

          // ── Strip OBJECTS: tag ────────────────────────────────────────────
          if (/OBJECTS:/i.test(token)) continue;

          tokenBuf  += token;
          fullText  += token;

          // ── Sentence boundary detection ───────────────────────────────────
          // Split at ". " / "! " / "? " / newline.
          // Keep splitting — one chunk may contain multiple sentences.
          let boundary;
          while ((boundary = tokenBuf.search(/[.!?][\s\n]|\n/)) !== -1) {
            const sentence = tokenBuf.slice(0, boundary + 1).trim();
            tokenBuf = tokenBuf.slice(boundary + 1).trimStart();
            if (sentence) onSentence(sentence);
          }
        }
      }

      // Flush remaining buffer (last sentence may lack trailing punctuation)
      const tail = tokenBuf.replace(/OBJECTS:\s*.*/gi, '').trim();
      if (tail) onSentence(tail);

      return fullText.trim();
    }

async function callScan(imageB64, prompt) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 35000);

  try {
    const res = await fetch(`${VLM_ENDPOINT}/api/scan`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'ngrok-skip-browser-warning': 'true',
      },
      body: JSON.stringify({
        model: VLM_MODEL,
        prompt,
        images: [imageB64],
        options: {
          num_predict: mode.value === 'read' ? 200 : 80,
          temperature: 0.1,
          num_ctx: 512,
        },
      }),
    });

    clearTimeout(timeout);

    if (!res.ok) {
      throw new Error(`Scan failed: ${res.status}`);
    }

    const data = await res.json();

    let text = (data.response || '').trim();

    // ── CLEAN MODEL ARTIFACTS ───────────────────────────
    text = text
      .replace(/<think>[\s\S]*?<\/think>/gi, '')
      .replace(/OBJECTS:\s*.*/gi, '')
      .trim();

    if (!text) {
      text = 'Nta gisubizo cyabonetse.';
    }

    return text;

  } catch (err) {
    clearTimeout(timeout);

    if (err.name === 'AbortError') {
      throw new Error('Scan timeout');
    }

    throw err;
  }
}

    // ── CAMERA ─────────────────────────────────────────────────────────────
    async function initCamera() {
      cameraState.value = 'loading';
      const constraints = [
        { video: { facingMode: { exact: 'environment' }, width: { ideal: 640 }, height: { ideal: 480 } }, audio: false },
        { video: { facingMode: 'environment',            width: { ideal: 640 }, height: { ideal: 480 } }, audio: false },
        { video: { width: { ideal: 640 }, height: { ideal: 480 } }, audio: false },
      ];
      for (const c of constraints) {
        try { mediaStream = await navigator.mediaDevices.getUserMedia(c); break; }
        catch (_) {}
      }
      if (!mediaStream) { cameraState.value = 'denied'; return; }
      if (videoEl.value) { videoEl.value.srcObject = mediaStream; await videoEl.value.play(); }
      cameraState.value = 'ready';
    }

    // ── CAPTURE IMAGE ──────────────────────────────────────────────────────
    function captureBase64(maxWidth) {
      const video  = videoEl.value;
      const canvas = document.getElementById('capture-canvas');
      if (!video || !video.videoWidth || !canvas)
        throw new Error('Camera frame not ready');
      const scale = Math.min(1, maxWidth / video.videoWidth);
      canvas.width  = Math.round(video.videoWidth  * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', 0.50).split(',')[1];
    }

    // ── HAPTICS ────────────────────────────────────────────────────────────
    function haptic(type = 'light') {
      if (!navigator.vibrate) return;
      const patterns = { light: [30], medium: [60], success: [50, 50, 50], error: [100, 50, 100] };
      navigator.vibrate(patterns[type] || [30]);
    }

    // ── CTA HANDLER ────────────────────────────────────────────────────────
    async function handleCTA() {
  if (ctaState.value === 'loading') return;

  haptic('medium');
  ctaState.value = 'pressed';
  await new Promise(r => setTimeout(r, 120));
  ctaState.value = 'loading';

  beep();
  resetPlaybackChain();

  const isScene = mode.value === 'scene';

  try {
    const imgB64 = captureBase64(isScene ? IMG_W_SCENE : IMG_W_READ);

    const prompt = isScene
      ? 'Describe what you see in 1-2 short sentences '
        + 'Then on a new line write exactly: OBJECTS: item1,item2,item3'
      : 'Read all visible text in this image exactly as written. '
        + 'Output only the raw text, no explanations, no markdown. '
        + 'If there is no text, output only: "No text found."';

    // 🔥 ONLY NON-STREAMING CALL
    const result = await callScan(imgB64, prompt);

    // 🔥 SPLIT INTO SENTENCES (CRITICAL FOR PIPELINE)
    const sentences = result.split(/(?<=[.!?])\s+/);

    for (const sentence of sentences) {
      if (sentence.trim()) {
        onSentence(sentence.trim());
      }
    }

    ctaState.value = 'success';
    haptic('success');

    await playbackChain;
    ctaState.value = 'idle';

  } catch (err) {
    console.error('CTA error:', err);
    ctaState.value = 'error';
    haptic('error');
    await new Promise(r => setTimeout(r, 2000));
    ctaState.value = 'idle';
  }}

    // ── MODE SWITCH ────────────────────────────────────────────────────────
    function switchMode(newMode) {
      if (mode.value === newMode || ctaState.value === 'loading') return;
      haptic('light');
      mode.value = newMode;
    }

    // ── LIFECYCLE ──────────────────────────────────────────────────────────
    onMounted(() => { initCamera(); });

    onUnmounted(() => {
      if (mediaStream) mediaStream.getTracks().forEach(t => t.stop());
      if (activeAudio) { activeAudio.pause(); activeAudio = null; }
    });

    return { videoEl, mode, ctaState, cameraState, handleCTA, switchMode, initCamera };
  }
}).mount('#app');
