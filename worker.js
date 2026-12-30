import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.0';

env.allowRemoteModels = true;
env.allowLocalModels = false;

const HF_REPO = "Shime1000me/hayyo-borro-onnx";

let transcriber = null;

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
          model_file_name: "model"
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

      // 1. Split words on '|'
      const words = raw.split("|");

      // 2. Clean each word
      const cleanedWords = words
        .map((w) =>
          w
            .replace(/\[SID\]/gi, "")
            .replace(/\[PAD\]|<pad>/gi, "")
            .replace(/\s+/g, "")
        )
        .filter((w) => w.length > 0);

      let text = cleanedWords.join(" ").trim();

      // 3. Fallback: if no spaces at all, try a gentle split before vowel clusters
      if (text && !text.includes(" ")) {
        text = text
          .replace(/([aeiou])(?=[bcdfghjklmnpqrstvwxyz]{1,3}[aeiou])/gi, "$1 ")
          .replace(/\s+/g, " ")
          .trim();
      }

      self.postMessage({ type: "result", text });
    }
  } catch (err) {
    self.postMessage({ type: "error", error: err?.message || String(err) });
  }
};
