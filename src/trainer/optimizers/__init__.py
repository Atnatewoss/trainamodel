"""Optimizer registry for TAM.

Provides a factory that builds a torch optimizer by name with per-optimizer
defaults and kwargs validated against each optimizer's accepted parameters.
"""

import inspect

import torch.optim as optim

OPTIMIZER_DEFAULTS = {
    "adam": {"lr": 0.001, "betas": (0.9, 0.999), "weight_decay": 0.0},
    "adamw": {"lr": 0.001, "betas": (0.9, 0.999), "weight_decay": 0.01},
    "sgd": {"lr": 0.01, "momentum": 0.0, "weight_decay": 0.0, "nesterov": False},
    "rmsprop": {"lr": 0.001, "alpha": 0.99, "momentum": 0.0, "weight_decay": 0.0},
    "adagrad": {"lr": 0.01, "weight_decay": 0.0, "initial_accumulator_value": 0.0},
    "adamax": {"lr": 0.002, "betas": (0.9, 0.999), "weight_decay": 0.0},
}


def _optimizer_classes():
    return {
        "adam": optim.Adam,
        "adamw": optim.AdamW,
        "sgd": optim.SGD,
        "rmsprop": optim.RMSprop,
        "adagrad": optim.Adagrad,
        "adamax": optim.Adamax,
    }


def available_optimizers() -> list[str]:
    """Return the list of supported optimizer names."""
    return list(_optimizer_classes().keys())


def _normalize_kwargs(optimizer_name: str, lr: float, kwargs: dict) -> dict:
    """Merge user kwargs over optimizer defaults, keeping only valid args."""
    name = optimizer_name.lower()
    cls = _optimizer_classes()[name]

    params = dict(OPTIMIZER_DEFAULTS[name])
    params["lr"] = lr if lr is not None else params["lr"]
    params.update(kwargs or {})

    valid = {
        p.name
        for p in inspect.signature(cls.__init__).parameters.values()
        if p.kind in (p.POSITIONAL_OR_KEYWORD, p.KEYWORD_ONLY) and p.name != "self"
    }
    valid = valid | {"lr", "params"}

    unknown = [k for k in params if k not in valid]
    if unknown:
        raise ValueError(
            f"Unknown argument(s) for optimizer '{name}': {', '.join(unknown)}. "
            f"Supported: {', '.join(sorted(valid - {'params'}))}"
        )

    return params


def build_optimizer(
    name: str,
    model,
    lr: float = None,
    **kwargs,
) -> optim.Optimizer:
    """Build a torch optimizer by name.

    Args:
        name: One of ``available_optimizers()`` (case-insensitive).
        model: A ``torch.nn.Module`` or an iterable of torch param groups.
            Module parameters with ``requires_grad=False`` are excluded.
        lr: Optional learning rate override. Falls back to the optimizer default.
        **kwargs: Extra optimizer-specific kwargs (e.g. momentum, weight_decay).
    """
    key = name.lower()
    if key not in _optimizer_classes():
        raise ValueError(
            f"Unknown optimizer '{name}'. Available: {', '.join(available_optimizers())}"
        )

    params = _normalize_kwargs(key, lr, kwargs)
    if hasattr(model, "parameters"):
        groups = [p for p in model.parameters() if p.requires_grad]
        if not groups:
            raise ValueError("No trainable parameters: every layer is frozen.")
    else:
        groups = model
    return _optimizer_classes()[key](groups, **params)


__all__ = ["available_optimizers", "build_optimizer", "OPTIMIZER_DEFAULTS"]