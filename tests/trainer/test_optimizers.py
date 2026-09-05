#!/usr/bin/env python3
"""Test the optimizer registry."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent.parent))

import torch
import torch.nn as nn

from src.trainer.optimizers import (
    build_optimizer,
    available_optimizers,
    OPTIMIZER_DEFAULTS,
)


class DummyModel(nn.Module):
    def __init__(self):
        super().__init__()
        self.fc = nn.Linear(4, 2)


def test_all_optimizers_build():
    model = DummyModel()
    for name in available_optimizers():
        opt = build_optimizer(name, model)
        assert isinstance(opt, torch.optim.Optimizer), name


def test_optimizer_defaults():
    assert OPTIMIZER_DEFAULTS["adam"]["lr"] == 0.001
    assert OPTIMIZER_DEFAULTS["adamw"]["weight_decay"] == 0.01
    assert OPTIMIZER_DEFAULTS["sgd"]["momentum"] == 0.0


def test_lr_override():
    model = DummyModel()
    opt = build_optimizer("sgd", model, lr=0.5)
    assert opt.param_groups[0]["lr"] == 0.5


def test_optimizer_kwargs():
    model = DummyModel()
    opt = build_optimizer("sgd", model, momentum=0.9, weight_decay=0.001)
    assert opt.param_groups[0]["momentum"] == 0.9
    assert opt.param_groups[0]["weight_decay"] == 0.001


def test_unknown_optimizer_raises():
    model = DummyModel()
    try:
        build_optimizer("bogus", model)
    except ValueError as e:
        assert "bogus" in str(e)
    else:
        raise AssertionError("Expected ValueError")


def test_unknown_kwarg_raises():
    model = DummyModel()
    try:
        build_optimizer("adam", model, nope=42)
    except ValueError as e:
        assert "nope" in str(e)
    else:
        raise AssertionError("Expected ValueError")


def test_case_insensitive():
    model = DummyModel()
    assert isinstance(build_optimizer("Adam", model), torch.optim.Adam)
    assert isinstance(build_optimizer("SGD", model), torch.optim.SGD)


if __name__ == "__main__":
    fns = [v for k, v in sorted(globals().items()) if k.startswith("test_")]
    for fn in fns:
        fn()
        print(f"ok - {fn.__name__}")
    print(f"\n{len(fns)} optimizer tests passed")