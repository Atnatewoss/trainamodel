import torch


def get_device(preference: str = "auto") -> torch.device:
    if preference != "auto":
        return torch.device(preference)

    if torch.cuda.is_available():
        return torch.device("cuda")
    if hasattr(torch.backends, "mps") and torch.backends.mps.is_available():
        return torch.device("mps")
    return torch.device("cpu")


def device_info(device: torch.device) -> str:
    if device.type == "cuda":
        name = torch.cuda.get_device_name(0)
        mem = torch.cuda.get_device_properties(0).total_mem / 1e9
        return f"CUDA: {name} ({mem:.1f} GB)"
    if device.type == "mps":
        return "MPS: Apple Silicon GPU"
    return "CPU"
