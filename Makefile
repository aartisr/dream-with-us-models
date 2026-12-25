.PHONY: validate sync-scripts check-sync export test run-vsp install-hint docker-build all

validate:
	python3 scripts/validate_configs.py

sync-scripts:
	python3 scripts/sync_scripts.py

check-sync:
	python3 scripts/sync_scripts.py --check

export:
	python3 scripts/export_aero_bundle.py

test:
	python3 -m unittest discover -s tests -v

run-vsp: validate
	./scripts/run_all.sh

install-hint:
	./scripts/install_openvsp.sh

docker-build:
	docker build -t dwu-openvsp .

all: validate check-sync export test
