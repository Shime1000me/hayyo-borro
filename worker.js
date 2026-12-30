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

      // Split words on '|' only (no syllable regex)
      const words = raw.split("|");

      const cleanedWords = words
        .map((w) =>
          w
            .replace(/\[SID\]/gi, "")
            .replace(/\[PAD\]|<pad>/gi, "")
            .replace(/\s+/g, "")
        )
        .filter((w) => w.length > 0);

      const text = cleanedWords.join(" ").trim();

      self.postMessage({ type: "result", text });
    }
  } catch (err) {
    self.postMessage({ type: "error", error: err?.message || String(err) });
  }
};
