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

async function startRecording() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    mediaRecorder = new MediaRecorder(stream);
    audioChunks = [];

    mediaRecorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) audioChunks.push(ev.data);
    };

    mediaRecorder.onstop = async () => {
      stream.getTracks().forEach(t => t.stop());
      clearTimeout(recTimeout);
      resetTimer();

      const blob = new Blob(audioChunks, { type: "audio/webm" });
      const arrayBuffer = await blob.arrayBuffer();
      const audioCtx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 16000 });
      const decoded = await audioCtx.decodeAudioData(arrayBuffer);
      const audio = decoded.getChannelData(0);

      statusEl.textContent = "Transcribing on-device…";
      recBtn.disabled = true;
      worker.postMessage({ type: "transcribe", audio });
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
