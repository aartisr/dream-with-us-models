.PHONY: validate export run-vsp install-hint docker-build all

validate:
	python3 scripts/validate_configs.py

export:
	python3 scripts/export_aero_bundle.py

run-vsp: validate
	./scripts/run_all.sh

install-hint:
	./scripts/install_openvsp.sh

docker-build:
	docker build -t dwu-openvsp .

all: validate export
