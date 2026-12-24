import os

# onnxruntime and huggingface_hub send usage data unless told not to. both read this when first
# imported, so it is set here, before any of our modules can load them. your own setting is kept
os.environ.setdefault("ORT_DISABLE_TELEMETRY", "1")
os.environ.setdefault("HF_HUB_DISABLE_TELEMETRY", "1")
