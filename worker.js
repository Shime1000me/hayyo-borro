import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.0';

env.allowRemoteModels = true;
env.allowLocalModels = false;

const HF_REPO = "Shime1000me/hayyo-borro-onnx";

let transcriber = null;

self.onmessage = async (e) => {
  const { type, audio } = e.data;

  try {
    if (type === "load") {
      // Your model.onnx is already INT8 quantized.
      // Use dtype "fp32" so transformers.js requests model.onnx directly
      // instead of looking for model_quantized.onnx / model.onnx_quantized.onnx.
      transcriber = await pipeline(
        "automatic-speech-recognition",
        HF_REPO,
        {
          device: "wasm",
          dtype: "fp32",
          subfolder: "",
          model_file_name: "model.onnx"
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
