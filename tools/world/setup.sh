# On a Mergestorm machine: Python with what the bake needs. Source it.
command -v uv >/dev/null || { curl -LsSf https://astral.sh/uv/install.sh | sh >/dev/null 2>&1; export PATH="$HOME/.local/bin:$PATH"; }
PY="uv run -q --with numpy --with scipy --with numba --with pillow --with scikit-image python"
