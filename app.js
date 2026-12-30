const tg = window.Telegram?.WebApp;
if (tg) { tg.ready(); tg.expand(); }

const recBtn = document.getElementById("recBtn");
const timerEl = document.getElementById("timer");
const resultEl = document.getElementById("result");
const copyBtn = document.getElementById("copyBtn");
const statusEl = document.getElementById("status");

let mediaRecorder = null;
let audioChunks = [];
let recording = false;
let recTimeout = null;
let timerInterval = null;
let seconds = 0;

const worker = new Worker("worker.js", { type: "module" });
worker.postMessage({ type: "load" });

worker.onmessage = (e) => {
  const { type, text, error } = e.data;

  if (type === "ready") {
    statusEl.textContent = "";
    recBtn.disabled = false;
  }
  if (type === "result") {
    resultEl.value = text;
    resultEl.style.display = "block";
    copyBtn.style.display = "block";
    recBtn.disabled = false;
    statusEl.textContent = "Done. Edit and copy.";
  }
  if (type === "error") {
    statusEl.textContent = "Error: " + error;
    recBtn.disabled = false;
  }
};

function resetTimer() {
  seconds = 0;
  timerEl.textContent = "";
  clearInterval(timerInterval);
}

function startTimer() {
  seconds = 0;
  timerEl.textContent = "00:00";
  timerInterval = setInterval(() => {
    seconds++;
    const m = String(Math.floor(seconds / 60)).padStart(2, "0");
    const s = String(seconds % 60).padStart(2, "0");
    timerEl.textContent = `${m}:${s} / 01:00`;
  }, 1000);
}

// Decode -> mono -> linear resample to 16kHz -> peak normalize
async function decodeTo16kMono(blob) {
  const arrayBuffer = await blob.arrayBuffer();
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const tmpCtx = new AudioCtx();
  const decoded = await tmpCtx.decodeAudioData(arrayBuffer);
  tmpCtx.close();

  // Mix down to mono at original sample rate
  const channels = decoded.numberOfChannels;
  const srcLen = decoded.length;
  const mono = new Float32Array(srcLen);

  for (let c = 0; c < channels; c++) {
    const data = decoded.getChannelData(c);
    for (let i = 0; i < srcLen; i++) {
      mono[i] += data[i] / channels;
    }
  }

  // Linear interpolation resample to 16000 Hz
  const targetRate = 16000;
  const srcRate = decoded.sampleRate;
  const ratio = srcRate / targetRate;
  const outLen = Math.floor(srcLen / ratio);
  const out = new Float32Array(outLen);

  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const a = mono[idx] || 0;
    const b = mono[idx + 1] || a;
    out[i] = a + (b - a) * frac;
  }

  // Gentle peak normalize
  let peak = 0;
  for (let i = 0; i < outLen; i++) {
    const v = Math.abs(out[i]);
    if (v > peak) peak = v;
  }
  if (peak > 0) {
    const gain = 0.95 / peak;
    for (let i = 0; i < outLen; i++) out[i] *= gain;
  }

  return out;
}

async function startRecording() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

    let mimeType = "";
    if (MediaRecorder.isTypeSupported("audio/webm;codecs=opus")) {
      mimeType = "audio/webm;codecs=opus";
    } else if (MediaRecorder.isTypeSupported("audio/mp4")) {
      mimeType = "audio/mp4";
    }

    mediaRecorder = mimeType
      ? new MediaRecorder(stream, { mimeType })
      : new MediaRecorder(stream);

    audioChunks = [];

    mediaRecorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) audioChunks.push(ev.data);
    };

    mediaRecorder.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      clearTimeout(recTimeout);
      resetTimer();

      statusEl.textContent = "Transcribing on-device…";
      recBtn.disabled = true;

      try {
        const blob = new Blob(audioChunks, {
          type: mediaRecorder.mimeType || "audio/webm"
        });
        const audio = await decodeTo16kMono(blob);
        worker.postMessage({ type: "transcribe", audio }, [audio.buffer]);
      } catch (err) {
        statusEl.textContent = "Audio error: " + (err?.message || err);
        recBtn.disabled = false;
      }
    };

    mediaRecorder.start();
    recording = true;
    recBtn.classList.add("recording");
    recBtn.textContent = "■ Stop";
    statusEl.textContent = "";
    startTimer();

    recTimeout = setTimeout(() => {
      if (recording) stopRecording();
    }, 60000);
  } catch (err) {
    statusEl.textContent = "Mic error: " + (err?.message || err);
  }
}

function stopRecording() {
  if (!mediaRecorder || !recording) return;
  recording = false;
  recBtn.classList.remove("recording");
  recBtn.textContent = "● REC (max 60s)";
  recBtn.disabled = true;
  mediaRecorder.stop();
}

recBtn.addEventListener("click", () => {
  if (recording) stopRecording();
  else startRecording();
});

copyBtn.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(resultEl.value);
    statusEl.textContent = "Copied!";
    if (tg) tg.close();
  } catch {
    resultEl.select();
    document.execCommand("copy");
    statusEl.textContent = "Copied!";
  }
});
