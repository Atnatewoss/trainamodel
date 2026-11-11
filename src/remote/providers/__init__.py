"""Concrete remote execution providers.

Each provider module adapts one external compute backend to TAM's provider
contract (src/remote/provider.py) and is imported explicitly by whoever
needs it; nothing here is imported by the package init.
"""
