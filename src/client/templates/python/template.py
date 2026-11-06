"""Python client template for tam models."""

PYTHON_TEMPLATE = '''"""Auto-generated tam client for {{ model_name }}.

This client runs locally and requires the trainamodel package to be installed.
"""

from src.client.base import TAMModel


MODEL_PATH = r"{{ model_path }}"


def load() -> TAMModel:
    """Load the local tam model."""
    return TAMModel.load(MODEL_PATH)


if __name__ == "__main__":
    model = load()
    print(model.info())
    print(model.predict({{ example_input }}))
'''
