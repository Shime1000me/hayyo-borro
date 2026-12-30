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
          dtype: "fp32",           // empty suffix
          subfolder: "",           // repo root
          model_file_name: "model" // base name, no .onnx
        }
      );
      self.postMessage({ type: "ready" });
    }

    if (type === "transcribe" && transcriber) {
      const out = await transcriber(audio, {
        chunk_length_s: 20,
        stride_length_s: 3
      });
      self.postMessage({ type: "result", text: out.text || "" });
    }
  } catch (err) {
    self.postMessage({ type: "error", error: err?.message || String(err) });
  }
};
