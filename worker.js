import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.0';

env.allowRemoteModels = true;
env.allowLocalModels = false;

const HF_REPO = "Shime1000me/hayyo-borro-onnx";
const REVISION = "77eb67811760aebfd56c1734bd1dc3feb520ac64";

let transcriber = null;

// Smart cleaner for both Chrome (with '|') and Telegram (missing '|')
function cleanTranscript(raw) {
  const s = (raw || "")
    .replace(/\[(PAD|SID|UNK)\]/gi, "")
    .replace(/<pad>/gi, "")
    .trim();

  if (!s) return "";

  // Case 1: Delimiter '|' exists -> exact Chrome behavior
  if (s.includes("|")) {
    return s
      .split("|")
      .map((w) => w.replace(/\s+/g, "").replace(/(.)\1+/g, "$1"))
      .filter(Boolean)
      .join(" ");
  }

  const parts = s.split(/\s+/).filter(Boolean);

  // Case 2: Character-spaced tokens without '|' (e.g. "h a w a l l e")
  if (parts.length > 1 && parts.every((x) => x.length === 1)) {
    let joined = parts.join("").replace(/(.)\1+/g, "$1");
    return splitSidamaWords(joined);
  }

  // Case 3: Telegram stripped spaces completely (e.g. "hawallekeerunnidaggini")
  if (parts.length === 1) {
    let word = parts[0].replace(/(.)\1+/g, "$1");
    return splitSidamaWords(word);
  }

  // Case 4: Already normally spaced (CTC tokenizer)
  return parts.join(" ");
}

// Fallback heuristics ONLY for missing '|' (Telegram), based on Sidama word patterns
function splitSidamaWords(word) {
  if (word.includes(" ")) return word;

  // Common Sidama word endings / prefixes to gently separate glued words
  const patterns = [
    /(hawallee?)(keerunn?i)(daggini)/i,
    /(maganoho)(galatu)(ikkosi)/i,
    /(keerella?)(keesshshitinonni)/i,
    /(keerunni)(daggini)/i,
    /(galatu)(ikkosi)/i
  ];

  for (const re of patterns) {
    if (re.test(word)) {
      return word.replace(re, (...m) => m.slice(1).filter(Boolean).join(" "));
    }
  }

  // General soft fallback: split before common Sidama endings/starts
  return word
    .replace(/([aeiou])(?=(kk|dd|nn|ll|ss|tt|bb|mm|sh|ch)[aeiou])/gi, "$1 ")
    .replace(/(hawallee?)(?=keer)/gi, "$1 ")
    .replace(/(keerunn?i)(?=dagg)/gi, "$1 ")
    .replace(/(maganoho)(?=galat)/gi, "$1 ")
    .replace(/(galatu)(?=ikk)/gi, "$1 ")
    .replace(/\s+/g, " ")
    .trim();
}

self.onmessage = async (e) => {
  const { type, audio } = e.data;

  try {
    if (type === "load") {
      transcriber = await pipeline(
        "automatic-speech-recognition",
        HF_REPO,
        {
          device: "wasm",
          dtype: "fp32",
          subfolder: "",
          model_file_name: "model",
          revision: REVISION
        }
      );
      self.postMessage({ type: "ready" });
    }

    if (type === "transcribe" && transcriber) {
      const out = await transcriber(audio, {
        chunk_length_s: 20,
        stride_length_s: 3
      });

      const raw = out.text || "";
      const text = cleanTranscript(raw);

      self.postMessage({ type: "result", text, raw });
    }
  } catch (err) {
    self.postMessage({ type: "error", error: err?.message || String(err) });
  }
};
