# Data: make data. Site: make dev.
PY = .venv/bin/python
export OPENBLAS_NUM_THREADS = 1

.venv: requirements.txt
	python3.12 -m venv .venv && .venv/bin/pip install -qr requirements.txt && touch .venv

data: .venv
	$(PY) pipeline/download.py && $(PY) pipeline/population.py && $(PY) pipeline/layout.py && $(PY) pipeline/outlines.py && $(PY) pipeline/people.py && $(PY) pipeline/descent.py && node web/scripts/lines.ts mothers && node web/scripts/lines.ts fathers && node web/scripts/targets.ts --save && node web/scripts/targets.ts --fathers --save && $(MAKE) test

test: .venv
	$(PY) -m pytest -q pipeline

dev:
	cd web && npm run dev

.PHONY: data test dev
